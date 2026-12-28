#!/usr/bin/env python3
"""Scenarios for what the main generator asks too seldom: how feelings fade, low energy, shyness, plain waiting.

    python3 focus.py --n 400 --seed 11 --out data/focus.jsonl
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path
from typing import Any

from common import validate
from generate import log_uniform

HURTS = ("poke_spam", "poke_spam", "say_insult", "say_insult", "feedback_neg", "suggestion_dismiss")
JOYS = ("head_pat", "say_praise", "say_love", "lesson_pass", "music_play", "gesture_ok", "hide_seek", "prop_play")
HARMLESS = ("room_enter", "say_greeting", "click", "hover", "workspace_open", "command_ok", "say_how_are_you")
SHY = ("found_hiding", "found_hiding", "say_love", "say_praise", "mischief_knock")


def _start(rng: random.Random, energy: tuple[float, float] = (0.4, 1.0), night: float = 0.2) -> dict[str, float]:
    hour = (23.0 + rng.uniform(0.0, 6.0)) % 24.0 if rng.random() < night else rng.uniform(6.0, 22.9)
    return {
        "energy": round(rng.uniform(*energy), 3),
        "familiarity": round(rng.uniform(0.0, 1.0), 3),
        "hour": round(hour, 2),
    }


def _steps(rng: random.Random, events: list[str], lo: float, hi: float) -> list[dict[str, Any]]:
    t, out = 0.0, []
    for i, event in enumerate(events):
        t = round(t + (0.0 if i == 0 else log_uniform(rng, lo, hi)), 1)
        out.append({"t": t, "e": event})
    return out


def _after(rng: random.Random, steps: list[dict[str, Any]], bands: list[tuple[float, float]]) -> list[float]:
    last = steps[-1]["t"]
    return sorted({round(last + log_uniform(rng, lo, hi), 1) for lo, hi in bands})


def slow_fade(rng: random.Random) -> dict[str, Any]:
    """Something happens, then nothing: the same feeling asked about early, later and much later."""
    pool = HURTS if rng.random() < 0.65 else JOYS
    events = [rng.choice(HARMLESS[:3])] + [rng.choice(pool) for _ in range(rng.choice((1, 1, 2, 3)))]
    if pool is HURTS and rng.random() < 0.3:
        events.append(rng.choice(("say_sorry", "head_pat")))
    steps = _steps(rng, events, 3, 40)
    return {"start": _start(rng), "steps": steps, "ask": _after(rng, steps, [(4, 40), (60, 200), (200, 600), (600, 1700)])}


def low_energy(rng: random.Random) -> dict[str, Any]:
    """Nearly empty batteries on ordinary visits, by day and by night."""
    events = [rng.choice(HARMLESS) for _ in range(rng.randint(1, 3))]
    if rng.random() < 0.5:
        events.append(rng.choice(JOYS + HURTS + ("prop_lamp",)))
    steps = _steps(rng, events, 4, 60)
    return {"start": _start(rng, (0.02, 0.38), 0.25), "steps": steps, "ask": _after(rng, steps, [(3, 15), (30, 120), (150, 900)])}


def shy_moment(rng: random.Random) -> dict[str, Any]:
    """The short-lived feeling: asked at once, and again when it should have passed."""
    events = [rng.choice(HARMLESS[:4])]
    shy = rng.choice(SHY)
    if shy == "found_hiding":
        events.append("hide_seek")
    if shy == "mischief_knock" and rng.random() < 0.4:
        events += [shy, "click"]
    else:
        events.append(shy)
    steps = _steps(rng, events, 4, 45)
    return {"start": _start(rng, (0.35, 1.0)), "steps": steps, "ask": _after(rng, steps, [(1.5, 8), (12, 35), (60, 240)])}


def plain_wait(rng: random.Random) -> dict[str, Any]:
    """One harmless event, then waiting: what PIP feels when there is nothing to feel."""
    steps = _steps(rng, [rng.choice(HARMLESS)], 1, 2)
    return {"start": _start(rng, (0.05, 1.0), 0.35), "steps": steps, "ask": _after(rng, steps, [(2, 20), (40, 110), (300, 1700)])}


def small_things_after(rng: random.Random) -> dict[str, Any]:
    """Something that matters, then trifles: hovering, clicking or working commands are no apology and no insult."""
    pool = HURTS[:4] if rng.random() < 0.7 else ("say_love", "say_praise", "music_play", "lesson_pass", "mischief_zap")
    big = rng.choice(pool)
    trifles = rng.choice((("command_ok", "pip_command"), ("hover", "click"), ("workspace_open", "command_ok", "hover")))
    steps = _steps(rng, [rng.choice(HARMLESS[:3]), big] + [rng.choice(trifles) for _ in range(rng.randint(1, 6))], 1.5, 14)
    since = steps[-1]["t"]
    asks = {round(steps[1]["t"] + 1.0, 1), round(since + log_uniform(rng, 1.5, 8), 1), round(since + log_uniform(rng, 60, 300), 1)}
    return {"start": _start(rng), "steps": steps, "ask": sorted(asks)}


def amends(rng: random.Random) -> dict[str, Any]:
    """A hurt, then an apology or kindness: right after it, after a second one, and after a relapse."""
    hurt = rng.choice(HURTS[:5])
    events = [rng.choice(HARMLESS[:3])] + [hurt] * rng.choice((1, 1, 2)) + [rng.choice(("say_sorry", "say_sorry", "head_pat"))]
    after = rng.random()
    if after < 0.45:
        events.append(rng.choice(("say_sorry", "head_pat", "say_love", "say_praise")))
    elif after < 0.65:
        events.append(hurt)
    steps = _steps(rng, events, 2.5, 60)
    before = next(i for i, s in enumerate(steps) if s["e"] in ("say_sorry", "head_pat"))
    last = steps[-1]["t"]
    asks = {round(steps[before]["t"] - 0.6, 1), round(steps[before]["t"] + 1.4, 1), round(last + log_uniform(rng, 1.8, 6), 1),
            round(last + log_uniform(rng, 20, 90), 1)}
    return {"start": _start(rng), "steps": steps, "ask": sorted(asks)}


FAMILIES = ((slow_fade, 0.40), (low_energy, 0.25), (shy_moment, 0.20), (plain_wait, 0.15))
MORE_FAMILIES = ((small_things_after, 1.0),)
AMENDS = ((amends, 1.0),)


def generate_focus(n: int, seed: int, families=FAMILIES, prefix: str = "f") -> list[dict[str, Any]]:
    rng = random.Random(seed)
    makers, weights = zip(*families)
    out: list[dict[str, Any]] = []
    while len(out) < n:
        make = rng.choices(makers, weights)[0]
        scenario = {"id": f"{prefix}{len(out) + 1:06d}", "family": f"focus_{make.__name__}", **make(rng)}
        try:
            validate(scenario)
        except ValueError:
            continue
        out.append(scenario)
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--n", type=int, default=400)
    parser.add_argument("--seed", type=int, default=11)
    parser.add_argument("--out", type=Path, default=Path("data/focus.jsonl"))
    args = parser.parse_args()
    rows = generate_focus(args.n, args.seed) + generate_focus(args.n // 2, args.seed + 1, MORE_FAMILIES, "g")
    rows += generate_focus(args.n // 2, args.seed + 2, AMENDS, "h")
    args.out.write_text("".join(json.dumps(r, separators=(",", ":")) + "\n" for r in rows))
    print(f"{len(rows)} scenarios")
