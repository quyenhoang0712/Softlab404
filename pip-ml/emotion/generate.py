#!/usr/bin/env python3
"""Generate realistic, diverse, validated visit scenarios for PIP's emotion model."""

from __future__ import annotations

import argparse
from collections import Counter
import json
import math
from pathlib import Path
import random
import sys
from typing import Any, Callable

try:
    from .common import (
        IGNORED_MIN_GAP_S,
        K,
        VISITOR_EVENTS,
        WAKING_EVENTS,
        asleep_at,
        energy_at,
        validate,
        write_jsonl,
    )
except ImportError:  # pragma: no cover - direct script execution
    from common import (
        IGNORED_MIN_GAP_S,
        K,
        VISITOR_EVENTS,
        WAKING_EVENTS,
        asleep_at,
        energy_at,
        validate,
        write_jsonl,
    )

MAX_DURATION_S = 1800.0
MAX_STEPS = 25
DELAY_SWEEP_OFFSETS: tuple[float, ...] = (5.0, 30.0, 90.0, 240.0, 600.0)

_SORTED_K = tuple(K)
_SORTED_WAKING = tuple(sorted(WAKING_EVENTS))
_SORTED_VISITOR = tuple(sorted(VISITOR_EVENTS))
_NON_SLEEP_NON_IGNORED = tuple(e for e in K if e not in {"rest", "ignored"})


def log_uniform(rng: random.Random, lo: float, hi: float) -> float:
    """Sample a positive value log-uniformly from [lo, hi], rounded to 0.1 s."""
    if hi <= lo:
        return round(lo, 1)
    val = math.exp(rng.uniform(math.log(lo), math.log(hi)))
    return round(val, 1)


def _sample_energy(rng: random.Random, *, low_prob: float = 0.28, lo: float = 0.03, hi: float = 1.0) -> float:
    if lo >= 0.35 or hi <= 0.35:
        return round(rng.uniform(lo, hi), 3)
    if rng.random() < low_prob:
        return round(rng.uniform(lo, 0.349), 3)
    return round(rng.uniform(0.35, hi), 3)


def _sample_hour(rng: random.Random, *, night_prob: float = 0.28) -> float:
    if rng.random() < night_prob:
        # Late night: [23, 24) U [0, 5), total 6 hours
        offset = rng.uniform(0.0, 6.0)
        hour = (23.0 + offset) % 24.0
        return round(hour, 2)
    return round(rng.uniform(5.0, 22.99), 2)


def _sample_familiarity(rng: random.Random, lo: float = 0.0, hi: float = 1.0) -> float:
    return round(rng.uniform(lo, hi), 3)


def _make_start(
    rng: random.Random,
    *,
    energy: float | None = None,
    familiarity: float | None = None,
    hour: float | None = None,
    low_energy_prob: float = 0.28,
    night_prob: float = 0.28,
) -> dict[str, float]:
    return {
        "energy": energy if energy is not None else _sample_energy(rng, low_prob=low_energy_prob),
        "familiarity": familiarity if familiarity is not None else _sample_familiarity(rng),
        "hour": hour if hour is not None else _sample_hour(rng, night_prob=night_prob),
    }


class Timeline:
    """Helper to assemble strictly valid, monotonic step timelines within 30 min."""

    def __init__(self, max_steps: int = MAX_STEPS, max_t: float = MAX_DURATION_S) -> None:
        self.steps: list[dict[str, Any]] = []
        self.asleep = False
        self.last_attention_t = 0.0
        self.max_steps = max_steps
        self.max_t = max_t

    @property
    def t(self) -> float:
        return float(self.steps[-1]["t"]) if self.steps else 0.0

    def can_add(self, event: str, target_t: float) -> bool:
        if len(self.steps) >= self.max_steps:
            return False
        if target_t < 0 or target_t > self.max_t:
            return False
        if self.steps and target_t <= self.steps[-1]["t"]:
            return False
        if self.asleep and event not in WAKING_EVENTS:
            return False
        if event == "ignored" and (target_t - self.last_attention_t) < IGNORED_MIN_GAP_S:
            return False
        return True

    def add(self, event: str, gap: float) -> float | None:
        if len(self.steps) >= self.max_steps:
            return None
        if not self.steps:
            target_t = round(max(0.0, gap), 1)
        else:
            target_t = round(self.steps[-1]["t"] + max(0.5, gap), 1)
            if target_t <= self.steps[-1]["t"]:
                target_t = round(self.steps[-1]["t"] + 0.5, 1)

        if event == "ignored":
            min_t = round(self.last_attention_t + IGNORED_MIN_GAP_S + 0.5, 1)
            if target_t < min_t:
                target_t = min_t
            if self.steps and target_t <= self.steps[-1]["t"]:
                target_t = round(self.steps[-1]["t"] + 0.5, 1)

        if not self.can_add(event, target_t):
            return None

        self.steps.append({"t": target_t, "e": event})
        if self.asleep:
            self.asleep = False
            self.last_attention_t = target_t
        else:
            if event == "rest":
                self.asleep = True
                self.last_attention_t = target_t
            elif event == "ignored" or event in WAKING_EVENTS:
                self.last_attention_t = target_t
        return target_t


def _pick_asks(
    rng: random.Random,
    steps: list[dict[str, Any]],
    candidate_times: list[float] | None = None,
    *,
    min_asks: int = 1,
    max_asks: int = 4,
    max_t: float = MAX_DURATION_S,
) -> list[float]:
    """Select 1..4 strictly increasing ask timestamps after steps[0]['t']."""
    first_t = float(steps[0]["t"])
    last_t = float(steps[-1]["t"])
    desired = rng.randint(min_asks, max_asks)

    cleaned: list[float] = []
    if candidate_times:
        for ct in sorted(candidate_times):
            ct_r = round(ct, 1)
            if ct_r > first_t and ct_r <= max_t:
                if not cleaned or ct_r - cleaned[-1] >= 2.0:
                    cleaned.append(ct_r)

    # Ensure at least one ask after the final step (unless max_t prevents it).
    if last_t < max_t - 1.0:
        tail_hi = min(180.0, max_t - last_t)
        tail_lo = min(2.0, tail_hi)
        tail_ask = round(last_t + log_uniform(rng, tail_lo, max(tail_lo, tail_hi)), 1)
        if tail_ask > first_t and tail_ask <= max_t:
            if not any(abs(c - tail_ask) < 2.0 for c in cleaned):
                cleaned.append(tail_ask)

    # Add intermediate asks if needed.
    attempts = 0
    while len(cleaned) < desired and attempts < 30:
        attempts += 1
        anchor_idx = rng.randrange(len(steps))
        anchor_t = float(steps[anchor_idx]["t"])
        if anchor_idx + 1 < len(steps):
            next_t = float(steps[anchor_idx + 1]["t"])
            if next_t - anchor_t >= 2.0:
                dt = log_uniform(rng, 1.0, min(next_t - anchor_t - 0.5, 120.0))
                cand = round(anchor_t + dt, 1)
            else:
                continue
        else:
            rem = max_t - anchor_t
            if rem < 2.0:
                continue
            cand = round(anchor_t + log_uniform(rng, 1.5, min(rem, 300.0)), 1)
        if cand > first_t and cand <= max_t and all(abs(c - cand) >= 2.0 for c in cleaned):
            cleaned.append(cand)

    cleaned.sort()
    if len(cleaned) > desired:
        # Always prefer keeping the latest ask plus a subset of earlier ones.
        last_item = cleaned[-1]
        earlier = cleaned[:-1]
        chosen = sorted(rng.sample(earlier, desired - 1)) + [last_item]
        cleaned = chosen

    if not cleaned:
        fallback = round(min(max_t, max(first_t + 2.0, last_t + 5.0)), 1)
        cleaned = [fallback]
    return cleaned


def _build_scenario(
    family: str,
    start: dict[str, float],
    steps: list[dict[str, Any]],
    ask: list[float],
) -> dict[str, Any]:
    return {
        "id": "pending",
        "family": family,
        "start": start,
        "steps": steps,
        "ask": ask,
    }


# ---------------------------------------------------------------------------
# 28 Named Scenario Families
# ---------------------------------------------------------------------------

def fam_newcomer_explore(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng, familiarity=_sample_familiarity(rng, 0.0, 0.25))
    tl = Timeline()
    tl.add("room_enter", 0.0)
    if rng.random() < 0.55:
        tl.add(rng.choice(["lighting_day", "lighting_night"]), log_uniform(rng, 1.5, 10.0))
    if rng.random() < 0.7:
        tl.add("hover", log_uniform(rng, 2.0, 14.0))
    if rng.random() < 0.75:
        tl.add(rng.choice(["click", "say_greeting"]), log_uniform(rng, 2.0, 12.0))
    if rng.random() < 0.5:
        tl.add("say_how_are_you", log_uniform(rng, 3.0, 18.0))
    if rng.random() < 0.45:
        tl.add("workspace_open", log_uniform(rng, 4.0, 20.0))
        if rng.random() < 0.6:
            tl.add("pip_command", log_uniform(rng, 3.0, 15.0))
            tl.add(rng.choice(["command_ok", "command_err"]), log_uniform(rng, 2.0, 10.0))
        if rng.random() < 0.5:
            tl.add("workspace_close", log_uniform(rng, 5.0, 25.0))
    if rng.random() < 0.4:
        tl.add("camera_start", log_uniform(rng, 4.0, 20.0))
        if rng.random() < 0.7:
            tl.add("gesture_ok", log_uniform(rng, 3.0, 15.0))
        tl.add("camera_stop", log_uniform(rng, 5.0, 25.0))
    if rng.random() < 0.5:
        tl.add(rng.choice(["head_pat", "prop_lamp", "say_praise", "prop_play"]), log_uniform(rng, 4.0, 25.0))
    asks = _pick_asks(rng, tl.steps, min_asks=1, max_asks=3)
    return [_build_scenario("newcomer_explore", start, tl.steps, asks)]


def fam_affection(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.7:
        tl.add("room_enter", 0.0)
        tl.add(rng.choice(["say_greeting", "head_pat", "hover"]), log_uniform(rng, 1.5, 10.0))
    else:
        tl.add(rng.choice(["head_pat", "say_greeting", "say_love"]), 0.0)
    warm_pool = ["head_pat", "say_praise", "say_love", "say_thanks", "say_laugh", "say_how_are_you", "hover", "feedback_pos"]
    for _ in range(rng.randint(2, 7)):
        t_ev = tl.add(rng.choice(warm_pool), log_uniform(rng, 2.0, 35.0))
        if t_ev is not None and rng.random() < 0.45:
            cands.append(t_ev + log_uniform(rng, 3.0, 20.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=4)
    return [_build_scenario("affection", start, tl.steps, asks)]


def fam_grudge(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.7:
        tl.add("room_enter", 0.0)
        if rng.random() < 0.4:
            tl.add(rng.choice(["click", "hover", "say_greeting"]), log_uniform(rng, 2.0, 12.0))
    # One to three poke sprees
    poke_count = rng.randint(1, 3)
    for i in range(poke_count):
        gap = 0.0 if not tl.steps else log_uniform(rng, 3.0, 25.0)
        t_p = tl.add("poke_spam", gap)
        if t_p is not None and i == poke_count - 1:
            cands.append(t_p + log_uniform(rng, 4.0, 18.0))
    # Kindness after varying delay (short grudge vs cooling off)
    delay = log_uniform(rng, 6.0, 240.0)
    t_k1 = tl.add(rng.choice(["head_pat", "say_praise", "say_love", "say_thanks"]), delay)
    if t_k1 is not None:
        cands.append(t_k1 + log_uniform(rng, 3.0, 20.0))
    # Optional second kindness
    if rng.random() < 0.75:
        t_k2 = tl.add(rng.choice(["head_pat", "say_praise", "say_sorry", "say_love", "prop_play"]), log_uniform(rng, 6.0, 45.0))
        if t_k2 is not None:
            cands.append(t_k2 + log_uniform(rng, 5.0, 60.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("grudge", start, tl.steps, asks)]


def fam_insult_sorry(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.65:
        tl.add("room_enter", 0.0)
        if rng.random() < 0.5:
            tl.add(rng.choice(["say_greeting", "head_pat", "click"]), log_uniform(rng, 2.0, 15.0))
    offence = rng.choice(["say_insult", "say_insult", "feedback_neg", "poke_spam"])
    t_off = tl.add(offence, 0.0 if not tl.steps else log_uniform(rng, 3.0, 25.0))
    if t_off is not None:
        cands.append(t_off + log_uniform(rng, 4.0, 20.0))
    # One or repeated sorry
    for _ in range(rng.randint(1, 3)):
        t_s = tl.add("say_sorry", log_uniform(rng, 8.0, 75.0))
        if t_s is not None:
            cands.append(t_s + log_uniform(rng, 4.0, 25.0))
    if rng.random() < 0.55:
        t_warm = tl.add(rng.choice(["head_pat", "say_praise", "say_love", "say_thanks"]), log_uniform(rng, 8.0, 40.0))
        if t_warm is not None:
            cands.append(t_warm + log_uniform(rng, 5.0, 60.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("insult_sorry", start, tl.steps, asks)]


def fam_repeat_offence_after_sorry(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.6:
        tl.add("room_enter", 0.0)
    offence = rng.choice(["say_insult", "poke_spam", "feedback_neg"])
    t1 = tl.add(offence, 0.0 if not tl.steps else log_uniform(rng, 3.0, 20.0))
    if t1 is not None:
        cands.append(t1 + log_uniform(rng, 4.0, 15.0))
    t_sorry = tl.add("say_sorry", log_uniform(rng, 10.0, 50.0))
    if t_sorry is not None:
        cands.append(t_sorry + log_uniform(rng, 5.0, 20.0))
    if rng.random() < 0.5:
        tl.add(rng.choice(["head_pat", "say_how_are_you", "click"]), log_uniform(rng, 8.0, 30.0))
    # Same offence again!
    t2 = tl.add(offence, log_uniform(rng, 10.0, 90.0))
    if t2 is not None:
        cands.append(t2 + log_uniform(rng, 4.0, 25.0))
    if rng.random() < 0.4:
        t_s2 = tl.add("say_sorry", log_uniform(rng, 10.0, 60.0))
        if t_s2 is not None:
            cands.append(t_s2 + log_uniform(rng, 5.0, 45.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("repeat_offence_after_sorry", start, tl.steps, asks)]


def fam_praise_wearoff(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.5:
        tl.add("room_enter", 0.0)
    n_praise = rng.randint(4, 10)
    for i in range(n_praise):
        ev = "say_praise" if rng.random() < 0.8 else rng.choice(["say_love", "feedback_pos", "say_thanks"])
        t_p = tl.add(ev, 0.0 if not tl.steps else log_uniform(rng, 2.0, 18.0))
        if t_p is not None and i in (0, 2, n_praise - 1):
            cands.append(t_p + log_uniform(rng, 2.0, 10.0))
    if rng.random() < 0.35:
        tl.add(rng.choice(["head_pat", "say_laugh"]), log_uniform(rng, 5.0, 20.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("praise_wearoff", start, tl.steps, asks)]


def fam_learner(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.6:
        tl.add("room_enter", 0.0)
    tl.add("workspace_open", 0.0 if not tl.steps else log_uniform(rng, 2.0, 15.0))
    n_turns = rng.randint(4, 16)
    ok_streak = 0
    for i in range(n_turns):
        if len(tl.steps) >= MAX_STEPS - 3:
            break
        if rng.random() < 0.35:
            tl.add("pip_command", log_uniform(rng, 2.0, 18.0))
        if rng.random() < 0.62:
            t_ev = tl.add("command_ok", log_uniform(rng, 2.0, 20.0))
            ok_streak += 1
            if ok_streak >= 2 and rng.random() < 0.72:
                t_lp = tl.add("lesson_pass", log_uniform(rng, 2.0, 12.0))
                if t_lp is not None:
                    cands.append(t_lp + log_uniform(rng, 3.0, 20.0))
                ok_streak = 0
            elif t_ev is not None and i == n_turns // 2:
                cands.append(t_ev + log_uniform(rng, 3.0, 15.0))
        else:
            t_err = tl.add("command_err", log_uniform(rng, 2.0, 20.0))
            ok_streak = 0
            if t_err is not None and rng.random() < 0.45:
                tl.add(rng.choice(["feedback_neg", "suggestion_accept", "suggestion_dismiss"]), log_uniform(rng, 2.0, 15.0))
        if rng.random() < 0.25:
            tl.add(rng.choice(["feedback_pos", "say_thanks", "say_praise", "suggestion_accept"]), log_uniform(rng, 2.0, 15.0))
    if rng.random() < 0.65:
        tl.add("workspace_close", log_uniform(rng, 4.0, 30.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=4)
    return [_build_scenario("learner", start, tl.steps, asks)]


def fam_silence_return(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    tl.add("room_enter", 0.0)
    # Optional warmup activity before silence
    if rng.random() < 0.8:
        for _ in range(rng.randint(1, 3)):
            tl.add(
                rng.choice(["head_pat", "prop_play", "music_play", "say_greeting", "say_how_are_you", "click", "hide_seek"]),
                log_uniform(rng, 2.0, 20.0),
            )
    # Long silence -> ignored
    t_ig1 = tl.add("ignored", log_uniform(rng, 115.0, 260.0))
    if t_ig1 is not None:
        cands.append(t_ig1 + log_uniform(rng, 5.0, 40.0))
    # Sometimes ignored a second time (very long wait)
    if rng.random() < 0.4:
        t_ig2 = tl.add("ignored", log_uniform(rng, 120.0, 300.0))
        if t_ig2 is not None:
            cands.append(t_ig2 + log_uniform(rng, 5.0, 30.0))
    # Visitor returns with attention (most of the time)
    if rng.random() < 0.85:
        t_ret = tl.add(
            rng.choice(["say_greeting", "head_pat", "click", "say_how_are_you", "say_sorry", "hover"]),
            log_uniform(rng, 10.0, 120.0),
        )
        if t_ret is not None:
            cands.append(t_ret + log_uniform(rng, 3.0, 25.0))
        if rng.random() < 0.5:
            tl.add(rng.choice(["head_pat", "say_praise", "prop_play", "say_love"]), log_uniform(rng, 5.0, 30.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("silence_return", start, tl.steps, asks)]


def fam_mischief_response(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.65:
        tl.add("room_enter", 0.0)
    if rng.random() < 0.45:
        tl.add(rng.choice(["hover", "prop_play", "click"]), log_uniform(rng, 2.0, 20.0))
    t_m = tl.add("mischief_knock", 0.0 if not tl.steps else log_uniform(rng, 4.0, 45.0))
    if t_m is not None:
        cands.append(t_m + log_uniform(rng, 3.0, 18.0))
    # Visitor notices and reacts
    if rng.random() < 0.92:
        t_r = tl.add("mischief_righted", log_uniform(rng, 5.0, 45.0))
        if t_r is not None:
            cands.append(t_r + log_uniform(rng, 3.0, 20.0))
    reaction = rng.choice(["amused", "gentle", "scold", "poke", "zap_follow"])
    if reaction == "amused":
        tl.add("say_laugh", log_uniform(rng, 2.0, 15.0))
        if rng.random() < 0.6:
            tl.add("head_pat", log_uniform(rng, 3.0, 20.0))
    elif reaction == "gentle":
        tl.add("head_pat", log_uniform(rng, 3.0, 15.0))
        tl.add(rng.choice(["say_how_are_you", "say_praise", "hover"]), log_uniform(rng, 3.0, 20.0))
    elif reaction == "scold":
        tl.add(rng.choice(["feedback_neg", "say_insult"]), log_uniform(rng, 2.0, 15.0))
        if rng.random() < 0.45:
            tl.add("say_sorry", log_uniform(rng, 15.0, 60.0))
    elif reaction == "poke":
        tl.add("poke_spam", log_uniform(rng, 3.0, 15.0))
    else:
        tl.add("mischief_zap", log_uniform(rng, 6.0, 30.0))
        tl.add(rng.choice(["head_pat", "say_how_are_you", "say_laugh"]), log_uniform(rng, 3.0, 18.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("mischief_response", start, tl.steps, asks)]


def fam_zap_and_comfort(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.6:
        tl.add("room_enter", 0.0)
    if rng.random() < 0.4:
        tl.add(rng.choice(["prop_play", "mischief_knock", "click"]), log_uniform(rng, 3.0, 25.0))
    t_z = tl.add("mischief_zap", 0.0 if not tl.steps else log_uniform(rng, 4.0, 40.0))
    if t_z is not None:
        cands.append(t_z + log_uniform(rng, 3.0, 15.0))
    style = rng.choice(["comfort", "comfort", "tease", "check_and_rest"])
    if style == "comfort":
        t_c = tl.add(rng.choice(["say_how_are_you", "head_pat", "say_sorry"]), log_uniform(rng, 3.0, 20.0))
        if t_c is not None:
            cands.append(t_c + log_uniform(rng, 4.0, 20.0))
        tl.add(rng.choice(["head_pat", "say_love", "prop_lamp"]), log_uniform(rng, 4.0, 25.0))
    elif style == "tease":
        tl.add("say_laugh", log_uniform(rng, 2.0, 15.0))
        if rng.random() < 0.5:
            tl.add(rng.choice(["head_pat", "say_sorry", "poke_spam"]), log_uniform(rng, 6.0, 30.0))
    else:
        tl.add("head_pat", log_uniform(rng, 4.0, 20.0))
        tl.add("prop_lamp", log_uniform(rng, 6.0, 30.0))
        if rng.random() < 0.5:
            tl.add("rest", log_uniform(rng, 10.0, 45.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=4)
    return [_build_scenario("zap_and_comfort", start, tl.steps, asks)]


def fam_hide_seek_game(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.65:
        tl.add("room_enter", 0.0)
        if rng.random() < 0.5:
            tl.add(rng.choice(["say_greeting", "click", "head_pat"]), log_uniform(rng, 2.0, 12.0))
    rounds = rng.randint(1, 2)
    for _ in range(rounds):
        t_hs = tl.add("hide_seek", 0.0 if not tl.steps else log_uniform(rng, 4.0, 25.0))
        if t_hs is not None and rng.random() < 0.4:
            cands.append(t_hs + log_uniform(rng, 4.0, 15.0))
        if rng.random() < 0.55:
            tl.add(rng.choice(["hover", "click", "say_how_are_you"]), log_uniform(rng, 5.0, 25.0))
        t_fh = tl.add("found_hiding", log_uniform(rng, 6.0, 35.0))
        if t_fh is not None:
            cands.append(t_fh + log_uniform(rng, 3.0, 15.0))
        if rng.random() < 0.8:
            tl.add(rng.choice(["say_laugh", "head_pat", "say_praise", "prop_play"]), log_uniform(rng, 3.0, 20.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("hide_seek_game", start, tl.steps, asks)]


def fam_music_and_toys(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.6:
        tl.add("room_enter", 0.0)
    play_seq = ["music_play", "prop_play", "say_laugh", "head_pat", "hover", "click", "say_praise", "hide_seek"]
    # Always include at least one music_play and one prop_play
    first_two = ["music_play", "prop_play"]
    rng.shuffle(first_two)
    for ev in first_two:
        t_ev = tl.add(ev, 0.0 if not tl.steps else log_uniform(rng, 4.0, 30.0))
        if t_ev is not None:
            cands.append(t_ev + log_uniform(rng, 5.0, 25.0))
    for _ in range(rng.randint(1, 8)):
        ev = rng.choice(play_seq)
        t_ev = tl.add(ev, log_uniform(rng, 5.0, 45.0))
        if ev == "hide_seek" and t_ev is not None and rng.random() < 0.7:
            tl.add("found_hiding", log_uniform(rng, 6.0, 25.0))
    if rng.random() < 0.45:
        tl.add("prop_lamp", log_uniform(rng, 15.0, 80.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=4)
    return [_build_scenario("music_and_toys", start, tl.steps, asks)]


def fam_camera_gestures(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.6:
        tl.add("room_enter", 0.0)
    tl.add("camera_start", 0.0 if not tl.steps else log_uniform(rng, 2.0, 15.0))
    n_gest = rng.randint(1, 5)
    for i in range(n_gest):
        t_g = tl.add("gesture_ok", log_uniform(rng, 3.0, 25.0))
        if t_g is not None and i in (0, n_gest - 1):
            cands.append(t_g + log_uniform(rng, 3.0, 18.0))
        if rng.random() < 0.45:
            tl.add(rng.choice(["say_laugh", "say_praise", "feedback_pos", "head_pat", "say_thanks"]), log_uniform(rng, 2.0, 12.0))
    if rng.random() < 0.85:
        t_stop = tl.add("camera_stop", log_uniform(rng, 5.0, 40.0))
        if t_stop is not None:
            cands.append(t_stop + log_uniform(rng, 5.0, 40.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=4)
    return [_build_scenario("camera_gestures", start, tl.steps, asks)]


def fam_late_night(rng: random.Random) -> list[dict[str, Any]]:
    night_hour = round((23.0 + rng.uniform(0.0, 6.0)) % 24.0, 2)
    start = _make_start(rng, energy=_sample_energy(rng, low_prob=0.65, lo=0.05, hi=0.65), hour=night_hour)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.7:
        tl.add("room_enter", 0.0)
    tl.add("lighting_night", 0.0 if not tl.steps else log_uniform(rng, 2.0, 15.0))
    if rng.random() < 0.75:
        t_l = tl.add("prop_lamp", log_uniform(rng, 4.0, 35.0))
        if t_l is not None:
            cands.append(t_l + log_uniform(rng, 8.0, 60.0))
    quiet_evs = ["hover", "head_pat", "say_how_are_you", "music_play", "say_love", "say_thanks", "click"]
    for _ in range(rng.randint(1, 4)):
        t_ev = tl.add(rng.choice(quiet_evs), log_uniform(rng, 8.0, 60.0))
        if t_ev is not None and rng.random() < 0.5:
            cands.append(t_ev + log_uniform(rng, 5.0, 45.0))
    if rng.random() < 0.55:
        t_r = tl.add("rest", log_uniform(rng, 15.0, 90.0))
        if t_r is not None:
            cands.append(t_r + log_uniform(rng, 20.0, 140.0))
            if rng.random() < 0.55:
                t_w = tl.add("wake", log_uniform(rng, 80.0, 260.0))
                if t_w is not None:
                    cands.append(t_w + log_uniform(rng, 5.0, 35.0))
    elif rng.random() < 0.45:
        tl.add("say_goodbye", log_uniform(rng, 10.0, 45.0))
        tl.add("room_exit", log_uniform(rng, 3.0, 15.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=4)
    return [_build_scenario("late_night", start, tl.steps, asks)]


def fam_battery_drain(rng: random.Random) -> list[dict[str, Any]]:
    # 20 to 30 minute session where battery noticeably drains
    start = _make_start(rng, energy=_sample_energy(rng, low_prob=0.15, lo=0.25, hi=0.85))
    tl = Timeline(max_steps=MAX_STEPS, max_t=MAX_DURATION_S)
    cands: list[float] = []
    tl.add("room_enter", 0.0)
    if rng.random() < 0.5:
        tl.add(rng.choice(["lighting_day", "say_greeting"]), log_uniform(rng, 2.0, 15.0))

    target_end = rng.uniform(1200.0, 1740.0)
    active_pool = [
        "prop_play", "music_play", "hide_seek", "mischief_knock",
        "head_pat", "click", "hover", "pip_command", "command_ok",
        "command_err", "say_laugh", "say_praise", "say_how_are_you",
        "prop_lamp", "mischief_zap",
    ]
    n_events = rng.randint(12, 22)
    avg_step = target_end / max(n_events, 1)
    for i in range(n_events):
        if len(tl.steps) >= MAX_STEPS - 2 or tl.t >= target_end:
            break
        gap = log_uniform(rng, max(5.0, avg_step * 0.25), min(220.0, avg_step * 1.9))
        if tl.t + gap > target_end + 30.0:
            gap = max(5.0, target_end - tl.t)
        ev = rng.choice(active_pool)
        t_ev = tl.add(ev, gap)
        if t_ev is None:
            break
        if ev == "hide_seek" and rng.random() < 0.7 and len(tl.steps) < MAX_STEPS - 2:
            tl.add("found_hiding", log_uniform(rng, 8.0, 25.0))
        elif ev == "mischief_knock" and rng.random() < 0.7 and len(tl.steps) < MAX_STEPS - 2:
            tl.add("mischief_righted", log_uniform(rng, 6.0, 25.0))
        if i in (2, n_events // 2, n_events - 1):
            cands.append(t_ev + log_uniform(rng, 5.0, 30.0))

    # Ensure total span reaches 20..30 minutes (1200..1800 s)
    if tl.t < 1200.0 and len(tl.steps) < MAX_STEPS:
        if rng.random() < 0.5 and (1210.0 - tl.last_attention_t) >= IGNORED_MIN_GAP_S:
            t_last = tl.add("ignored", max(115.0, 1220.0 - tl.t))
        else:
            t_last = tl.add(rng.choice(["prop_lamp", "head_pat", "say_how_are_you", "prop_play"]), max(15.0, 1230.0 - tl.t))
        if t_last is not None:
            cands.append(min(MAX_DURATION_S, t_last + log_uniform(rng, 5.0, 45.0)))

    # Guarantee an ask in the 20-30 min window
    late_ask = round(min(MAX_DURATION_S, max(1210.0, tl.t + log_uniform(rng, 5.0, 50.0))), 1)
    if late_ask > tl.steps[0]["t"]:
        cands.append(late_ask)
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("battery_drain", start, tl.steps, asks)]


def fam_nap_and_wake(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng, energy=_sample_energy(rng, low_prob=0.7, lo=0.05, hi=0.55))
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.6:
        tl.add("room_enter", 0.0)
    if rng.random() < 0.55:
        tl.add(rng.choice(["prop_lamp", "lighting_night", "head_pat", "hover"]), 0.0 if not tl.steps else log_uniform(rng, 3.0, 25.0))
    t_rest = tl.add("rest", 0.0 if not tl.steps else log_uniform(rng, 5.0, 45.0))
    nap_len = log_uniform(rng, 30.0, 480.0)
    if t_rest is not None:
        # Ask during the nap (PIP is asleep!)
        cands.append(t_rest + log_uniform(rng, 10.0, max(12.0, nap_len * 0.75)))
    # Wake either via explicit `wake` or a visitor event waking PIP
    if rng.random() < 0.90:
        waker = "wake" if rng.random() < 0.78 else rng.choice(["head_pat", "click", "say_greeting", "poke_spam", "lighting_day", "say_how_are_you"])
        t_wake = tl.add(waker, nap_len)
        if t_wake is not None:
            # Shortly after waking (drowsy)
            cands.append(t_wake + log_uniform(rng, 3.0, 18.0))
            # Later after waking (fresh if charged)
            if rng.random() < 0.65:
                t_post = tl.add(rng.choice(["say_how_are_you", "head_pat", "lighting_day", "prop_play", "say_greeting"]), log_uniform(rng, 25.0, 120.0))
                if t_post is not None:
                    cands.append(t_post + log_uniform(rng, 5.0, 45.0))
            else:
                cands.append(t_wake + log_uniform(rng, 60.0, 180.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("nap_and_wake", start, tl.steps, asks)]


def fam_mean_visitor(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.7:
        tl.add("room_enter", 0.0)
    mean_pool = ["poke_spam", "say_insult", "feedback_neg", "suggestion_dismiss", "command_err"]
    for i in range(rng.randint(2, 7)):
        t_ev = tl.add(rng.choice(mean_pool), 0.0 if not tl.steps else log_uniform(rng, 3.0, 35.0))
        if t_ev is not None and i in (0, 2):
            cands.append(t_ev + log_uniform(rng, 4.0, 25.0))
    if rng.random() < 0.35:
        t_ig = tl.add("ignored", log_uniform(rng, 115.0, 220.0))
        if t_ig is not None:
            cands.append(t_ig + log_uniform(rng, 5.0, 30.0))
    elif rng.random() < 0.45:
        tl.add("room_exit", log_uniform(rng, 5.0, 30.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=4)
    return [_build_scenario("mean_visitor", start, tl.steps, asks)]


def fam_hot_and_cold(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    tl.add("room_enter", 0.0)
    warm = ["head_pat", "say_praise", "say_love", "music_play", "feedback_pos", "say_thanks", "say_laugh", "prop_play"]
    cold = ["poke_spam", "say_insult", "feedback_neg", "suggestion_dismiss", "command_err"]
    n_swings = rng.randint(3, 6)
    is_warm = rng.random() < 0.5
    for s in range(n_swings):
        if len(tl.steps) >= MAX_STEPS - 3:
            break
        pool = warm if is_warm else cold
        for _ in range(rng.randint(1, 3)):
            if len(tl.steps) >= MAX_STEPS - 2:
                break
            t_ev = tl.add(rng.choice(pool), log_uniform(rng, 3.0, 30.0))
            if t_ev is not None and s in (1, n_swings - 1):
                cands.append(t_ev + log_uniform(rng, 4.0, 20.0))
        if not is_warm and rng.random() < 0.25 and len(tl.steps) < MAX_STEPS - 2:
            tl.add("ignored", log_uniform(rng, 115.0, 180.0))
        is_warm = not is_warm
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("hot_and_cold", start, tl.steps, asks)]


def fam_goodbye(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.7:
        tl.add("room_enter", 0.0)
    middle_pool = ["head_pat", "say_how_are_you", "prop_play", "music_play", "command_ok", "say_laugh", "say_praise", "hover"]
    for _ in range(rng.randint(1, 5)):
        tl.add(rng.choice(middle_pool), 0.0 if not tl.steps else log_uniform(rng, 4.0, 40.0))
    if rng.random() < 0.45:
        tl.add("say_thanks", log_uniform(rng, 4.0, 20.0))
    t_gb = tl.add("say_goodbye", log_uniform(rng, 3.0, 20.0))
    if t_gb is not None:
        cands.append(t_gb + log_uniform(rng, 2.0, 12.0))
    if rng.random() < 0.4:
        tl.add("head_pat", log_uniform(rng, 2.0, 8.0))
    t_ex = tl.add("room_exit", log_uniform(rng, 3.0, 15.0))
    if t_ex is not None:
        cands.append(t_ex + log_uniform(rng, 5.0, 90.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=3)
    return [_build_scenario("goodbye", start, tl.steps, asks)]


def fam_friend_vs_stranger(rng: random.Random) -> list[dict[str, Any]]:
    """Paired scenarios: identical start (except familiarity), steps, and ask."""
    energy = _sample_energy(rng)
    hour = _sample_hour(rng)
    fam_stranger = _sample_familiarity(rng, 0.0, 0.12)
    fam_friend = _sample_familiarity(rng, 0.88, 1.0)

    tl = Timeline()
    cands: list[float] = []
    theme = rng.choice(["insult", "praise_love", "sorry", "ignored", "mischief", "poke_pat", "hide_seek", "zap"])
    tl.add("room_enter", 0.0)
    if theme == "insult":
        t1 = tl.add("say_insult", log_uniform(rng, 4.0, 25.0))
        if t1 is not None:
            cands.append(t1 + log_uniform(rng, 4.0, 20.0))
        if rng.random() < 0.5:
            t2 = tl.add("feedback_neg", log_uniform(rng, 8.0, 30.0))
            if t2 is not None:
                cands.append(t2 + log_uniform(rng, 5.0, 30.0))
    elif theme == "praise_love":
        t1 = tl.add(rng.choice(["say_praise", "say_love"]), log_uniform(rng, 3.0, 20.0))
        if t1 is not None:
            cands.append(t1 + log_uniform(rng, 3.0, 18.0))
        if rng.random() < 0.6:
            t2 = tl.add("head_pat", log_uniform(rng, 5.0, 25.0))
            if t2 is not None:
                cands.append(t2 + log_uniform(rng, 5.0, 35.0))
    elif theme == "sorry":
        tl.add(rng.choice(["say_insult", "poke_spam"]), log_uniform(rng, 4.0, 20.0))
        t2 = tl.add("say_sorry", log_uniform(rng, 10.0, 45.0))
        if t2 is not None:
            cands.append(t2 + log_uniform(rng, 5.0, 30.0))
            cands.append(t2 + log_uniform(rng, 40.0, 120.0))
    elif theme == "ignored":
        tl.add(rng.choice(["prop_play", "music_play", "head_pat"]), log_uniform(rng, 3.0, 20.0))
        t_ig = tl.add("ignored", log_uniform(rng, 120.0, 240.0))
        if t_ig is not None:
            cands.append(t_ig + log_uniform(rng, 5.0, 30.0))
        if rng.random() < 0.6:
            t_ret = tl.add(rng.choice(["say_greeting", "head_pat"]), log_uniform(rng, 10.0, 60.0))
            if t_ret is not None:
                cands.append(t_ret + log_uniform(rng, 4.0, 20.0))
    elif theme == "mischief":
        tl.add("mischief_knock", log_uniform(rng, 5.0, 25.0))
        t2 = tl.add("mischief_righted", log_uniform(rng, 6.0, 30.0))
        if t2 is not None:
            cands.append(t2 + log_uniform(rng, 3.0, 18.0))
        tl.add(rng.choice(["say_laugh", "feedback_neg", "head_pat"]), log_uniform(rng, 4.0, 20.0))
    elif theme == "poke_pat":
        t1 = tl.add("poke_spam", log_uniform(rng, 3.0, 20.0))
        if t1 is not None:
            cands.append(t1 + log_uniform(rng, 4.0, 15.0))
        t2 = tl.add("head_pat", log_uniform(rng, 10.0, 45.0))
        if t2 is not None:
            cands.append(t2 + log_uniform(rng, 5.0, 30.0))
    elif theme == "hide_seek":
        tl.add("hide_seek", log_uniform(rng, 3.0, 15.0))
        t2 = tl.add("found_hiding", log_uniform(rng, 8.0, 30.0))
        if t2 is not None:
            cands.append(t2 + log_uniform(rng, 3.0, 15.0))
    else:
        tl.add("mischief_zap", log_uniform(rng, 4.0, 20.0))
        t2 = tl.add(rng.choice(["head_pat", "say_how_are_you"]), log_uniform(rng, 4.0, 20.0))
        if t2 is not None:
            cands.append(t2 + log_uniform(rng, 4.0, 25.0))

    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=3)
    steps_a = [dict(s) for s in tl.steps]
    steps_b = [dict(s) for s in tl.steps]
    return [
        _build_scenario(
            "friend_vs_stranger",
            {"energy": energy, "familiarity": fam_stranger, "hour": hour},
            steps_a,
            list(asks),
        ),
        _build_scenario(
            "friend_vs_stranger",
            {"energy": energy, "familiarity": fam_friend, "hour": hour},
            steps_b,
            list(asks),
        ),
    ]


def fam_delay_sweep(rng: random.Random) -> list[dict[str, Any]]:
    """5 scenarios with identical start & steps, varying only ask delay (5s, 30s, 90s, 4m, 10m)."""
    start = _make_start(rng)
    tl = Timeline(max_t=MAX_DURATION_S - max(DELAY_SWEEP_OFFSETS) - 5.0)
    theme = rng.choice([
        "head_pat", "poke_spam", "say_insult", "say_praise", "say_love",
        "music_play", "found_hiding", "mischief_knock", "lesson_pass",
        "mischief_zap", "gesture_ok", "ignored", "wake_from_nap",
    ])
    if theme == "ignored":
        tl.add("room_enter", 0.0)
        tl.add("ignored", log_uniform(rng, 115.0, 180.0))
    elif theme == "wake_from_nap":
        tl.add("rest", 0.0)
        tl.add("wake", log_uniform(rng, 60.0, 240.0))
    elif theme == "found_hiding":
        tl.add("hide_seek", 0.0)
        tl.add("found_hiding", log_uniform(rng, 8.0, 30.0))
    elif theme == "gesture_ok":
        tl.add("camera_start", 0.0)
        tl.add("gesture_ok", log_uniform(rng, 4.0, 15.0))
    elif theme == "lesson_pass":
        tl.add("workspace_open", 0.0)
        tl.add("command_ok", log_uniform(rng, 3.0, 12.0))
        tl.add("lesson_pass", log_uniform(rng, 3.0, 15.0))
    else:
        if rng.random() < 0.6:
            tl.add("room_enter", 0.0)
            tl.add(theme, log_uniform(rng, 2.0, 20.0))
        else:
            tl.add(theme, 0.0)

    last_t = tl.t
    group: list[dict[str, Any]] = []
    for delay in DELAY_SWEEP_OFFSETS:
        ask_t = round(last_t + delay, 1)
        group.append(
            _build_scenario(
                "delay_sweep",
                dict(start),
                [dict(s) for s in tl.steps],
                [ask_t],
            )
        )
    return group


def fam_quiet_baseline(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    calm_pool = ["room_enter", "hover", "click", "lighting_day", "lighting_night", "prop_lamp", "say_greeting", "say_how_are_you"]
    n_steps = rng.randint(1, 3)
    for _ in range(n_steps):
        tl.add(rng.choice(calm_pool), 0.0 if not tl.steps else log_uniform(rng, 3.0, 45.0))
    asks = _pick_asks(rng, tl.steps, min_asks=1, max_asks=2)
    return [_build_scenario("quiet_baseline", start, tl.steps, asks)]


def fam_workspace_session(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.5:
        tl.add("room_enter", 0.0)
    tl.add("workspace_open", 0.0 if not tl.steps else log_uniform(rng, 2.0, 12.0))
    ws_pool = [
        "pip_command", "command_ok", "command_err", "suggestion_accept",
        "suggestion_dismiss", "feedback_pos", "feedback_neg", "lesson_pass", "say_thanks",
    ]
    n_steps = rng.randint(3, 14)
    for i in range(n_steps):
        if len(tl.steps) >= MAX_STEPS - 2:
            break
        t_ev = tl.add(rng.choice(ws_pool), log_uniform(rng, 2.0, 30.0))
        if t_ev is not None and i in (1, n_steps - 1):
            cands.append(t_ev + log_uniform(rng, 3.0, 20.0))
    tl.add("workspace_close", log_uniform(rng, 4.0, 30.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=4)
    return [_build_scenario("workspace_session", start, tl.steps, asks)]


def fam_suggestion_tug(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.6:
        tl.add("workspace_open", 0.0)
    tl.add("pip_command", 0.0 if not tl.steps else log_uniform(rng, 3.0, 15.0))
    mode = rng.choice(["mostly_accept", "mostly_dismiss", "mixed"])
    for i in range(rng.randint(3, 8)):
        if len(tl.steps) >= MAX_STEPS - 2:
            break
        if mode == "mostly_accept":
            ev = rng.choice(["suggestion_accept", "suggestion_accept", "feedback_pos", "say_thanks", "command_ok"])
        elif mode == "mostly_dismiss":
            ev = rng.choice(["suggestion_dismiss", "suggestion_dismiss", "feedback_neg", "command_err"])
        else:
            ev = rng.choice(["suggestion_accept", "suggestion_dismiss", "feedback_pos", "feedback_neg", "pip_command", "say_thanks"])
        t_ev = tl.add(ev, log_uniform(rng, 3.0, 25.0))
        if t_ev is not None and i in (1, 4):
            cands.append(t_ev + log_uniform(rng, 3.0, 18.0))
    if rng.random() < 0.5:
        tl.add("workspace_close", log_uniform(rng, 5.0, 25.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=3)
    return [_build_scenario("suggestion_tug", start, tl.steps, asks)]


def fam_warm_lamp_winddown(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng, energy=_sample_energy(rng, low_prob=0.5, lo=0.08, hi=0.75))
    tl = Timeline()
    cands: list[float] = []
    if rng.random() < 0.6:
        tl.add("lighting_night", 0.0)
    t_l = tl.add("prop_lamp", 0.0 if not tl.steps else log_uniform(rng, 3.0, 25.0))
    if t_l is not None:
        cands.append(t_l + log_uniform(rng, 10.0, 70.0))
    for _ in range(rng.randint(1, 4)):
        ev = rng.choice(["head_pat", "hover", "music_play", "say_how_are_you", "say_love", "prop_lamp"])
        t_ev = tl.add(ev, log_uniform(rng, 6.0, 50.0))
        if t_ev is not None and rng.random() < 0.45:
            cands.append(t_ev + log_uniform(rng, 5.0, 35.0))
    if rng.random() < 0.60:
        t_r = tl.add("rest", log_uniform(rng, 15.0, 90.0))
        if t_r is not None:
            cands.append(t_r + log_uniform(rng, 25.0, 150.0))
        if rng.random() < 0.75:
            t_w = tl.add("wake", log_uniform(rng, 90.0, 300.0))
            if t_w is not None:
                cands.append(t_w + log_uniform(rng, 5.0, 30.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=1, max_asks=4)
    return [_build_scenario("warm_lamp_winddown", start, tl.steps, asks)]


def fam_day_to_night_visit(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng, hour=round(rng.uniform(16.0, 21.5), 2))
    tl = Timeline()
    cands: list[float] = []
    tl.add("room_enter", 0.0)
    tl.add("lighting_day", log_uniform(rng, 2.0, 15.0))
    tl.add(rng.choice(["say_greeting", "head_pat", "say_how_are_you"]), log_uniform(rng, 2.0, 15.0))
    # Daytime activities
    day_acts = rng.sample(["play", "work", "camera", "hide"], k=rng.randint(2, 3))
    for act in day_acts:
        if len(tl.steps) >= MAX_STEPS - 6:
            break
        if act == "play":
            tl.add(rng.choice(["prop_play", "music_play"]), log_uniform(rng, 8.0, 60.0))
            tl.add(rng.choice(["say_laugh", "head_pat"]), log_uniform(rng, 5.0, 25.0))
        elif act == "work":
            tl.add("workspace_open", log_uniform(rng, 8.0, 50.0))
            tl.add("command_ok", log_uniform(rng, 5.0, 25.0))
            tl.add(rng.choice(["lesson_pass", "suggestion_accept"]), log_uniform(rng, 5.0, 25.0))
            tl.add("workspace_close", log_uniform(rng, 6.0, 30.0))
        elif act == "camera":
            tl.add("camera_start", log_uniform(rng, 8.0, 50.0))
            tl.add("gesture_ok", log_uniform(rng, 4.0, 20.0))
            tl.add("camera_stop", log_uniform(rng, 6.0, 30.0))
        else:
            tl.add("hide_seek", log_uniform(rng, 8.0, 50.0))
            tl.add("found_hiding", log_uniform(rng, 8.0, 30.0))
        cands.append(tl.t + log_uniform(rng, 5.0, 30.0))
    # Transition to night
    t_n = tl.add("lighting_night", log_uniform(rng, 20.0, 120.0))
    if t_n is not None:
        cands.append(t_n + log_uniform(rng, 10.0, 45.0))
    if rng.random() < 0.7:
        tl.add("prop_lamp", log_uniform(rng, 8.0, 45.0))
    if rng.random() < 0.55:
        t_r = tl.add("rest", log_uniform(rng, 15.0, 90.0))
        if t_r is not None and rng.random() < 0.55:
            t_w = tl.add("wake", log_uniform(rng, 80.0, 240.0))
            if t_w is not None:
                cands.append(t_w + log_uniform(rng, 5.0, 35.0))
    else:
        tl.add("say_goodbye", log_uniform(rng, 10.0, 45.0))
        tl.add("room_exit", log_uniform(rng, 3.0, 15.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("day_to_night_visit", start, tl.steps, asks)]


def fam_reunion_after_away(rng: random.Random) -> list[dict[str, Any]]:
    start = _make_start(rng)
    tl = Timeline()
    cands: list[float] = []
    tl.add("room_enter", 0.0)
    if rng.random() < 0.5:
        tl.add("lighting_day", log_uniform(rng, 2.0, 10.0))
    tl.add(rng.choice(["say_greeting", "head_pat", "prop_play"]), log_uniform(rng, 2.0, 15.0))
    if rng.random() < 0.6:
        tl.add("say_goodbye", log_uniform(rng, 5.0, 30.0))
    tl.add("room_exit", log_uniform(rng, 3.0, 15.0))
    t_ig = tl.add("ignored", log_uniform(rng, 120.0, 360.0))
    if t_ig is not None:
        cands.append(t_ig + log_uniform(rng, 5.0, 40.0))
    t_back = tl.add("room_enter", log_uniform(rng, 15.0, 120.0))
    if t_back is not None:
        cands.append(t_back + log_uniform(rng, 3.0, 15.0))
    t_hi = tl.add(rng.choice(["say_greeting", "head_pat", "say_how_are_you", "say_love"]), log_uniform(rng, 2.0, 15.0))
    if t_hi is not None:
        cands.append(t_hi + log_uniform(rng, 4.0, 30.0))
    asks = _pick_asks(rng, tl.steps, cands, min_asks=2, max_asks=4)
    return [_build_scenario("reunion_after_away", start, tl.steps, asks)]


def fam_random_valid(rng: random.Random) -> list[dict[str, Any]]:
    """Random but strictly valid sequence (1 to 25 steps, log-uniform gaps)."""
    start = _make_start(rng)
    tl = Timeline()
    n_steps = rng.randint(1, MAX_STEPS)
    for i in range(n_steps):
        if tl.asleep:
            ev = "wake" if rng.random() < 0.5 else rng.choice(_SORTED_VISITOR)
            gap = log_uniform(rng, 15.0, 300.0)
        else:
            r = rng.random()
            if r < 0.04 and (MAX_DURATION_S - tl.t) > 200.0:
                ev = "ignored"
                gap = log_uniform(rng, 115.0, 260.0)
            elif r < 0.09:
                ev = "rest"
                gap = 0.0 if i == 0 else log_uniform(rng, 4.0, 60.0)
            else:
                ev = rng.choice(_NON_SLEEP_NON_IGNORED)
                gap = 0.0 if i == 0 else log_uniform(rng, 1.5, 90.0)
        if tl.add(ev, gap) is None:
            break
    if not tl.steps:
        tl.add(rng.choice(_NON_SLEEP_NON_IGNORED), 0.0)
    asks = _pick_asks(rng, tl.steps, min_asks=1, max_asks=4)
    return [_build_scenario("random_valid", start, tl.steps, asks)]


# Registry: (name, builder_fn, unit_size, weight)
# Total weights calibrated so random_valid is ~6.5% (<= 10%), every event >= 250 scenarios at n=4000.
FAMILIES: tuple[tuple[str, Callable[[random.Random], list[dict[str, Any]]], int, float], ...] = (
    ("newcomer_explore", fam_newcomer_explore, 1, 4.5),
    ("affection", fam_affection, 1, 4.0),
    ("grudge", fam_grudge, 1, 4.5),
    ("insult_sorry", fam_insult_sorry, 1, 4.0),
    ("repeat_offence_after_sorry", fam_repeat_offence_after_sorry, 1, 3.0),
    ("praise_wearoff", fam_praise_wearoff, 1, 3.0),
    ("learner", fam_learner, 1, 4.5),
    ("silence_return", fam_silence_return, 1, 4.0),
    ("mischief_response", fam_mischief_response, 1, 4.5),
    ("zap_and_comfort", fam_zap_and_comfort, 1, 4.5),
    ("hide_seek_game", fam_hide_seek_game, 1, 4.5),
    ("music_and_toys", fam_music_and_toys, 1, 4.0),
    ("camera_gestures", fam_camera_gestures, 1, 4.5),
    ("late_night", fam_late_night, 1, 4.0),
    ("battery_drain", fam_battery_drain, 1, 3.5),
    ("nap_and_wake", fam_nap_and_wake, 1, 6.0),
    ("mean_visitor", fam_mean_visitor, 1, 3.0),
    ("hot_and_cold", fam_hot_and_cold, 1, 3.5),
    ("goodbye", fam_goodbye, 1, 3.5),
    ("friend_vs_stranger", fam_friend_vs_stranger, 2, 4.5),
    ("delay_sweep", fam_delay_sweep, 5, 4.5),
    ("quiet_baseline", fam_quiet_baseline, 1, 3.0),
    ("workspace_session", fam_workspace_session, 1, 3.5),
    ("suggestion_tug", fam_suggestion_tug, 1, 3.5),
    ("warm_lamp_winddown", fam_warm_lamp_winddown, 1, 3.0),
    ("day_to_night_visit", fam_day_to_night_visit, 1, 3.5),
    ("reunion_after_away", fam_reunion_after_away, 1, 3.5),
    ("random_valid", fam_random_valid, 1, 6.5),
)


def _canonical_signature(scenario: dict[str, Any]) -> str:
    payload = {
        "start": scenario["start"],
        "steps": scenario["steps"],
        "ask": scenario["ask"],
    }
    return json.dumps(payload, sort_keys=True, separators=(",", ":"))


def _allocate_family_counts(n: int) -> dict[str, int]:
    """Deterministically allocate target scenario counts across families summing to `n`."""
    total_w = sum(w for _, _, _, w in FAMILIES)
    counts: dict[str, int] = {}
    max_random = int(n * 0.10)

    for name, _, unit, weight in FAMILIES:
        raw = n * (weight / total_w)
        if name == "random_valid":
            c = min(max_random, int(round(raw)))
        elif unit > 1:
            c = max(unit if n >= 60 else 0, int(raw // unit) * unit)
        else:
            c = max(1 if n >= len(FAMILIES) else 0, int(round(raw)))
        counts[name] = c

    # Reconcile total to exact n using unit-1 non-random families.
    unit1_names = [name for name, _, unit, _ in FAMILIES if unit == 1 and name != "random_valid"]
    diff = n - sum(counts.values())
    idx = 0
    while diff > 0:
        counts[unit1_names[idx % len(unit1_names)]] += 1
        diff -= 1
        idx += 1
    while diff < 0:
        name = unit1_names[idx % len(unit1_names)]
        if counts[name] > 1:
            counts[name] -= 1
            diff += 1
        elif counts["random_valid"] > 0:
            counts["random_valid"] -= 1
            diff += 1
        idx += 1
        if idx > 10 * len(FAMILIES):
            for fname, _, unit, _ in FAMILIES:
                if diff == 0:
                    break
                if counts[fname] > 0:
                    take = min(counts[fname], -diff)
                    if unit > 1:
                        take = (take // unit) * unit
                    counts[fname] -= take
                    diff += take
            break
    return counts


def generate_scenarios(n: int = 4000, seed: int = 7) -> list[dict[str, Any]]:
    """Generate `n` unique, validated scenarios deterministically for `seed`."""
    if n <= 0:
        raise ValueError(f"n must be > 0, got {n}")

    rng = random.Random(seed)
    counts = _allocate_family_counts(n)
    builders = {name: (fn, unit) for name, fn, unit, _ in FAMILIES}

    seen_sigs: set[str] = set()
    scenarios: list[dict[str, Any]] = []

    for name, _, _, _ in FAMILIES:
        target = counts[name]
        fn, unit = builders[name]
        produced = 0
        attempts = 0
        while produced < target:
            attempts += 1
            if attempts > max(500, target * 30):
                raise RuntimeError(f"Could not generate {target} unique scenarios for family {name!r}")
            batch = fn(rng)
            if len(batch) != unit:
                continue
            if produced + len(batch) > target:
                continue

            # Validate every scenario in the unit and check uniqueness.
            sigs = [_canonical_signature(sc) for sc in batch]
            if len(set(sigs)) != len(sigs):
                continue
            if any(sig in seen_sigs for sig in sigs):
                continue

            valid_unit = True
            for sc in batch:
                if not (1 <= len(sc["steps"]) <= MAX_STEPS):
                    valid_unit = False
                    break
                try:
                    validate(sc)
                except ValueError:
                    valid_unit = False
                    break
            if not valid_unit:
                continue

            for sc, sig in zip(batch, sigs):
                seen_sigs.add(sig)
                scenarios.append(sc)
            produced += len(batch)

    # Shuffle deterministically so any prefix (e.g. --limit 20) mixes families and
    # paired scenarios are not adjacent in annotation batches.
    rng.shuffle(scenarios)
    for idx, sc in enumerate(scenarios, start=1):
        sc["id"] = f"s{idx:06d}"
        validate(sc)

    return scenarios


def print_summary(scenarios: list[dict[str, Any]]) -> None:
    """Print family counts, per-event scenario counts, and key distributions."""
    n = len(scenarios)
    fam_counts = Counter(sc["family"] for sc in scenarios)
    event_scenario_counts: Counter[str] = Counter({e: 0 for e in K})
    event_total_counts: Counter[str] = Counter({e: 0 for e in K})

    low_energy = 0
    night = 0
    min_steps = min(len(sc["steps"]) for sc in scenarios)
    max_steps = max(len(sc["steps"]) for sc in scenarios)
    asleep_asks = 0
    total_asks = 0

    for sc in scenarios:
        if sc["start"]["energy"] < 0.35:
            low_energy += 1
        h = sc["start"]["hour"]
        if h >= 23.0 or h < 5.0:
            night += 1
        present = {st["e"] for st in sc["steps"]}
        for e in present:
            event_scenario_counts[e] += 1
        for st in sc["steps"]:
            event_total_counts[st["e"]] += 1
        for ask_t in sc["ask"]:
            total_asks += 1
            if asleep_at(sc, ask_t):
                asleep_asks += 1
            _ = energy_at(sc, ask_t)

    print(f"Generated {n} scenarios across {len(fam_counts)} families")
    print(
        f"Steps: min={min_steps}, max={max_steps} | "
        f"Low energy (<0.35): {low_energy} ({100.0 * low_energy / n:.1f}%) | "
        f"Night (23-5): {night} ({100.0 * night / n:.1f}%) | "
        f"Asleep asks: {asleep_asks}/{total_asks}"
    )

    print("\nFamily counts:")
    for name in sorted(fam_counts):
        c = fam_counts[name]
        print(f"  {name:<28s} {c:5d} ({100.0 * c / n:4.1f}%)")

    print("\nEvent counts (scenarios containing event / total occurrences):")
    for e in K:
        print(f"  {e:<22s} {event_scenario_counts[e]:5d} scenarios  ({event_total_counts[e]:5d} total)")

    min_ev = min(K, key=lambda e: event_scenario_counts[e])
    max_ev = max(K, key=lambda e: event_scenario_counts[e])
    print(
        f"\nEvent scenario coverage: min={event_scenario_counts[min_ev]} ({min_ev}), "
        f"max={event_scenario_counts[max_ev]} ({max_ev})"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate scenarios for PIP's emotion model.")
    parser.add_argument("--n", type=int, default=4000, help="Number of scenarios to generate (default: 4000)")
    parser.add_argument("--seed", type=int, default=7, help="Random seed (default: 7)")
    parser.add_argument("--out", type=Path, default=Path("data/scenarios.jsonl"), help="Output JSONL path")
    args = parser.parse_args(argv)

    scenarios = generate_scenarios(n=args.n, seed=args.seed)
    write_jsonl(args.out, scenarios)
    print_summary(scenarios)
    print(f"\nWrote {len(scenarios)} scenarios to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
