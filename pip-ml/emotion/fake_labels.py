#!/usr/bin/env python3
"""Deterministic synthetic label generator for proving the PIP emotion training chain.

NOT real human/LLM annotations. Produces RUBRIC.md-inspired synthetic labels so
`train.py` can be tested end-to-end before real labels are ready.
"""

from __future__ import annotations

import argparse
import hashlib
import math
from pathlib import Path
import random
from typing import Any

try:
    from .common import (
        E,
        PLAY_EVENTS,
        asleep_at,
        energy_at,
        read_jsonl,
        validate,
        validate_label,
        write_jsonl,
    )
    from .features import hour_at
except ImportError:  # pragma: no cover - direct script execution
    from common import (
        E,
        PLAY_EVENTS,
        asleep_at,
        energy_at,
        read_jsonl,
        validate,
        validate_label,
        write_jsonl,
    )
    from features import hour_at

# Emotion indices matching common.E = (happy, sad, sulky, excited, shy, sleepy)
IDX_HAPPY = 0
IDX_SAD = 1
IDX_SULKY = 2
IDX_EXCITED = 3
IDX_SHY = 4
IDX_SLEEPY = 5

# Valence and arousal prototypes per emotion (from RUBRIC.md #10).
_VALENCE_PROTO = (0.75, -0.70, -0.55, 0.90, 0.30, -0.05)
_AROUSAL_PROTO = (0.55, 0.25, 0.65, 0.92, 0.45, 0.10)


def _softmax(logits: list[float]) -> list[float]:
    m = max(logits)
    exps = [math.exp(x - m) for x in logits]
    total = sum(exps)
    return [e / total for e in exps]


def _clamp(x: float, lo: float, hi: float) -> float:
    return lo if x < lo else (hi if x > hi else x)


def _is_late_night(hour: float) -> bool:
    h = hour % 24.0
    return h >= 23.0 or h < 5.0


def _rng_for(seed: int, scenario_id: str, ask_idx: int) -> random.Random:
    digest = hashlib.sha256(f"{seed}:{scenario_id}:{ask_idx}".encode("utf-8")).digest()
    return random.Random(int.from_bytes(digest[:8], "little"))


def label_scenario(
    scenario: dict[str, Any],
    *,
    annotator_seed: int = 0,
    noise_scale: float = 0.22,
) -> dict[str, Any]:
    """Deterministically generate synthetic RUBRIC.md-inspired labels for one scenario."""
    start = scenario["start"]
    fam = float(start["familiarity"])
    start_hour = float(start["hour"])
    steps = scenario["steps"]
    asks = scenario["ask"]

    # Decaying affective drives
    happy = 0.25
    sad = 0.0
    sulky = 0.0
    excited = 0.0
    shy = 0.0
    lamp_warmth = 0.0
    wake_drowsy = 0.0

    # History trackers for RUBRIC.md rules 2-8
    poke_count = 0
    sorry_given_after_offence = False
    praise_streak = 0
    cmd_ok_streak = 0
    recently_played = 0.0
    last_t = 0.0
    was_ignored = False

    def decay_to(target_t: float) -> None:
        nonlocal happy, sad, sulky, excited, shy, lamp_warmth, wake_drowsy, recently_played, last_t
        dt = max(0.0, target_t - last_t)
        if dt <= 0.0:
            return
        # Feelings fade with distinct time constants (RUBRIC #1, #7, #8)
        happy *= math.exp(-dt / 120.0)
        sad *= math.exp(-dt / 140.0)
        sulk_tau = 160.0 + 45.0 * min(3, poke_count)
        sulky *= math.exp(-dt / sulk_tau)
        excited *= math.exp(-dt / 95.0)
        shy *= math.exp(-dt / 55.0)
        lamp_warmth *= math.exp(-dt / 180.0)
        wake_drowsy *= math.exp(-dt / 35.0)
        recently_played *= math.exp(-dt / 150.0)
        last_t = target_t

    def apply_event(ev: str, ev_t: float) -> None:
        nonlocal happy, sad, sulky, excited, shy, lamp_warmth, wake_drowsy
        nonlocal poke_count, sorry_given_after_offence, praise_streak, cmd_ok_streak
        nonlocal recently_played, was_ignored

        decay_to(ev_t)

        # Reset praise streak if a non-praise event happens
        if ev not in ("say_praise", "say_love"):
            praise_streak = max(0, praise_streak - 1)
        if ev not in ("command_ok", "pip_command"):
            cmd_ok_streak = 0

        # Returning attention after being ignored (RUBRIC #6)
        if was_ignored and ev not in ("ignored", "rest", "room_exit"):
            was_ignored = False
            happy += 0.9
            excited += 0.65
            if sad > 1.2:
                sulky += 0.45
            sad *= 0.45

        if ev == "head_pat":
            if sulky > 0.9:
                # RUBRIC #2: pat after poke softens sulk slightly and adds a little shy
                sulky *= 0.72
                shy += 0.55
                happy += 0.35
            else:
                happy += 1.35
                sad *= 0.6
        elif ev == "click":
            happy += 0.35
            if sulky > 0.8:
                sulky += 0.15
        elif ev == "hover":
            happy += 0.05
        elif ev == "poke_spam":
            poke_count += 1
            mult = 1.35 if sorry_given_after_offence else 1.0
            sulky += (2.1 + 0.35 * min(3, poke_count)) * mult
            happy *= 0.3
            excited *= 0.3
            sorry_given_after_offence = False
        elif ev == "command_ok":
            cmd_ok_streak += 1
            happy += 0.35
            if cmd_ok_streak >= 3:
                excited += 1.65
        elif ev == "command_err":
            sad += 0.65
            sulky += 0.45
            excited *= 0.4
        elif ev == "lesson_pass":
            excited += 2.35
            happy += 0.55
            sad *= 0.4
        elif ev == "feedback_pos":
            happy += 1.15
            excited += 0.45
            sulky *= 0.75
        elif ev == "feedback_neg":
            # Mild version of insult (RUBRIC #5)
            sad += 0.45 + 0.55 * fam
            sulky += 0.85 - 0.45 * fam
            happy *= 0.5
        elif ev == "suggestion_accept":
            happy += 1.05
            excited += 0.45
        elif ev == "suggestion_dismiss":
            sulky += 0.75
            sad += 0.35
            happy *= 0.65
        elif ev == "room_enter":
            happy += 0.8 + 0.4 * fam
            excited += 0.35 + 0.35 * fam
        elif ev == "room_exit":
            sad += 0.85 + 0.45 * fam
            happy *= 0.5
            excited *= 0.3
        elif ev == "workspace_open":
            happy += 0.4
            excited += 0.35
        elif ev == "workspace_close":
            happy += 0.1
        elif ev == "camera_start":
            excited += 0.55
            happy += 0.4
        elif ev == "camera_stop":
            excited *= 0.5
        elif ev == "gesture_ok":
            excited += 2.15
            happy += 0.45
        elif ev == "lighting_night":
            lamp_warmth += 0.45
        elif ev == "lighting_day":
            lamp_warmth *= 0.25
        elif ev == "mischief_knock":
            excited += 0.65
            shy += 1.85
            recently_played += 0.7
        elif ev == "mischief_zap":
            sad += 1.45
            sulky += 1.05
            excited *= 0.25
        elif ev == "mischief_righted":
            shy += 1.85
            happy += 0.35
            sulky *= 0.65
        elif ev == "found_hiding":
            shy += 2.75
            happy += 0.35
            excited += 0.35
        elif ev == "prop_play":
            excited += 2.15
            happy += 0.45
            recently_played += 1.0
        elif ev == "prop_lamp":
            lamp_warmth += 1.15
            happy += 0.25
        elif ev == "music_play":
            excited += 2.35
            happy += 0.45
            recently_played += 0.8
        elif ev == "ignored":
            was_ignored = True
            sad += 1.25 + 0.65 * fam + 0.65 * min(1.0, recently_played)
            happy *= 0.35
            excited *= 0.2
        elif ev == "pip_command":
            happy += 0.45
            excited += 0.25
        elif ev == "hide_seek":
            excited += 2.05
            shy += 0.95
            recently_played += 1.0
        elif ev == "rest":
            excited *= 0.1
            sulky *= 0.4
            sad *= 0.5
        elif ev == "wake":
            en = energy_at(scenario, ev_t)
            wake_drowsy = 1.15 if en < 0.6 else 0.7
            if en >= 0.7:
                happy += 0.85
        elif ev == "say_greeting":
            happy += 0.85 + 0.3 * fam
        elif ev == "say_how_are_you":
            happy += 0.65
            if sulky > 0.8:
                sulky *= 0.85
        elif ev == "say_thanks":
            happy += 1.15
            shy += 0.35 * (1.0 - fam)
        elif ev == "say_praise":
            praise_streak += 1
            wearoff = math.exp(-0.55 * max(0, praise_streak - 1))
            happy += 0.85
            shy += (2.15 - 1.1 * fam) * wearoff
            excited += 0.45 * wearoff
            sulky *= 0.75
        elif ev == "say_love":
            praise_streak += 1
            wearoff = math.exp(-0.45 * max(0, praise_streak - 1))
            happy += 0.95
            shy += (2.55 - 1.15 * fam) * wearoff
            excited += 0.45 * wearoff
            sulky *= 0.65
        elif ev == "say_insult":
            mult = 1.4 if sorry_given_after_offence else 1.0
            # RUBRIC #5: sad from friend, sulky from stranger
            sad += (0.45 + 1.85 * fam) * mult
            sulky += (2.15 - 1.35 * fam) * mult
            happy *= 0.2
            excited *= 0.2
            sorry_given_after_offence = False
        elif ev == "say_goodbye":
            sad += 1.05 + 0.55 * fam
            happy += 0.2
        elif ev == "say_sorry":
            # RUBRIC #3: cuts sulk about in half, faster for friends
            if sulky > 0.4 or sad > 0.4:
                sorry_given_after_offence = True
            keep = 0.58 - 0.22 * fam
            sulky *= keep
            sad *= (0.72 - 0.2 * fam)
            shy += 0.35
            happy += 0.35 + 0.25 * fam
        elif ev == "say_laugh":
            happy += 1.2
            excited += 0.85

        if ev in PLAY_EVENTS:
            recently_played = min(2.0, recently_played + 0.5)

    def snapshot_label(ask_t: float, ask_idx: int) -> dict[str, Any]:
        decay_to(ask_t)
        en = energy_at(scenario, ask_t)
        asleep = asleep_at(scenario, ask_t)
        hr = hour_at(start_hour, ask_t)

        # Sleepy drive from RUBRIC #9
        sleepy = 0.0
        if asleep:
            sleepy += 3.6
        if en < 0.35:
            sleepy += (0.35 - en) * 5.0
        if en < 0.20:
            sleepy += (0.20 - en) * 9.0
        if _is_late_night(hr):
            sleepy += 0.65 + (0.6 if en < 0.5 else 0.0)
        sleepy += 0.75 * lamp_warmth + wake_drowsy

        # Baseline calm & mildly happy when rested (RUBRIC #1)
        base_happy = 0.75 + 0.25 * en - 0.5 * (1.0 if asleep else 0.0)

        logits = [
            base_happy + happy,
            sad,
            sulky,
            excited * (0.35 if asleep else 1.0),
            shy * (0.35 if asleep else 1.0),
            sleepy,
        ]

        # Deterministic annotator-specific slight perturbation
        if noise_scale > 0.0:
            rng = _rng_for(annotator_seed, str(scenario["id"]), ask_idx)
            # Annotator style offset (tiny consistent preference per annotator_seed)
            style_rng = random.Random(annotator_seed + 1009)
            style_bias = [style_rng.uniform(-0.08, 0.08) for _ in range(len(E))]
            logits = [
                x + style_bias[i] + rng.gauss(0.0, noise_scale)
                for i, x in enumerate(logits)
            ]

        probs = _softmax(logits)
        # Round to 4 decimals and adjust top entry so sum is exact 1.0
        rounded = [round(p, 4) for p in probs]
        diff = round(1.0 - sum(rounded), 4)
        top_i = max(range(len(E)), key=lambda i: rounded[i])
        rounded[top_i] = round(_clamp(rounded[top_i] + diff, 0.0, 1.0), 4)

        val = sum(p * pv for p, pv in zip(probs, _VALENCE_PROTO))
        aro = sum(p * pa for p, pa in zip(probs, _AROUSAL_PROTO))
        if asleep:
            aro = min(aro, 0.12)
        if noise_scale > 0.0:
            rng = _rng_for(annotator_seed + 7777, str(scenario["id"]), ask_idx)
            val += rng.gauss(0.0, 0.04)
            aro += rng.gauss(0.0, 0.04)

        return {
            "t": ask_t,
            "p": rounded,
            "v": round(_clamp(val, -1.0, 1.0), 4),
            "a": round(_clamp(aro, 0.0, 1.0), 4),
        }

    step_idx = 0
    at_entries: list[dict[str, Any]] = []
    for ask_idx, raw_ask_t in enumerate(asks):
        ask_t = float(raw_ask_t)
        while step_idx < len(steps) and float(steps[step_idx]["t"]) <= ask_t:
            apply_event(str(steps[step_idx]["e"]), float(steps[step_idx]["t"]))
            step_idx += 1
        at_entries.append(snapshot_label(ask_t, ask_idx))

    return {"id": scenario["id"], "at": at_entries}


def generate_fake_labels(
    scenarios: list[dict[str, Any]],
    out_paths: list[Path],
    *,
    seed: int = 42,
    noise_scale: float = 0.22,
) -> None:
    """Write deterministic fake annotator label files for all scenarios."""
    for sc in scenarios:
        validate(sc)

    for ann_idx, out_path in enumerate(out_paths):
        ann_seed = seed + ann_idx * 101
        rows: list[dict[str, Any]] = []
        for sc in scenarios:
            lbl = label_scenario(sc, annotator_seed=ann_seed, noise_scale=noise_scale)
            validate_label(sc, lbl)
            rows.append(lbl)
        write_jsonl(out_path, rows)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate deterministic fake labels to prove PIP's emotion training chain."
    )
    parser.add_argument(
        "--scenarios",
        type=Path,
        default=Path(__file__).resolve().parent / "data" / "scenarios.jsonl",
        help="Path to scenarios.jsonl",
    )
    parser.add_argument(
        "--out",
        type=Path,
        nargs="+",
        required=True,
        help="One or more output JSONL paths (one per synthetic annotator)",
    )
    parser.add_argument("--seed", type=int, default=42, help="Base deterministic RNG seed")
    parser.add_argument(
        "--noise",
        type=float,
        default=0.22,
        help="Per-annotator logit noise std (0 for noiseless)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    scenarios = read_jsonl(args.scenarios)
    generate_fake_labels(scenarios, args.out, seed=args.seed, noise_scale=args.noise)
    print(
        f"Wrote fake labels for {len(scenarios)} scenarios to "
        + ", ".join(str(p) for p in args.out)
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
