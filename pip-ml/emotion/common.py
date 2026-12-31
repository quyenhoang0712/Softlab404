"""Shared constants, physics, validation, and JSONL I/O for PIP's emotion model."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, Iterable

# Emotions in exact SPEC.md order.
E: tuple[str, ...] = (
    "happy",
    "sad",
    "sulky",
    "excited",
    "shy",
    "sleepy",
)

# Event vocabulary in exact SPEC.md order (41 events).
K: tuple[str, ...] = (
    "click",
    "head_pat",
    "hover",
    "poke_spam",
    "command_ok",
    "command_err",
    "lesson_pass",
    "feedback_pos",
    "feedback_neg",
    "suggestion_accept",
    "suggestion_dismiss",
    "room_enter",
    "room_exit",
    "workspace_open",
    "workspace_close",
    "camera_start",
    "camera_stop",
    "gesture_ok",
    "lighting_night",
    "lighting_day",
    "mischief_knock",
    "mischief_zap",
    "mischief_righted",
    "found_hiding",
    "prop_play",
    "prop_lamp",
    "music_play",
    "ignored",
    "pip_command",
    "hide_seek",
    "rest",
    "wake",
    "say_greeting",
    "say_how_are_you",
    "say_thanks",
    "say_praise",
    "say_insult",
    "say_love",
    "say_goodbye",
    "say_sorry",
    "say_laugh",
)

E_SET: frozenset[str] = frozenset(E)
K_SET: frozenset[str] = frozenset(K)

# Events that put PIP "in play" for 40 seconds (3%/min drain).
PLAY_EVENTS: frozenset[str] = frozenset(
    {"prop_play", "hide_seek", "mischief_knock", "music_play"}
)
PLAY_DURATION_S: float = 40.0

# Events initiated by PIP autonomously or passively (not visitor attention).
NON_VISITOR_EVENTS: frozenset[str] = frozenset(
    {
        "mischief_knock",
        "mischief_zap",
        "prop_play",
        "prop_lamp",
        "music_play",
        "hide_seek",
        "ignored",
        "rest",
        "wake",
    }
)

# Any visitor event wakes PIP if it was resting and counts as attention.
VISITOR_EVENTS: frozenset[str] = frozenset(e for e in K if e not in NON_VISITOR_EVENTS)

# Events allowed while PIP is asleep (they wake PIP).
WAKING_EVENTS: frozenset[str] = VISITOR_EVENTS | frozenset({"wake"})

# Battery rates (fraction of full charge per second).
IDLE_DRAIN_PER_S: float = 0.005 / 60.0      # -0.5% per minute
PLAY_DRAIN_PER_S: float = 0.03 / 60.0       # -3.0% per minute
REST_CHARGE_PER_S: float = 0.10 / 60.0      # +10.0% per minute

# Minimum seconds without attention before `ignored` may occur.
IGNORED_MIN_GAP_S: float = 110.0


def _is_finite_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def asleep_at(scenario: dict[str, Any], t: float) -> bool:
    """Return True if PIP is asleep at time `t` seconds into `scenario`.

    PIP starts awake. A `rest` step puts PIP to sleep; `wake` or any visitor
    event wakes PIP up. Steps with timestamp `<= t` take effect.
    """
    if not _is_finite_number(t) or t < 0:
        raise ValueError(f"t must be a finite number >= 0, got {t!r}")

    asleep = False
    for step in scenario["steps"]:
        step_t = step["t"]
        if step_t > t:
            break
        event = step["e"]
        if event == "rest":
            asleep = True
        elif event in WAKING_EVENTS:
            asleep = False
    return asleep


def energy_at(scenario: dict[str, Any], t: float) -> float:
    """Return PIP's battery level in [0, 1] at time `t` seconds into `scenario`.

    - Falls 0.5%/min standing still.
    - Falls 3.0%/min while "in play" (40 s after prop_play, hide_seek,
      mischief_knock, or music_play).
    - Rises 10.0%/min while asleep (after `rest` until `wake` or a visitor event).
    - Continuously clamped to [0, 1].
    """
    if not _is_finite_number(t) or t < 0:
        raise ValueError(f"t must be a finite number >= 0, got {t!r}")

    energy = float(scenario["start"]["energy"])
    cur_t = 0.0
    asleep = False
    play_until = 0.0

    def advance(target_t: float) -> None:
        nonlocal energy, cur_t
        if target_t <= cur_t:
            return
        if asleep:
            dt = target_t - cur_t
            energy = min(1.0, max(0.0, energy + REST_CHARGE_PER_S * dt))
            cur_t = target_t
            return

        # Awake: split across play_until boundary if it falls inside (cur_t, target_t).
        if play_until > cur_t:
            play_end = min(target_t, play_until)
            dt_play = play_end - cur_t
            energy = min(1.0, max(0.0, energy - PLAY_DRAIN_PER_S * dt_play))
            cur_t = play_end

        if target_t > cur_t:
            dt_idle = target_t - cur_t
            energy = min(1.0, max(0.0, energy - IDLE_DRAIN_PER_S * dt_idle))
            cur_t = target_t

    for step in scenario["steps"]:
        step_t = float(step["t"])
        if step_t > t:
            break
        advance(step_t)
        event = step["e"]
        if event == "rest":
            asleep = True
            play_until = cur_t
        elif event in WAKING_EVENTS:
            asleep = False
        if not asleep and event in PLAY_EVENTS:
            play_until = max(play_until, cur_t + PLAY_DURATION_S)

    advance(float(t))
    return energy


def validate(scenario: Any) -> None:
    """Validate a scenario dict against SPEC.md and dataset invariants.

    Raises ValueError with a clear message if invalid.
    """
    if not isinstance(scenario, dict):
        raise ValueError(f"Scenario must be a dict, got {type(scenario).__name__}")

    sid = scenario.get("id")
    if not isinstance(sid, str) or not sid.strip():
        raise ValueError("Scenario 'id' must be a non-empty string")

    family = scenario.get("family")
    if not isinstance(family, str) or not family.strip():
        raise ValueError(f"Scenario {sid}: 'family' must be a non-empty string")

    start = scenario.get("start")
    if not isinstance(start, dict):
        raise ValueError(f"Scenario {sid}: 'start' must be a dict")

    for field, lo, hi in (
        ("energy", 0.0, 1.0),
        ("familiarity", 0.0, 1.0),
        ("hour", 0.0, 24.0),
    ):
        if field not in start:
            raise ValueError(f"Scenario {sid}: start missing '{field}'")
        val = start[field]
        if not _is_finite_number(val):
            raise ValueError(f"Scenario {sid}: start.{field} must be a finite number, got {val!r}")
        if not (lo <= val <= hi):
            raise ValueError(f"Scenario {sid}: start.{field}={val} out of range [{lo}, {hi}]")

    steps = scenario.get("steps")
    if not isinstance(steps, list) or len(steps) == 0:
        raise ValueError(f"Scenario {sid}: 'steps' must be a non-empty list")

    prev_t: float | None = None
    asleep = False
    last_attention_t = 0.0

    for idx, step in enumerate(steps):
        if not isinstance(step, dict):
            raise ValueError(f"Scenario {sid}: step[{idx}] must be a dict")
        if "t" not in step or "e" not in step:
            raise ValueError(f"Scenario {sid}: step[{idx}] must contain 't' and 'e'")

        step_t = step["t"]
        event = step["e"]

        if not _is_finite_number(step_t) or step_t < 0:
            raise ValueError(f"Scenario {sid}: step[{idx}].t must be a finite number >= 0, got {step_t!r}")
        if prev_t is not None and step_t <= prev_t:
            raise ValueError(
                f"Scenario {sid}: step[{idx}].t={step_t} must be strictly greater than previous t={prev_t}"
            )
        if not isinstance(event, str) or event not in K_SET:
            raise ValueError(f"Scenario {sid}: step[{idx}].e={event!r} is not in event vocabulary K")

        if asleep:
            if event not in WAKING_EVENTS:
                raise ValueError(
                    f"Scenario {sid}: step[{idx}] event {event!r} at t={step_t} cannot follow 'rest' while asleep"
                )
            asleep = False
            last_attention_t = float(step_t)
        else:
            if event == "ignored":
                gap = float(step_t) - last_attention_t
                if gap < IGNORED_MIN_GAP_S - 1e-9:
                    raise ValueError(
                        f"Scenario {sid}: step[{idx}] 'ignored' at t={step_t} occurred only {gap:.1f}s "
                        f"after last attention at t={last_attention_t} (must be >= {IGNORED_MIN_GAP_S:.0f}s)"
                    )
                last_attention_t = float(step_t)
            elif event == "rest":
                asleep = True
                last_attention_t = float(step_t)
            elif event in WAKING_EVENTS:
                last_attention_t = float(step_t)

        prev_t = float(step_t)

    ask = scenario.get("ask")
    if not isinstance(ask, list) or not (1 <= len(ask) <= 4):
        raise ValueError(f"Scenario {sid}: 'ask' must be a list of 1 to 4 timestamps")

    first_step_t = float(steps[0]["t"])
    prev_ask: float | None = None
    for idx, ask_t in enumerate(ask):
        if not _is_finite_number(ask_t):
            raise ValueError(f"Scenario {sid}: ask[{idx}] must be a finite number, got {ask_t!r}")
        if ask_t <= first_step_t:
            raise ValueError(
                f"Scenario {sid}: ask[{idx}]={ask_t} must be after the first step at t={first_step_t}"
            )
        if prev_ask is not None and ask_t <= prev_ask:
            raise ValueError(
                f"Scenario {sid}: ask[{idx}]={ask_t} must be strictly greater than previous ask={prev_ask}"
            )
        prev_ask = float(ask_t)


def validate_label(scenario: dict[str, Any], label: Any) -> None:
    """Validate a label dict against its scenario and SPEC.md constraints.

    Checks:
    - matching scenario id
    - `at` entries match `scenario["ask"]` timestamps in order
    - 6 probabilities in [0, 1] summing to 1.0 within 0.02
    - valence `v` in [-1, 1] and arousal `a` in [0, 1]
    """
    if not isinstance(label, dict):
        raise ValueError(f"Label must be a dict, got {type(label).__name__}")

    expected_id = scenario["id"]
    if label.get("id") != expected_id:
        raise ValueError(f"Label id {label.get('id')!r} does not match scenario id {expected_id!r}")

    at = label.get("at")
    expected_asks = scenario["ask"]
    if not isinstance(at, list) or len(at) != len(expected_asks):
        raise ValueError(
            f"Label {expected_id}: 'at' must have {len(expected_asks)} entries matching 'ask', "
            f"got {len(at) if isinstance(at, list) else type(at).__name__}"
        )

    for idx, (entry, expected_t) in enumerate(zip(at, expected_asks)):
        if not isinstance(entry, dict):
            raise ValueError(f"Label {expected_id}: at[{idx}] must be a dict")

        t = entry.get("t")
        if not _is_finite_number(t):
            raise ValueError(f"Label {expected_id}: at[{idx}].t must be a finite number, got {t!r}")
        if abs(float(t) - float(expected_t)) > 1e-6:
            raise ValueError(
                f"Label {expected_id}: at[{idx}].t={t} does not match scenario ask[{idx}]={expected_t}"
            )

        p = entry.get("p")
        if not isinstance(p, list) or len(p) != len(E):
            raise ValueError(
                f"Label {expected_id}: at[{idx}].p must be a list of {len(E)} numbers"
            )
        for j, pj in enumerate(p):
            if not _is_finite_number(pj):
                raise ValueError(f"Label {expected_id}: at[{idx}].p[{j}] must be a finite number, got {pj!r}")
            if not (0.0 <= pj <= 1.0):
                raise ValueError(f"Label {expected_id}: at[{idx}].p[{j}]={pj} out of range [0, 1]")

        p_sum = sum(float(x) for x in p)
        if abs(p_sum - 1.0) > 0.02:
            raise ValueError(
                f"Label {expected_id}: at[{idx}].p sums to {p_sum:.4f}, outside 1.0 +/- 0.02"
            )

        v = entry.get("v")
        if not _is_finite_number(v) or not (-1.0 <= v <= 1.0):
            raise ValueError(f"Label {expected_id}: at[{idx}].v={v!r} must be a finite number in [-1, 1]")

        a = entry.get("a")
        if not _is_finite_number(a) or not (0.0 <= a <= 1.0):
            raise ValueError(f"Label {expected_id}: at[{idx}].a={a!r} must be a finite number in [0, 1]")


def read_jsonl(path: str | Path) -> list[dict[str, Any]]:
    """Read a JSONL file into a list of dicts, skipping blank lines."""
    file_path = Path(path)
    rows: list[dict[str, Any]] = []
    with file_path.open("r", encoding="utf-8") as fh:
        for line_no, raw in enumerate(fh, start=1):
            stripped = raw.strip()
            if not stripped:
                continue
            try:
                obj = json.loads(stripped)
            except json.JSONDecodeError as exc:
                raise ValueError(f"Invalid JSON on line {line_no} of {file_path}: {exc}") from exc
            if not isinstance(obj, dict):
                raise ValueError(f"Expected JSON object on line {line_no} of {file_path}")
            rows.append(obj)
    return rows


def write_jsonl(path: str | Path, rows: Iterable[dict[str, Any]]) -> None:
    """Write dicts as compact JSONL to `path`, creating parent directories."""
    file_path = Path(path)
    file_path.parent.mkdir(parents=True, exist_ok=True)
    with file_path.open("w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")


def append_jsonl(path: str | Path, rows: Iterable[dict[str, Any]]) -> None:
    """Append dicts as compact JSONL to `path`, creating parent directories."""
    file_path = Path(path)
    file_path.parent.mkdir(parents=True, exist_ok=True)
    with file_path.open("a", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
        fh.flush()
