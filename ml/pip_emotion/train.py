#!/usr/bin/env python3
"""Train PIP's 1-layer GRU emotion model, evaluate baselines, and export quantised JSON.

Usage:
  python3 train.py \
    --labels data/labels.a.jsonl data/labels.b.jsonl \
    --scenarios data/scenarios.jsonl \
    --out out_dir \
    [--hidden 32] [--epochs 60] [--seeds 3]
"""

from __future__ import annotations

import argparse
import base64
from collections import defaultdict
import copy
from dataclasses import dataclass
import hashlib
import json
import math
from pathlib import Path
import random
import time
from typing import Any

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

try:
    from .common import E, K, read_jsonl, validate, validate_label
    from .features import (
        FEATURE_DIM,
        IDX_DT_PREV,
        IDX_ENERGY,
        IDX_T_START,
        QUERY_TOKEN,
        TIME_LOG_DIVISOR,
        ScenarioFeatures,
        scenario_features,
        scenario_features_raw,
    )
except ImportError:  # pragma: no cover - direct script execution
    from common import E, K, read_jsonl, validate, validate_label
    from features import (
        FEATURE_DIM,
        IDX_DT_PREV,
        IDX_ENERGY,
        IDX_T_START,
        QUERY_TOKEN,
        TIME_LOG_DIVISOR,
        ScenarioFeatures,
        scenario_features,
        scenario_features_raw,
    )

MODEL_VERSION = 2

# How long a memory cell may last, as the time constant of its exponential fade, in seconds.
FADE_TAU_MIN_S = 15.0
FADE_TAU_MAX_S = 600.0
MAX_MODEL_JSON_BYTES = 120 * 1024
NUM_EMOTIONS = len(E)
NUM_OUTPUTS = NUM_EMOTIONS + 2  # 6 logits + valence + arousal


# ---------------------------------------------------------------------------
# Multi-annotator joining & agreement weighting (1 - JSD)
# ---------------------------------------------------------------------------


def _normalize_probs(p: np.ndarray) -> np.ndarray:
    arr = np.clip(np.asarray(p, dtype=np.float64), 0.0, 1.0)
    total = float(arr.sum())
    if total <= 0.0:
        return np.full(NUM_EMOTIONS, 1.0 / NUM_EMOTIONS, dtype=np.float64)
    return arr / total


def _entropy_bits(p: np.ndarray) -> float:
    mask = p > 1e-15
    if not np.any(mask):
        return 0.0
    pm = p[mask]
    return float(-np.sum(pm * np.log2(pm)))


def jensen_shannon_divergence(distributions: list[np.ndarray]) -> float:
    """Normalized base-2 JSD in [0, 1] across M >= 1 distributions.

    For M = 2 this is the standard base-2 Jensen-Shannon divergence (bounded by 1).
    For M > 2 it divides by log2(M) so 1 - JSD always stays in [0, 1].
    """
    m = len(distributions)
    if m <= 1:
        return 0.0
    normed = [_normalize_probs(d) for d in distributions]
    mean_p = np.mean(normed, axis=0)
    h_mean = _entropy_bits(mean_p)
    h_avg = sum(_entropy_bits(d) for d in normed) / m
    jsd = max(0.0, h_mean - h_avg)
    max_jsd = math.log2(m)
    return float(min(1.0, max(0.0, jsd / max_jsd)))


@dataclass
class JoinedScenario:
    """Scenario paired with features and annotator-joined targets per ask."""

    scenario: dict[str, Any]
    features: ScenarioFeatures
    # Arrays of length num_asks
    target_p: np.ndarray  # float32 (A, 6)
    target_v: np.ndarray  # float32 (A,)
    target_a: np.ndarray  # float32 (A,)
    weights: np.ndarray   # float32 (A,) = 1 - JSD
    # Per-ask raw annotator labels: list of length A, each list of (p, v, a)
    annotator_labels: list[list[tuple[np.ndarray, float, float]]]


def join_annotations(
    scenarios: list[dict[str, Any]],
    annotator_label_lists: list[list[dict[str, Any]]],
) -> list[JoinedScenario]:
    """Validate and join labels from one or more annotators per scenario question."""
    if not annotator_label_lists:
        raise ValueError("At least one annotator label list is required")

    sc_by_id: dict[str, dict[str, Any]] = {}
    for sc in scenarios:
        validate(sc)
        sid = str(sc["id"])
        if sid in sc_by_id:
            raise ValueError(f"Duplicate scenario id {sid!r}")
        sc_by_id[sid] = sc

    # Collect per (scenario_id, ask_idx) all annotator entries
    collected: dict[str, list[list[tuple[np.ndarray, float, float]]]] = {}
    for ann_idx, rows in enumerate(annotator_label_lists):
        seen_ids: set[str] = set()
        for row in rows:
            sid = str(row.get("id", ""))
            if sid not in sc_by_id:
                raise ValueError(f"Annotator {ann_idx} label references unknown scenario id {sid!r}")
            if sid in seen_ids:
                raise ValueError(f"Annotator {ann_idx} has duplicate label for scenario {sid!r}")
            seen_ids.add(sid)
            sc = sc_by_id[sid]
            validate_label(sc, row)
            if sid not in collected:
                collected[sid] = [[] for _ in range(len(sc["ask"]))]
            for ask_i, entry in enumerate(row["at"]):
                p = _normalize_probs(np.asarray(entry["p"], dtype=np.float64))
                v = float(entry["v"])
                a = float(entry["a"])
                collected[sid][ask_i].append((p, v, a))

    joined: list[JoinedScenario] = []
    for sc in scenarios:
        sid = str(sc["id"])
        if sid not in collected:
            continue
        per_ask = collected[sid]
        if any(len(entries) == 0 for entries in per_ask):
            continue

        num_asks = len(per_ask)
        target_p = np.zeros((num_asks, NUM_EMOTIONS), dtype=np.float32)
        target_v = np.zeros(num_asks, dtype=np.float32)
        target_a = np.zeros(num_asks, dtype=np.float32)
        weights = np.zeros(num_asks, dtype=np.float32)

        for ask_i, entries in enumerate(per_ask):
            ps = [e[0] for e in entries]
            vs = [e[1] for e in entries]
            as_ = [e[2] for e in entries]
            mean_p = _normalize_probs(np.mean(ps, axis=0))
            jsd = jensen_shannon_divergence(ps)
            target_p[ask_i] = mean_p.astype(np.float32)
            target_v[ask_i] = float(np.mean(vs))
            target_a[ask_i] = float(np.mean(as_))
            weights[ask_i] = float(max(0.0, min(1.0, 1.0 - jsd)))

        joined.append(
            JoinedScenario(
                scenario=sc,
                features=scenario_features(sc),
                target_p=target_p,
                target_v=target_v,
                target_a=target_a,
                weights=weights,
                annotator_labels=per_ask,
            )
        )

    if not joined:
        raise ValueError("No labeled scenarios matched the provided scenarios file")
    return joined


# ---------------------------------------------------------------------------
# Deterministic Splitting (80/10/10 by family + id hash, and Leave-4-Families-Out)
# ---------------------------------------------------------------------------


def _hash_key(prefix: str, text: str) -> str:
    return hashlib.sha256(f"{prefix}::{text}".encode("utf-8")).hexdigest()


def split_scenarios(
    items: list[JoinedScenario],
) -> tuple[list[JoinedScenario], list[JoinedScenario], list[JoinedScenario]]:
    """Deterministically split scenarios 80/10/10 stratified by family using family+id hash."""
    by_family: dict[str, list[JoinedScenario]] = defaultdict(list)
    for item in items:
        by_family[item.features.family].append(item)

    train: list[JoinedScenario] = []
    val: list[JoinedScenario] = []
    test: list[JoinedScenario] = []

    for fam in sorted(by_family.keys()):
        group = sorted(
            by_family[fam],
            key=lambda x: _hash_key(fam, x.features.scenario_id),
        )
        n = len(group)
        if n >= 10:
            n_test = max(1, round(0.10 * n))
            n_val = max(1, round(0.10 * n))
        elif n >= 3:
            n_test = 1
            n_val = 1
        elif n == 2:
            n_test = 0
            n_val = 1
        else:
            n_test = 0
            n_val = 0

        test.extend(group[:n_test])
        val.extend(group[n_test : n_test + n_val])
        train.extend(group[n_test + n_val :])

    train_ids = {x.features.scenario_id for x in train}
    val_ids = {x.features.scenario_id for x in val}
    test_ids = {x.features.scenario_id for x in test}
    assert train_ids.isdisjoint(val_ids), "Train/val scenario leakage detected"
    assert train_ids.isdisjoint(test_ids), "Train/test scenario leakage detected"
    assert val_ids.isdisjoint(test_ids), "Val/test scenario leakage detected"
    return train, val, test


def select_leave_families_out(
    items: list[JoinedScenario],
    n_held_out: int = 4,
) -> tuple[list[str], list[JoinedScenario], list[JoinedScenario], list[JoinedScenario]]:
    """Hold out `n_held_out` deterministic families as test; split remaining 90/10 train/val."""
    families = sorted({x.features.family for x in items})
    if len(families) <= n_held_out:
        raise ValueError(
            f"Need more than {n_held_out} families for leave-families-out, got {len(families)}"
        )

    ranked = sorted(families, key=lambda fam: _hash_key("lfo_v1", fam))
    held_out = sorted(ranked[:n_held_out])
    held_set = set(held_out)

    lfo_test = [x for x in items if x.features.family in held_set]
    remaining = [x for x in items if x.features.family not in held_set]

    by_family: dict[str, list[JoinedScenario]] = defaultdict(list)
    for item in remaining:
        by_family[item.features.family].append(item)

    lfo_train: list[JoinedScenario] = []
    lfo_val: list[JoinedScenario] = []
    for fam in sorted(by_family.keys()):
        group = sorted(
            by_family[fam],
            key=lambda x: _hash_key(f"lfo_split::{fam}", x.features.scenario_id),
        )
        n = len(group)
        n_val = max(1, round(0.10 * n)) if n >= 2 else 0
        lfo_val.extend(group[:n_val])
        lfo_train.extend(group[n_val:])

    return held_out, lfo_train, lfo_val, lfo_test


# ---------------------------------------------------------------------------
# Data Augmentation (preserves labels)
# ---------------------------------------------------------------------------


def augment_scenario_features(
    feat: ScenarioFeatures,
    rng: np.random.Generator,
    *,
    hover_drop_prob: float = 0.35,
    time_jitter_rel: float = 0.03,
    time_jitter_abs: float = 0.20,
    energy_offset_max: float = 0.02,
    energy_step_std: float = 0.005,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Return augmented (step_x, ask_x, ask_after_step) without altering labels.

    1. Event dropout of harmless awake `hover` steps (never step 0, never after rest).
    2. Tiny jitter of timestamps/intervals preserving strict chronological order.
    3. Tiny jitter of battery energy clamped to [0, 1].
    """
    num_steps = feat.step_x.shape[0]
    keep_mask = np.ones(num_steps, dtype=bool)
    for i in range(1, num_steps):
        if (
            feat.step_events[i] == "hover"
            and not feat.step_asleep_before[i]
            and rng.random() < hover_drop_prob
        ):
            keep_mask[i] = False

    kept_indices = np.flatnonzero(keep_mask)
    step_x = feat.step_x[kept_indices].copy()
    step_t_orig = feat.step_t[kept_indices].astype(np.float64)
    ask_x = feat.ask_x.copy()
    ask_t_orig = feat.ask_t.astype(np.float64)

    # Remap ask_after_step to the last kept step index <= original ask_after_step
    old_to_new = np.full(num_steps, -1, dtype=np.int64)
    last_new = 0
    for old_i in range(num_steps):
        if keep_mask[old_i]:
            last_new = int(np.searchsorted(kept_indices, old_i))
        old_to_new[old_i] = last_new
    ask_after = old_to_new[feat.ask_after_step].copy()

    # Tiny monotonic time jitter on step intervals
    n_kept = len(step_t_orig)
    step_t_new = np.empty(n_kept, dtype=np.float64)
    prev_orig = 0.0
    prev_new = 0.0
    for i in range(n_kept):
        dt = max(0.0, float(step_t_orig[i] - prev_orig))
        if dt == 0.0:
            dt_jit = 0.0
        else:
            scale = 1.0 + float(rng.uniform(-time_jitter_rel, time_jitter_rel))
            add = float(rng.uniform(-time_jitter_abs, time_jitter_abs))
            dt_jit = max(0.05, dt * scale + add)
        cur_new = prev_new + dt_jit
        step_t_new[i] = cur_new
        step_x[i, IDX_DT_PREV] = math.log1p(dt_jit) / TIME_LOG_DIVISOR
        step_x[i, IDX_T_START] = math.log1p(cur_new) / TIME_LOG_DIVISOR
        prev_orig = float(step_t_orig[i])
        prev_new = cur_new

    # Tiny time jitter on ask delays relative to their preceding kept step
    for q in range(len(ask_t_orig)):
        s_idx = int(ask_after[q])
        orig_dt = max(0.0, float(ask_t_orig[q] - step_t_orig[s_idx]))
        if orig_dt == 0.0:
            dt_jit = 0.0
        else:
            scale = 1.0 + float(rng.uniform(-time_jitter_rel, time_jitter_rel))
            add = float(rng.uniform(-time_jitter_abs, time_jitter_abs))
            dt_jit = max(0.0, orig_dt * scale + add)
        ask_t_new = step_t_new[s_idx] + dt_jit
        ask_x[q, IDX_DT_PREV] = math.log1p(dt_jit) / TIME_LOG_DIVISOR
        ask_x[q, IDX_T_START] = math.log1p(ask_t_new) / TIME_LOG_DIVISOR

    # Tiny energy jitter (per-scenario offset + tiny step noise), clamped [0, 1]
    e_offset = float(rng.uniform(-energy_offset_max, energy_offset_max))
    step_noise = rng.normal(0.0, energy_step_std, size=n_kept).astype(np.float32)
    ask_noise = rng.normal(0.0, energy_step_std, size=len(ask_t_orig)).astype(np.float32)
    step_x[:, IDX_ENERGY] = np.clip(step_x[:, IDX_ENERGY] + e_offset + step_noise, 0.0, 1.0)
    ask_x[:, IDX_ENERGY] = np.clip(ask_x[:, IDX_ENERGY] + e_offset + ask_noise, 0.0, 1.0)

    return step_x, ask_x, ask_after


# ---------------------------------------------------------------------------
# Model & Loss
# ---------------------------------------------------------------------------


class PipEmotionGRU(nn.Module):
    """Single-layer GRU with pure query peeks and linear (6 logits, tanh v, sigmoid a) head."""

    def __init__(
        self,
        input_dim: int = FEATURE_DIM,
        hidden_size: int = 32,
        dropout: float = 0.15,
    ) -> None:
        super().__init__()
        self.input_dim = input_dim
        self.hidden_size = hidden_size
        self.gru = nn.GRU(
            input_size=input_dim,
            hidden_size=hidden_size,
            num_layers=1,
            batch_first=True,
        )
        self.dropout = nn.Dropout(p=dropout)
        self.head = nn.Linear(hidden_size, NUM_OUTPUTS)
        # Each memory cell fades at its own learned pace, starting spread over the whole allowed range.
        # `fade_shift` is learned (and pulled to zero by weight decay); `fade_base` is fixed.
        self.register_buffer("fade_base", torch.linspace(-2.5, 2.5, hidden_size))
        self.fade_shift = nn.Parameter(torch.zeros(hidden_size))

    def fade_rates(self) -> torch.Tensor:
        """1 / time constant of every memory cell, always within [1/FADE_TAU_MAX_S, 1/FADE_TAU_MIN_S]."""
        lo, hi = math.log(FADE_TAU_MIN_S), math.log(FADE_TAU_MAX_S)
        return torch.exp(-(lo + (hi - lo) * torch.sigmoid(self.fade_base + self.fade_shift)))

    def _faded(self, h: torch.Tensor, x: torch.Tensor) -> torch.Tensor:
        """Memory (N, H) after the time since the step before, read back from the input vectors (N, D)."""
        dt = torch.expm1(x[:, IDX_DT_PREV] * TIME_LOG_DIVISOR).clamp_min(0.0)
        return h * torch.exp(-dt.unsqueeze(1) * self.fade_rates())

    def forward_batch(
        self,
        step_x: torch.Tensor,          # (B, T_max, D)
        ask_x: torch.Tensor,           # (Q, D)
        ask_batch_idx: torch.Tensor,   # (Q,) long
        ask_step_idx: torch.Tensor,    # (Q,) long
    ) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        """Run GRU on events only, then peek each ask without mutating memory."""
        h = step_x.new_zeros(step_x.shape[0], self.hidden_size)
        states: list[torch.Tensor] = []
        for i in range(step_x.shape[1]):
            x = step_x[:, i]
            _, h_n = self.gru(x.unsqueeze(1), self._faded(h, x).unsqueeze(0))
            h = h_n.squeeze(0)
            states.append(h)
        h_seq = torch.stack(states, dim=1)  # (B, T_max, H)
        h_before = self._faded(h_seq[ask_batch_idx, ask_step_idx], ask_x)  # (Q, H)
        h_peek, _ = self.gru(ask_x.unsqueeze(1), h_before.unsqueeze(0))  # (Q, 1, H)
        h_out = self.dropout(h_peek.squeeze(1))
        raw = self.head(h_out)  # (Q, 8)
        logits = raw[:, :NUM_EMOTIONS]
        v = torch.tanh(raw[:, NUM_EMOTIONS])
        a = torch.sigmoid(raw[:, NUM_EMOTIONS + 1])
        return logits, v, a

    @torch.no_grad()
    def predict_scenario(self, feat: ScenarioFeatures) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Run evaluation forward pass on a single scenario (returns p, v, a)."""
        was_training = self.training
        self.eval()
        step_x = torch.from_numpy(feat.step_x).unsqueeze(0)  # (1, T, D)
        ask_x = torch.from_numpy(feat.ask_x)  # (A, D)
        q = ask_x.shape[0]
        batch_idx = torch.zeros(q, dtype=torch.long)
        step_idx = torch.from_numpy(feat.ask_after_step).long()
        logits, v, a = self.forward_batch(step_x, ask_x, batch_idx, step_idx)
        probs = F.softmax(logits, dim=-1).cpu().numpy()
        if was_training:
            self.train()
        return probs, v.cpu().numpy(), a.cpu().numpy()


def compute_loss(
    logits: torch.Tensor,
    v_pred: torch.Tensor,
    a_pred: torch.Tensor,
    target_p: torch.Tensor,
    target_v: torch.Tensor,
    target_a: torch.Tensor,
    weights: torch.Tensor,
) -> torch.Tensor:
    """Weighted KL(label || p) + 0.5 MSE(v) + 0.5 MSE(a)."""
    log_p = F.log_softmax(logits, dim=-1)
    log_q = torch.log(target_p.clamp_min(1e-12))
    kl = torch.where(target_p > 0.0, target_p * (log_q - log_p), torch.zeros_like(target_p)).sum(dim=-1)
    mse_v = (v_pred - target_v) ** 2
    mse_a = (a_pred - target_a) ** 2
    per_q = kl + 0.5 * mse_v + 0.5 * mse_a
    w_sum = weights.sum().clamp_min(1e-8)
    return (per_q * weights).sum() / w_sum


def _collate_batch(
    batch: list[JoinedScenario],
    *,
    augment: bool = False,
    rng: np.random.Generator | None = None,
) -> tuple[torch.Tensor, ...]:
    bsz = len(batch)
    step_arrays: list[np.ndarray] = []
    ask_arrays: list[np.ndarray] = []
    ask_batch_idx: list[int] = []
    ask_step_idx: list[int] = []
    tp_list: list[np.ndarray] = []
    tv_list: list[np.ndarray] = []
    ta_list: list[np.ndarray] = []
    w_list: list[np.ndarray] = []

    max_len = 0
    for b_i, item in enumerate(batch):
        if augment and rng is not None:
            sx, ax, a_after = augment_scenario_features(item.features, rng)
        else:
            sx = item.features.step_x
            ax = item.features.ask_x
            a_after = item.features.ask_after_step

        step_arrays.append(sx)
        max_len = max(max_len, sx.shape[0])
        ask_arrays.append(ax)
        for s_idx in a_after:
            ask_batch_idx.append(b_i)
            ask_step_idx.append(int(s_idx))
        tp_list.append(item.target_p)
        tv_list.append(item.target_v)
        ta_list.append(item.target_a)
        w_list.append(item.weights)

    step_padded = np.zeros((bsz, max_len, FEATURE_DIM), dtype=np.float32)
    for b_i, sx in enumerate(step_arrays):
        step_padded[b_i, : sx.shape[0], :] = sx

    return (
        torch.from_numpy(step_padded),
        torch.from_numpy(np.concatenate(ask_arrays, axis=0)),
        torch.tensor(ask_batch_idx, dtype=torch.long),
        torch.tensor(ask_step_idx, dtype=torch.long),
        torch.from_numpy(np.concatenate(tp_list, axis=0)),
        torch.from_numpy(np.concatenate(tv_list, axis=0)),
        torch.from_numpy(np.concatenate(ta_list, axis=0)),
        torch.from_numpy(np.concatenate(w_list, axis=0)),
    )


@torch.no_grad()
def predict_dataset(
    model: PipEmotionGRU,
    items: list[JoinedScenario],
    batch_size: int = 64,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, float]:
    """Run model over all items; return (p_pred, v_pred, a_pred, weighted_loss)."""
    model.eval()
    p_all: list[np.ndarray] = []
    v_all: list[np.ndarray] = []
    a_all: list[np.ndarray] = []
    loss_num = 0.0
    loss_den = 0.0

    for start in range(0, len(items), batch_size):
        chunk = items[start : start + batch_size]
        sx, ax, b_idx, s_idx, tp, tv, ta, w = _collate_batch(chunk, augment=False)
        logits, v, a = model.forward_batch(sx, ax, b_idx, s_idx)
        batch_loss = compute_loss(logits, v, a, tp, tv, ta, w)
        w_sum = float(w.sum().item())
        loss_num += float(batch_loss.item()) * w_sum
        loss_den += w_sum
        p_all.append(F.softmax(logits, dim=-1).cpu().numpy())
        v_all.append(v.cpu().numpy())
        a_all.append(a.cpu().numpy())

    return (
        np.concatenate(p_all, axis=0),
        np.concatenate(v_all, axis=0),
        np.concatenate(a_all, axis=0),
        loss_num / max(1e-8, loss_den),
    )


def train_single_seed(
    train_items: list[JoinedScenario],
    val_items: list[JoinedScenario],
    *,
    hidden_size: int = 32,
    epochs: int = 60,
    batch_size: int = 32,
    lr: float = 3e-3,
    weight_decay: float = 1e-4,
    dropout: float = 0.15,
    patience: int = 10,
    seed: int = 0,
    augment: bool = True,
) -> tuple[PipEmotionGRU, dict[str, Any]]:
    """Train one seed with early stopping on validation loss."""
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    np_rng = np.random.default_rng(seed + 10_000)

    model = PipEmotionGRU(input_dim=FEATURE_DIM, hidden_size=hidden_size, dropout=dropout)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(1, epochs), eta_min=lr * 0.05)

    best_val_loss = float("inf")
    best_epoch = 0
    best_state = copy.deepcopy(model.state_dict())
    stale_epochs = 0

    indices = list(range(len(train_items)))
    for epoch in range(1, epochs + 1):
        model.train()
        random.shuffle(indices)
        train_loss_num = 0.0
        train_loss_den = 0.0

        for start in range(0, len(indices), batch_size):
            batch = [train_items[i] for i in indices[start : start + batch_size]]
            sx, ax, b_idx, s_idx, tp, tv, ta, w = _collate_batch(batch, augment=augment, rng=np_rng)
            optimizer.zero_grad(set_to_none=True)
            logits, v, a = model.forward_batch(sx, ax, b_idx, s_idx)
            loss = compute_loss(logits, v, a, tp, tv, ta, w)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
            optimizer.step()

            w_sum = float(w.sum().item())
            train_loss_num += float(loss.item()) * w_sum
            train_loss_den += w_sum

        scheduler.step()
        train_loss = train_loss_num / max(1e-8, train_loss_den)

        if val_items:
            _, _, _, val_loss = predict_dataset(model, val_items)
        else:
            val_loss = train_loss

        if val_loss < best_val_loss - 1e-5:
            best_val_loss = val_loss
            best_epoch = epoch
            best_state = copy.deepcopy(model.state_dict())
            stale_epochs = 0
        else:
            stale_epochs += 1
            if val_items and stale_epochs >= patience:
                break

    model.load_state_dict(best_state)
    model.eval()
    return model, {
        "seed": seed,
        "bestEpoch": best_epoch,
        "bestValLoss": round(float(best_val_loss), 6),
    }


def distill_from_teachers(
    teachers: list[PipEmotionGRU],
    scenarios: list[dict[str, Any]],
) -> list[JoinedScenario]:
    """Label unlabeled scenarios with the teachers' mean answer.

    Each teacher learned the labelers' slips a little differently; their mean keeps what they agree on.
    """
    blank = [
        {"id": sc["id"], "at": [{"t": t, "p": [1 / NUM_EMOTIONS] * NUM_EMOTIONS, "v": 0.0, "a": 0.5} for t in sc["ask"]]}
        for sc in scenarios
    ]
    items = join_annotations(scenarios, [blank])
    answers = [predict_dataset(teacher, items) for teacher in teachers]
    p = np.mean([a[0] for a in answers], axis=0)
    v = np.mean([a[1] for a in answers], axis=0)
    a = np.mean([a[2] for a in answers], axis=0)
    start = 0
    for item in items:
        end = start + len(item.target_v)
        item.target_p = p[start:end].astype(np.float32)
        item.target_v = v[start:end].astype(np.float32)
        item.target_a = a[start:end].astype(np.float32)
        item.annotator_labels = []
        start = end
    return items


# ---------------------------------------------------------------------------
# Metrics & Annotator Ceiling
# ---------------------------------------------------------------------------


def collect_targets(items: list[JoinedScenario]) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    tp = np.concatenate([x.target_p for x in items], axis=0)
    tv = np.concatenate([x.target_v for x in items], axis=0)
    ta = np.concatenate([x.target_a for x in items], axis=0)
    w = np.concatenate([x.weights for x in items], axis=0)
    return tp, tv, ta, w


def evaluate_predictions(
    p_pred: np.ndarray,
    v_pred: np.ndarray,
    a_pred: np.ndarray,
    p_true: np.ndarray,
    v_true: np.ndarray,
    a_true: np.ndarray,
) -> dict[str, Any]:
    """Compute all required evaluation metrics."""
    n = p_true.shape[0]
    p_pred_safe = np.clip(p_pred.astype(np.float64), 1e-6, 1.0)
    p_pred_safe = p_pred_safe / p_pred_safe.sum(axis=-1, keepdims=True)
    p_true_64 = np.clip(p_true.astype(np.float64), 0.0, 1.0)
    p_true_64 = p_true_64 / np.maximum(1e-12, p_true_64.sum(axis=-1, keepdims=True))

    pred_top = np.argmax(p_pred_safe, axis=-1)
    true_order = np.argsort(-p_true_64, axis=-1)
    true_top = true_order[:, 0]
    true_second = true_order[:, 1]

    top1 = float(np.mean(pred_top == true_top))
    top_gap = p_true_64[np.arange(n), true_top] - p_true_64[np.arange(n), true_second]
    tie_ok = (pred_top == true_top) | ((top_gap < 0.1) & (pred_top == true_second))
    top1_tie = float(np.mean(tie_ok))

    # Mean KL(p_true || p_pred)
    with np.errstate(divide="ignore", invalid="ignore"):
        terms = np.where(
            p_true_64 > 1e-12,
            p_true_64 * (np.log(np.maximum(p_true_64, 1e-12)) - np.log(p_pred_safe)),
            0.0,
        )
    kl = float(np.mean(np.sum(terms, axis=-1)))

    v_mae = float(np.mean(np.abs(v_pred.astype(np.float64) - v_true.astype(np.float64))))
    a_mae = float(np.mean(np.abs(a_pred.astype(np.float64) - a_true.astype(np.float64))))

    # 10-bin Expected Calibration Error (ECE) on top-1 confidence
    confs = np.max(p_pred_safe, axis=-1)
    accs = (pred_top == true_top).astype(np.float64)
    ece = 0.0
    bins = np.linspace(0.0, 1.0, 11)
    for b_i in range(10):
        lo, hi = bins[b_i], bins[b_i + 1]
        if b_i == 9:
            mask = (confs >= lo) & (confs <= hi)
        else:
            mask = (confs >= lo) & (confs < hi)
        cnt = int(np.sum(mask))
        if cnt > 0:
            ece += (cnt / n) * abs(float(np.mean(accs[mask])) - float(np.mean(confs[mask])))

    # Per-emotion recall
    recall: dict[str, float | None] = {}
    support: dict[str, int] = {}
    for idx, emo in enumerate(E):
        mask = true_top == idx
        cnt = int(np.sum(mask))
        support[emo] = cnt
        recall[emo] = round(float(np.mean(pred_top[mask] == idx)), 4) if cnt > 0 else None

    return {
        "n": int(n),
        "top1": round(top1, 4),
        "top1Tie": round(top1_tie, 4),
        "kl": round(kl, 4),
        "vMae": round(v_mae, 4),
        "aMae": round(a_mae, 4),
        "ece": round(float(ece), 4),
        "recall": recall,
        "support": support,
    }


def compute_annotator_ceiling(items: list[JoinedScenario]) -> dict[str, Any] | None:
    """Compute pairwise inter-annotator agreement across multi-annotated questions."""
    p_a: list[np.ndarray] = []
    v_a: list[float] = []
    a_a: list[float] = []
    p_b: list[np.ndarray] = []
    v_b: list[float] = []
    a_b: list[float] = []
    jsds: list[float] = []

    for item in items:
        for entries in item.annotator_labels:
            m = len(entries)
            if m < 2:
                continue
            for i in range(m):
                for j in range(m):
                    if i == j:
                        continue
                    pi, vi, ai = entries[i]
                    pj, vj, aj = entries[j]
                    p_a.append(pi)
                    v_a.append(vi)
                    a_a.append(ai)
                    p_b.append(pj)
                    v_b.append(vj)
                    a_b.append(aj)
                    if i < j:
                        jsds.append(jensen_shannon_divergence([pi, pj]))

    if not p_a:
        return None

    metrics = evaluate_predictions(
        np.asarray(p_a, dtype=np.float64),
        np.asarray(v_a, dtype=np.float64),
        np.asarray(a_a, dtype=np.float64),
        np.asarray(p_b, dtype=np.float64),
        np.asarray(v_b, dtype=np.float64),
        np.asarray(a_b, dtype=np.float64),
    )
    metrics["meanJsd"] = round(float(np.mean(jsds)), 4)
    metrics["pairs"] = len(p_a) // 2
    return metrics


# ---------------------------------------------------------------------------
# Baselines
# ---------------------------------------------------------------------------


def _extract_last_event_features(items: list[JoinedScenario]) -> np.ndarray:
    """Build [one_hot(last_event) (41), log1p(dt_since_last)/8 (1)] for each ask."""
    ev_to_i = {ev: i for i, ev in enumerate(K)}
    rows: list[np.ndarray] = []
    for item in items:
        feat = item.features
        for q_i in range(len(feat.ask_after_step)):
            s_idx = int(feat.ask_after_step[q_i])
            ev = feat.step_events[s_idx]
            dt = max(0.0, float(feat.ask_t[q_i] - feat.step_t[s_idx]))
            vec = np.zeros(len(K) + 1, dtype=np.float32)
            vec[ev_to_i[ev]] = 1.0
            vec[len(K)] = math.log1p(dt) / TIME_LOG_DIVISOR
            rows.append(vec)
    return np.asarray(rows, dtype=np.float32)


def evaluate_baselines(
    train_items: list[JoinedScenario],
    val_items: list[JoinedScenario],
    test_items: list[JoinedScenario],
    seed: int = 0,
) -> dict[str, dict[str, Any]]:
    """Evaluate always-happy, label-mean, and last-event logistic regression on test split."""
    tr_p, tr_v, tr_a, tr_w = collect_targets(train_items)
    te_p, te_v, te_a, _ = collect_targets(test_items)
    n_test = te_p.shape[0]

    # 1. Always happy
    happy_mask = np.argmax(tr_p, axis=-1) == 0
    if np.any(happy_mask):
        happy_v = float(np.mean(tr_v[happy_mask]))
        happy_a = float(np.mean(tr_a[happy_mask]))
    else:
        happy_v = float(np.mean(tr_v))
        happy_a = float(np.mean(tr_a))
    p_happy = np.zeros((n_test, NUM_EMOTIONS), dtype=np.float64)
    p_happy[:, 0] = 1.0
    always_happy_metrics = evaluate_predictions(
        p_happy,
        np.full(n_test, happy_v, dtype=np.float64),
        np.full(n_test, happy_a, dtype=np.float64),
        te_p,
        te_v,
        te_a,
    )

    # 2. Label mean (agreement-weighted training mean)
    w_sum = float(np.sum(tr_w))
    if w_sum > 0.0:
        mean_p = np.sum(tr_p * tr_w[:, None], axis=0) / w_sum
        mean_v = float(np.sum(tr_v * tr_w) / w_sum)
        mean_a = float(np.sum(tr_a * tr_w) / w_sum)
    else:
        mean_p = np.mean(tr_p, axis=0)
        mean_v = float(np.mean(tr_v))
        mean_a = float(np.mean(tr_a))
    mean_p = _normalize_probs(mean_p)
    label_mean_metrics = evaluate_predictions(
        np.tile(mean_p[None, :], (n_test, 1)),
        np.full(n_test, mean_v, dtype=np.float64),
        np.full(n_test, mean_a, dtype=np.float64),
        te_p,
        te_v,
        te_a,
    )

    # 3. Logistic regression on last event + time since only
    torch.manual_seed(seed)
    x_tr = torch.from_numpy(_extract_last_event_features(train_items))
    y_tr_p = torch.from_numpy(tr_p)
    y_tr_v = torch.from_numpy(tr_v)
    y_tr_a = torch.from_numpy(tr_a)
    y_tr_w = torch.from_numpy(tr_w)

    x_va = torch.from_numpy(_extract_last_event_features(val_items)) if val_items else x_tr
    va_p, va_v, va_a, va_w = collect_targets(val_items) if val_items else (tr_p, tr_v, tr_a, tr_w)
    y_va_p = torch.from_numpy(va_p)
    y_va_v = torch.from_numpy(va_v)
    y_va_a = torch.from_numpy(va_a)
    y_va_w = torch.from_numpy(va_w)

    linear = nn.Linear(len(K) + 1, NUM_OUTPUTS)
    opt = torch.optim.AdamW(linear.parameters(), lr=2e-2, weight_decay=1e-4)
    best_val = float("inf")
    best_state = copy.deepcopy(linear.state_dict())

    for _ in range(300):
        linear.train()
        opt.zero_grad(set_to_none=True)
        out = linear(x_tr)
        loss = compute_loss(
            out[:, :NUM_EMOTIONS],
            torch.tanh(out[:, NUM_EMOTIONS]),
            torch.sigmoid(out[:, NUM_EMOTIONS + 1]),
            y_tr_p,
            y_tr_v,
            y_tr_a,
            y_tr_w,
        )
        loss.backward()
        opt.step()

        linear.eval()
        with torch.no_grad():
            v_out = linear(x_va)
            v_loss = float(
                compute_loss(
                    v_out[:, :NUM_EMOTIONS],
                    torch.tanh(v_out[:, NUM_EMOTIONS]),
                    torch.sigmoid(v_out[:, NUM_EMOTIONS + 1]),
                    y_va_p,
                    y_va_v,
                    y_va_a,
                    y_va_w,
                ).item()
            )
            if v_loss < best_val:
                best_val = v_loss
                best_state = copy.deepcopy(linear.state_dict())

    linear.load_state_dict(best_state)
    linear.eval()
    x_te = torch.from_numpy(_extract_last_event_features(test_items))
    with torch.no_grad():
        te_out = linear(x_te)
        lr_p = F.softmax(te_out[:, :NUM_EMOTIONS], dim=-1).cpu().numpy()
        lr_v = torch.tanh(te_out[:, NUM_EMOTIONS]).cpu().numpy()
        lr_a = torch.sigmoid(te_out[:, NUM_EMOTIONS + 1]).cpu().numpy()

    logreg_metrics = evaluate_predictions(lr_p, lr_v, lr_a, te_p, te_v, te_a)

    return {
        "alwaysHappy": always_happy_metrics,
        "labelMean": label_mean_metrics,
        "lastEventLogReg": logreg_metrics,
    }


# ---------------------------------------------------------------------------
# Row-wise Int8 Quantisation, Packing, & NumPy Reference Inference
# ---------------------------------------------------------------------------


def quantize_matrix(weight: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Quantise a 2D weight matrix per row to int8 with float32 scales."""
    w = np.asarray(weight, dtype=np.float32)
    if w.ndim != 2:
        raise ValueError(f"Expected 2D weight matrix, got shape {w.shape}")
    max_abs = np.max(np.abs(w), axis=1)
    scales = np.where(max_abs > 0.0, max_abs / 127.0, 0.0).astype(np.float32)
    safe_scales = np.where(scales > 0.0, scales, 1.0)[:, None]
    q = np.clip(np.rint(w / safe_scales), -127, 127).astype(np.int8)
    q[scales == 0.0, :] = 0
    return q, scales


def dequantize_matrix(q: np.ndarray, scales: np.ndarray) -> np.ndarray:
    """Dequantise row-wise int8 matrix back to float32."""
    return q.astype(np.float32) * scales.astype(np.float32)[:, None]


def _b64_encode_int8(arr: np.ndarray) -> str:
    raw = np.ascontiguousarray(arr, dtype=np.int8).tobytes()
    return base64.b64encode(raw).decode("ascii")


def _b64_decode_int8(text: str, shape: tuple[int, ...]) -> np.ndarray:
    raw = base64.b64decode(text.encode("ascii"))
    arr = np.frombuffer(raw, dtype=np.int8)
    return arr.reshape(shape).copy()


def _b64_encode_f32le(arr: np.ndarray) -> str:
    raw = np.ascontiguousarray(arr, dtype="<f4").tobytes()
    return base64.b64encode(raw).decode("ascii")


def _b64_decode_f32le(text: str, shape: tuple[int, ...]) -> np.ndarray:
    raw = base64.b64decode(text.encode("ascii"))
    arr = np.frombuffer(raw, dtype="<f4").astype(np.float32)
    return arr.reshape(shape).copy()


def export_model_dict(
    model: PipEmotionGRU,
    *,
    trained_on: str,
    training_summary: dict[str, Any],
) -> dict[str, Any]:
    """Quantise a trained PipEmotionGRU and pack into the model.json dictionary."""
    sd = model.state_dict()
    w_ih = sd["gru.weight_ih_l0"].detach().cpu().numpy()
    w_hh = sd["gru.weight_hh_l0"].detach().cpu().numpy()
    b_ih = sd["gru.bias_ih_l0"].detach().cpu().numpy()
    b_hh = sd["gru.bias_hh_l0"].detach().cpu().numpy()
    w_head = sd["head.weight"].detach().cpu().numpy()
    b_head = sd["head.bias"].detach().cpu().numpy()

    def pack_quant(mat: np.ndarray) -> dict[str, Any]:
        q, scales = quantize_matrix(mat)
        return {
            "shape": [int(mat.shape[0]), int(mat.shape[1])],
            "q": _b64_encode_int8(q),
            "scales": _b64_encode_f32le(scales),
        }

    def pack_f32(vec: np.ndarray) -> dict[str, Any]:
        return {
            "shape": [int(vec.shape[0])],
            "f32": _b64_encode_f32le(vec),
        }

    return {
        "version": MODEL_VERSION,
        "architecture": "gru-1layer-peek-fade",
        "trainedOn": trained_on,
        "emotions": list(E),
        "events": list(K),
        "queryToken": QUERY_TOKEN,
        "sizes": {
            "input": int(model.input_dim),
            "hidden": int(model.hidden_size),
            "emotions": NUM_EMOTIONS,
            "outputs": NUM_OUTPUTS,
        },
        "weights": {
            "wIh": pack_quant(w_ih),
            "wHh": pack_quant(w_hh),
            "bIh": pack_f32(b_ih),
            "bHh": pack_f32(b_hh),
            "wHead": pack_quant(w_head),
            "bHead": pack_f32(b_head),
            "fade": pack_f32(model.fade_rates().detach().cpu().numpy()),
        },
        "training": training_summary,
    }


@dataclass(frozen=True)
class QuantizedWeights:
    """Dequantised float32 arrays unpacked from model.json."""

    input_dim: int
    hidden_size: int
    w_ih: np.ndarray    # (3H, D)
    w_hh: np.ndarray    # (3H, H)
    b_ih: np.ndarray    # (3H,)
    b_hh: np.ndarray    # (3H,)
    w_head: np.ndarray  # (8, H)
    b_head: np.ndarray  # (8,)
    fade: np.ndarray    # (H,) fade rate per second


def load_quantized_weights(model_dict: dict[str, Any]) -> QuantizedWeights:
    """Unpack and validate quantised weights from a model.json dictionary."""
    if model_dict.get("version") != MODEL_VERSION:
        raise ValueError(f"Unsupported model version: {model_dict.get('version')!r}")
    if tuple(model_dict.get("emotions", ())) != E:
        raise ValueError("Model emotions do not match SPEC.md order")
    if tuple(model_dict.get("events", ())) != K:
        raise ValueError("Model events do not match SPEC.md order")

    sizes = model_dict["sizes"]
    d = int(sizes["input"])
    h = int(sizes["hidden"])
    if d != FEATURE_DIM:
        raise ValueError(f"Expected input size {FEATURE_DIM}, got {d}")
    if int(sizes["emotions"]) != NUM_EMOTIONS or int(sizes["outputs"]) != NUM_OUTPUTS:
        raise ValueError("Unexpected output sizes in model.json")

    w = model_dict["weights"]

    def unpack_quant(obj: dict[str, Any], expected: tuple[int, int]) -> np.ndarray:
        shape = tuple(int(x) for x in obj["shape"])
        if shape != expected:
            raise ValueError(f"Expected shape {expected}, got {shape}")
        q = _b64_decode_int8(obj["q"], shape)
        scales = _b64_decode_f32le(obj["scales"], (shape[0],))
        return dequantize_matrix(q, scales)

    def unpack_f32(obj: dict[str, Any], expected: tuple[int]) -> np.ndarray:
        shape = tuple(int(x) for x in obj["shape"])
        if shape != expected:
            raise ValueError(f"Expected shape {expected}, got {shape}")
        return _b64_decode_f32le(obj["f32"], shape)

    return QuantizedWeights(
        input_dim=d,
        hidden_size=h,
        w_ih=unpack_quant(w["wIh"], (3 * h, d)),
        w_hh=unpack_quant(w["wHh"], (3 * h, h)),
        b_ih=unpack_f32(w["bIh"], (3 * h,)),
        b_hh=unpack_f32(w["bHh"], (3 * h,)),
        w_head=unpack_quant(w["wHead"], (NUM_OUTPUTS, h)),
        b_head=unpack_f32(w["bHead"], (NUM_OUTPUTS,)),
        fade=unpack_f32(w["fade"], (h,)),
    )


def _np_sigmoid(x: np.ndarray) -> np.ndarray:
    return (1.0 / (1.0 + np.exp(-np.clip(x, -60.0, 60.0)))).astype(np.float32)


def _np_softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits.astype(np.float64) - float(np.max(logits))
    exps = np.exp(shifted)
    return (exps / np.sum(exps)).astype(np.float32)


def quantized_gru_step(qw: QuantizedWeights, x: np.ndarray, h: np.ndarray) -> np.ndarray:
    """Fade the memory by the time passed, then one PyTorch-exact GRU step with dequantised float32 weights."""
    hid = qw.hidden_size
    dt = max(0.0, math.expm1(float(x[IDX_DT_PREV]) * TIME_LOG_DIVISOR))
    h = (h * np.exp(-dt * qw.fade)).astype(np.float32)
    gi = (qw.w_ih @ x.astype(np.float32)) + qw.b_ih
    gh = (qw.w_hh @ h.astype(np.float32)) + qw.b_hh

    r = _np_sigmoid(gi[0:hid] + gh[0:hid])
    z = _np_sigmoid(gi[hid : 2 * hid] + gh[hid : 2 * hid])
    n = np.tanh(gi[2 * hid : 3 * hid] + r * gh[2 * hid : 3 * hid]).astype(np.float32)
    return ((1.0 - z) * n + z * h).astype(np.float32)


def quantized_head(qw: QuantizedWeights, h_peek: np.ndarray) -> tuple[np.ndarray, float, float]:
    """Apply linear head + softmax/tanh/sigmoid to peek hidden state."""
    out = (qw.w_head @ h_peek.astype(np.float32)) + qw.b_head
    probs = _np_softmax(out[:NUM_EMOTIONS])
    val = float(math.tanh(float(out[NUM_EMOTIONS])))
    aro = float(1.0 / (1.0 + math.exp(-max(-60.0, min(60.0, float(out[NUM_EMOTIONS + 1]))))))
    return probs, val, aro


def run_quantized_scenario(
    qw: QuantizedWeights,
    feat: ScenarioFeatures,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Run the quantised GRU in NumPy on one scenario, respecting peek purity."""
    h = np.zeros(qw.hidden_size, dtype=np.float32)
    states = np.empty((feat.step_x.shape[0], qw.hidden_size), dtype=np.float32)
    for t_i in range(feat.step_x.shape[0]):
        h = quantized_gru_step(qw, feat.step_x[t_i], h)
        states[t_i] = h

    num_asks = feat.ask_x.shape[0]
    ps = np.empty((num_asks, NUM_EMOTIONS), dtype=np.float32)
    vs = np.empty(num_asks, dtype=np.float32)
    as_ = np.empty(num_asks, dtype=np.float32)

    for q_i in range(num_asks):
        h_before = states[int(feat.ask_after_step[q_i])]
        h_peek = quantized_gru_step(qw, feat.ask_x[q_i], h_before)
        p, v, a = quantized_head(qw, h_peek)
        ps[q_i] = p
        vs[q_i] = v
        as_[q_i] = a
    return ps, vs, as_


def evaluate_quantized_dataset(
    qw: QuantizedWeights,
    items: list[JoinedScenario],
) -> dict[str, Any]:
    """Evaluate quantised NumPy model on a dataset split."""
    p_list, v_list, a_list = [], [], []
    for item in items:
        ps, vs, as_ = run_quantized_scenario(qw, item.features)
        p_list.append(ps)
        v_list.append(vs)
        a_list.append(as_)
    tp, tv, ta, _ = collect_targets(items)
    return evaluate_predictions(
        np.concatenate(p_list, axis=0),
        np.concatenate(v_list, axis=0),
        np.concatenate(a_list, axis=0),
        tp,
        tv,
        ta,
    )


def build_parity_dict(
    qw: QuantizedWeights,
    items: list[JoinedScenario],
    count: int = 40,
) -> dict[str, Any]:
    """Select up to `count` diverse scenarios and record 6-decimal quantised NumPy outputs."""
    by_family: dict[str, list[JoinedScenario]] = defaultdict(list)
    for item in items:
        by_family[item.features.family].append(item)
    for fam in by_family:
        by_family[fam].sort(key=lambda x: x.features.scenario_id)

    # Round-robin across families for broad coverage of all scenario types
    selected: list[JoinedScenario] = []
    fams = sorted(by_family.keys())
    cursor = 0
    while len(selected) < count:
        added = False
        for fam in fams:
            if cursor < len(by_family[fam]):
                selected.append(by_family[fam][cursor])
                added = True
                if len(selected) >= count:
                    break
        if not added:
            break
        cursor += 1

    parity_scenarios: list[dict[str, Any]] = []
    for item in selected:
        raw = scenario_features_raw(item.scenario)
        ps, vs, as_ = run_quantized_scenario(qw, item.features)
        steps_out = [
            {
                "t": round(float(m["t"]), 6),
                "e": m["e"],
                "energy": round(float(m["energy"]), 6),
                "asleep": bool(m["asleep"]),
                "hour": round(float(m["hour"]), 6),
            }
            for m in raw["step_meta"]
        ]
        asks_out = [
            {
                "t": round(float(m["t"]), 6),
                "energy": round(float(m["energy"]), 6),
                "asleep": bool(m["asleep"]),
                "hour": round(float(m["hour"]), 6),
                "p": [round(float(x), 6) for x in ps[i]],
                "v": round(float(vs[i]), 6),
                "a": round(float(as_[i]), 6),
            }
            for i, m in enumerate(raw["ask_meta"])
        ]
        parity_scenarios.append(
            {
                "id": item.scenario["id"],
                "family": item.scenario["family"],
                "start": {
                    "energy": round(float(item.scenario["start"]["energy"]), 6),
                    "familiarity": round(float(item.scenario["start"]["familiarity"]), 6),
                    "hour": round(float(item.scenario["start"]["hour"]), 6),
                },
                "steps": steps_out,
                "asks": asks_out,
            }
        )

    return {
        "version": MODEL_VERSION,
        "count": len(parity_scenarios),
        "scenarios": parity_scenarios,
    }


# ---------------------------------------------------------------------------
# Reporting & CLI
# ---------------------------------------------------------------------------


def _format_metrics_table(rows: list[tuple[str, dict[str, Any]]]) -> str:
    header = (
        f"{'Model':<24} {'Top1':>6} {'Top1±.1':>8} {'KL':>7} "
        f"{'vMAE':>6} {'aMAE':>6} {'ECE':>6} | "
        + " ".join(f"{e[:5]:>5}" for e in E)
    )
    sep = "-" * len(header)
    lines = [header, sep]
    for name, m in rows:
        rec_parts = []
        for e in E:
            r = m["recall"].get(e)
            rec_parts.append(f"{r:5.2f}" if r is not None else "  n/a")
        lines.append(
            f"{name:<24} {m['top1']:6.3f} {m['top1Tie']:8.3f} {m['kl']:7.4f} "
            f"{m['vMae']:6.3f} {m['aMae']:6.3f} {m['ece']:6.3f} | "
            + " ".join(rec_parts)
        )
    return "\n".join(lines)


def _infer_trained_on(label_paths: list[Path], explicit: str | None) -> str:
    if explicit:
        return explicit
    names = [p.name for p in label_paths]
    if any("fake" in p.name.lower() for p in label_paths):
        return f"fake ({', '.join(names)})"
    return f"real ({', '.join(names)})"


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train and export PIP's browser GRU emotion model.")
    parser.add_argument("--labels", type=Path, nargs="+", required=True, help="Annotator label JSONL files")
    parser.add_argument("--scenarios", type=Path, required=True, help="Scenarios JSONL file")
    parser.add_argument("--out", type=Path, required=True, help="Output directory for model.json and parity.json")
    parser.add_argument("--hidden", type=int, default=32, help="GRU hidden size (default: 32)")
    parser.add_argument("--epochs", type=int, default=150, help="Max training epochs per seed (default: 150)")
    parser.add_argument("--seeds", type=int, default=3, help="Number of random seeds (default: 3)")
    parser.add_argument("--batch-size", type=int, default=32, help="Mini-batch size (default: 32)")
    parser.add_argument("--lr", type=float, default=3e-3, help="Learning rate (default: 3e-3)")
    parser.add_argument("--weight-decay", type=float, default=1e-4, help="AdamW weight decay (default: 1e-4)")
    parser.add_argument("--dropout", type=float, default=0.15, help="Head dropout (default: 0.15)")
    parser.add_argument("--patience", type=int, default=25, help="Early stopping patience (default: 25)")
    parser.add_argument("--threads", type=int, default=4, help="CPU threads, capped at 4 (default: 4)")
    parser.add_argument("--trained-on", type=str, default=None, help="Label source description for model.json")
    parser.add_argument("--unlabeled", type=Path, default=None, help="Scenarios for a group of teachers to label")
    parser.add_argument("--teachers", type=int, default=5, help="Teachers for --unlabeled (default: 5)")
    parser.add_argument("--teacher-hidden", type=int, default=64, help="Teachers' hidden size (default: 64)")
    parser.add_argument("--no-lfo", action="store_true", help="Skip leave-4-families-out evaluation")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    t_start = time.perf_counter()

    # Cap CPU threads to at most 4 (M1 8GB constraint)
    torch.set_num_threads(min(4, max(1, int(args.threads))))
    try:
        torch.set_num_interop_threads(1)
    except RuntimeError:
        pass

    scenarios = read_jsonl(args.scenarios)
    label_lists = [read_jsonl(p) for p in args.labels]
    joined = join_annotations(scenarios, label_lists)
    train_items, val_items, test_items = split_scenarios(joined)

    print(
        f"Loaded {len(joined)} labeled scenarios from {len(args.labels)} annotator file(s): "
        f"train={len(train_items)}, val={len(val_items)}, test={len(test_items)}"
    )

    # Teachers see the training split only, so the test split stays unseen by them and by their student.
    distilled: list[JoinedScenario] = []
    teacher_losses: list[float] = []
    if args.unlabeled:
        known = {str(sc["id"]) for sc in scenarios}
        unlabeled = read_jsonl(args.unlabeled)
        if any(str(sc["id"]) in known for sc in unlabeled):
            raise ValueError("Unlabeled scenarios reuse ids of the labeled ones")
        teachers = []
        for i in range(args.teachers):
            teacher, info = train_single_seed(
                train_items, val_items, hidden_size=args.teacher_hidden, epochs=args.epochs, batch_size=args.batch_size,
                lr=args.lr, weight_decay=args.weight_decay, dropout=args.dropout, patience=args.patience,
                seed=100 + i, augment=True,
            )
            teachers.append(teacher)
            teacher_losses.append(info["bestValLoss"])
        distilled = distill_from_teachers(teachers, unlabeled)
        t_p, t_v, t_a, _ = collect_targets(test_items)
        crowd = [predict_dataset(teacher, test_items)[:3] for teacher in teachers]
        crowd_metrics = evaluate_predictions(*(np.mean([c[k] for c in crowd], axis=0) for k in range(3)), t_p, t_v, t_a)
        print(f"{len(teachers)} teachers together on test: top1={crowd_metrics['top1']:.3f} kl={crowd_metrics['kl']:.4f}")

    # Train multiple seeds, keep best validation seed
    best_model: PipEmotionGRU | None = None
    best_seed_info: dict[str, Any] = {}
    seed_runs: list[dict[str, Any]] = []
    for seed in range(args.seeds):
        model, info = train_single_seed(
            train_items + distilled,
            val_items,
            hidden_size=args.hidden,
            epochs=args.epochs,
            batch_size=args.batch_size,
            lr=args.lr,
            weight_decay=args.weight_decay,
            dropout=args.dropout,
            patience=args.patience,
            seed=seed,
            augment=True,
        )
        seed_runs.append(info)
        if best_model is None or info["bestValLoss"] < best_seed_info["bestValLoss"]:
            best_model = model
            best_seed_info = info

    assert best_model is not None

    # Evaluate float model, baselines, and annotator ceiling on test split
    te_p, te_v, te_a, _ = collect_targets(test_items)
    pred_p, pred_v, pred_a, _ = predict_dataset(best_model, test_items)
    test_metrics = evaluate_predictions(pred_p, pred_v, pred_a, te_p, te_v, te_a)
    baselines = evaluate_baselines(train_items, val_items, test_items, seed=0)
    ceiling_test = compute_annotator_ceiling(test_items)

    # Leave-4-families-out evaluation
    lfo_summary: dict[str, Any] | None = None
    if not args.no_lfo and len({x.features.family for x in joined}) >= 5:
        held_out, lfo_train, lfo_val, lfo_test = select_leave_families_out(joined, n_held_out=4)
        lfo_model, lfo_info = train_single_seed(
            lfo_train,
            lfo_val,
            hidden_size=args.hidden,
            epochs=args.epochs,
            batch_size=args.batch_size,
            lr=args.lr,
            weight_decay=args.weight_decay,
            dropout=args.dropout,
            patience=args.patience,
            seed=best_seed_info["seed"],
            augment=True,
        )
        lfo_tp, lfo_tv, lfo_ta, _ = collect_targets(lfo_test)
        lfo_pp, lfo_pv, lfo_pa, _ = predict_dataset(lfo_model, lfo_test)
        lfo_metrics = evaluate_predictions(lfo_pp, lfo_pv, lfo_pa, lfo_tp, lfo_tv, lfo_ta)
        lfo_summary = {
            "heldOutFamilies": held_out,
            "bestEpoch": lfo_info["bestEpoch"],
            "metrics": lfo_metrics,
        }

    # Export quantised model & evaluate quantised NumPy model on test split
    trained_on = _infer_trained_on(args.labels, args.trained_on)
    provisional_summary: dict[str, Any] = {
        "scenarios": len(joined),
        "annotators": len(args.labels),
        "splitSizes": {"train": len(train_items), "val": len(val_items), "test": len(test_items)},
        "distilled": {"scenarios": len(distilled), "teacherValLosses": teacher_losses} if distilled else None,
        "seeds": args.seeds,
        "seedRuns": seed_runs,
        "bestSeed": best_seed_info["seed"],
        "bestEpoch": best_seed_info["bestEpoch"],
        "epochs": args.epochs,
        "test": test_metrics,
        "baselines": baselines,
        "annotatorCeiling": ceiling_test,
        "leaveFamiliesOut": lfo_summary,
    }
    model_dict = export_model_dict(best_model, trained_on=trained_on, training_summary=provisional_summary)
    qw = load_quantized_weights(model_dict)
    quant_test_metrics = evaluate_quantized_dataset(qw, test_items)
    model_dict["training"]["quantizedTest"] = quant_test_metrics

    args.out.mkdir(parents=True, exist_ok=True)
    model_json_str = json.dumps(model_dict, ensure_ascii=False, separators=(",", ":"))
    model_bytes = len(model_json_str.encode("utf-8"))
    if model_bytes > MAX_MODEL_JSON_BYTES:
        raise RuntimeError(
            f"model.json exceeds {MAX_MODEL_JSON_BYTES} byte budget: {model_bytes} bytes"
        )
    model_path = args.out / "model.json"
    model_path.write_text(model_json_str + "\n", encoding="utf-8")

    # Write parity.json with 40 scenarios computed by the quantised NumPy network
    parity_source = test_items if len(test_items) >= 40 else joined
    parity_dict = build_parity_dict(qw, parity_source, count=40)
    parity_path = args.out / "parity.json"
    parity_path.write_text(
        json.dumps(parity_dict, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    elapsed = time.perf_counter() - t_start

    # Print formatted results table
    table_rows: list[tuple[str, dict[str, Any]]] = [
        ("Always happy", baselines["alwaysHappy"]),
        ("Label mean", baselines["labelMean"]),
        ("Last-event logreg", baselines["lastEventLogReg"]),
        ("GRU (float, test)", test_metrics),
        ("GRU (int8, test)", quant_test_metrics),
    ]
    if lfo_summary is not None:
        table_rows.append(("GRU (leave-4-fam-out)", lfo_summary["metrics"]))
    if ceiling_test is not None:
        table_rows.append(("Annotator ceiling", ceiling_test))

    print()
    print(_format_metrics_table(table_rows))
    if lfo_summary is not None:
        print(f"Leave-4-families-out held out: {', '.join(lfo_summary['heldOutFamilies'])}")
    if ceiling_test is not None:
        print(f"Annotator ceiling pairwise mean JSD: {ceiling_test['meanJsd']:.4f} ({ceiling_test['pairs']} pairs)")
    print(
        f"Best seed: {best_seed_info['seed']} (epoch {best_seed_info['bestEpoch']}, "
        f"val_loss={best_seed_info['bestValLoss']:.4f}) | "
        f"model.json: {model_bytes} bytes ({model_bytes / 1024:.1f} kB) | "
        f"parity.json: {parity_dict['count']} scenarios | elapsed: {elapsed:.1f}s"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
