"""Feature extraction for PIP's emotion model, strictly following SPEC.md.

Input vector per step (FEATURE_DIM = 49):
  [0..40]  one-hot of event in common.K (41 kinds, exact SPEC.md order)
  [41]     one-hot of "query" token
  [42]     log1p(seconds since the step before) / 8
  [43]     log1p(seconds since the start) / 8
  [44]     energy in [0, 1], from common.energy_at
  [45]     asleep (0.0 or 1.0), from common.asleep_at
  [46]     familiarity in [0, 1]
  [47]     sin(2 * pi * hour / 24)
  [48]     cos(2 * pi * hour / 24)
"""

from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Any

try:
    import numpy as np
except ImportError:  # pragma: no cover - allows pure-Python inspection when numpy is absent
    np = None  # type: ignore[assignment]

try:
    from .common import E, K, asleep_at, energy_at
except ImportError:  # pragma: no cover - direct script execution
    from common import E, K, asleep_at, energy_at

QUERY_TOKEN: str = "query"
EVENT_VOCAB: tuple[str, ...] = K + (QUERY_TOKEN,)
EVENT_TO_IDX: dict[str, int] = {ev: idx for idx, ev in enumerate(EVENT_VOCAB)}
QUERY_IDX: int = len(K)

IDX_DT_PREV: int = len(EVENT_VOCAB)       # 42
IDX_T_START: int = len(EVENT_VOCAB) + 1   # 43
IDX_ENERGY: int = len(EVENT_VOCAB) + 2    # 44
IDX_ASLEEP: int = len(EVENT_VOCAB) + 3    # 45
IDX_FAMILIARITY: int = len(EVENT_VOCAB) + 4  # 46
IDX_HOUR_SIN: int = len(EVENT_VOCAB) + 5  # 47
IDX_HOUR_COS: int = len(EVENT_VOCAB) + 6  # 48

FEATURE_DIM: int = len(EVENT_VOCAB) + 7   # 49
TIME_LOG_DIVISOR: float = 8.0
# Longest time the network has seen; a visit may last hours.
MAX_SECONDS: float = 1800.0

assert len(E) == 6
assert len(K) == 41
assert FEATURE_DIM == 49


@dataclass(frozen=True)
class ScenarioFeatures:
    """NumPy feature arrays for a single scenario."""

    scenario_id: str
    family: str
    step_x: Any  # np.ndarray float32, shape (num_steps, 49)
    step_t: Any  # np.ndarray float32, shape (num_steps,)
    step_events: tuple[str, ...]
    step_asleep_before: tuple[bool, ...]
    ask_x: Any  # np.ndarray float32, shape (num_asks, 49)
    ask_t: Any  # np.ndarray float32, shape (num_asks,)
    ask_after_step: Any  # np.ndarray int64, shape (num_asks,)


def hour_at(start_hour: float, t: float) -> float:
    """Return local clock hour in [0, 24) at `t` seconds after `start_hour`."""
    return (float(start_hour) + float(t) / 3600.0) % 24.0


def encode_step_list(
    event: str,
    *,
    dt_prev: float,
    t: float,
    energy: float,
    asleep: bool,
    familiarity: float,
    hour: float,
) -> list[float]:
    """Build a single 49-element SPEC.md input vector as a Python list of floats."""
    if event not in EVENT_TO_IDX:
        raise ValueError(f"Unknown event token {event!r}; expected one of K or {QUERY_TOKEN!r}")

    vec = [0.0] * FEATURE_DIM
    vec[EVENT_TO_IDX[event]] = 1.0
    vec[IDX_DT_PREV] = math.log1p(min(MAX_SECONDS, max(0.0, float(dt_prev)))) / TIME_LOG_DIVISOR
    vec[IDX_T_START] = math.log1p(min(MAX_SECONDS, max(0.0, float(t)))) / TIME_LOG_DIVISOR
    vec[IDX_ENERGY] = min(1.0, max(0.0, float(energy)))
    vec[IDX_ASLEEP] = 1.0 if asleep else 0.0
    vec[IDX_FAMILIARITY] = min(1.0, max(0.0, float(familiarity)))

    angle = 2.0 * math.pi * (float(hour) % 24.0) / 24.0
    vec[IDX_HOUR_SIN] = math.sin(angle)
    vec[IDX_HOUR_COS] = math.cos(angle)
    return vec


def encode_step(
    event: str,
    *,
    dt_prev: float,
    t: float,
    energy: float,
    asleep: bool,
    familiarity: float,
    hour: float,
) -> Any:
    """Build a single 49-element SPEC.md input vector as a float32 NumPy array."""
    if np is None:
        raise ImportError("numpy is required for encode_step; use encode_step_list without numpy")
    return np.asarray(
        encode_step_list(
            event,
            dt_prev=dt_prev,
            t=t,
            energy=energy,
            asleep=asleep,
            familiarity=familiarity,
            hour=hour,
        ),
        dtype=np.float32,
    )


def scenario_features_raw(scenario: dict[str, Any]) -> dict[str, Any]:
    """Compute pure-Python feature lists and metadata for a scenario.

    Uses `common.energy_at` and `common.asleep_at` directly for every event step
    and every `ask` query timestamp.
    """
    start = scenario["start"]
    start_hour = float(start["hour"])
    familiarity = float(start["familiarity"])
    steps = scenario["steps"]
    asks = scenario["ask"]

    if not steps:
        raise ValueError(f"Scenario {scenario.get('id')!r} has no steps")

    step_x: list[list[float]] = []
    step_t: list[float] = []
    step_events: list[str] = []
    step_asleep_before: list[bool] = []
    step_meta: list[dict[str, Any]] = []

    prev_t = 0.0
    prev_asleep = False
    for st in steps:
        st_t = float(st["t"])
        ev = str(st["e"])
        dt_prev = max(0.0, st_t - prev_t)
        energy = energy_at(scenario, st_t)
        asleep = asleep_at(scenario, st_t)
        hr = hour_at(start_hour, st_t)

        step_x.append(
            encode_step_list(
                ev,
                dt_prev=dt_prev,
                t=st_t,
                energy=energy,
                asleep=asleep,
                familiarity=familiarity,
                hour=hr,
            )
        )
        step_t.append(st_t)
        step_events.append(ev)
        step_asleep_before.append(prev_asleep)
        step_meta.append(
            {
                "t": st_t,
                "e": ev,
                "dt_prev": dt_prev,
                "energy": energy,
                "asleep": asleep,
                "hour": hr,
            }
        )
        prev_t = st_t
        prev_asleep = asleep

    ask_x: list[list[float]] = []
    ask_t_list: list[float] = []
    ask_after_step: list[int] = []
    ask_meta: list[dict[str, Any]] = []

    for raw_ask_t in asks:
        ask_t = float(raw_ask_t)
        last_idx = -1
        for idx, st_t in enumerate(step_t):
            if st_t <= ask_t:
                last_idx = idx
            else:
                break
        if last_idx < 0:
            raise ValueError(
                f"Scenario {scenario.get('id')!r}: ask t={ask_t} occurs before first step t={step_t[0]}"
            )
        dt_prev = max(0.0, ask_t - step_t[last_idx])
        energy = energy_at(scenario, ask_t)
        asleep = asleep_at(scenario, ask_t)
        hr = hour_at(start_hour, ask_t)

        ask_x.append(
            encode_step_list(
                QUERY_TOKEN,
                dt_prev=dt_prev,
                t=ask_t,
                energy=energy,
                asleep=asleep,
                familiarity=familiarity,
                hour=hr,
            )
        )
        ask_t_list.append(ask_t)
        ask_after_step.append(last_idx)
        ask_meta.append(
            {
                "t": ask_t,
                "dt_prev": dt_prev,
                "energy": energy,
                "asleep": asleep,
                "hour": hr,
                "after_step": last_idx,
                "last_event": step_events[last_idx],
            }
        )

    return {
        "scenario_id": str(scenario["id"]),
        "family": str(scenario["family"]),
        "step_x": step_x,
        "step_t": step_t,
        "step_events": tuple(step_events),
        "step_asleep_before": tuple(step_asleep_before),
        "step_meta": step_meta,
        "ask_x": ask_x,
        "ask_t": ask_t_list,
        "ask_after_step": ask_after_step,
        "ask_meta": ask_meta,
    }


def scenario_features(scenario: dict[str, Any]) -> ScenarioFeatures:
    """Compute float32 NumPy feature arrays for a scenario."""
    if np is None:
        raise ImportError("numpy is required for scenario_features; use scenario_features_raw without numpy")
    raw = scenario_features_raw(scenario)
    return ScenarioFeatures(
        scenario_id=raw["scenario_id"],
        family=raw["family"],
        step_x=np.asarray(raw["step_x"], dtype=np.float32),
        step_t=np.asarray(raw["step_t"], dtype=np.float32),
        step_events=raw["step_events"],
        step_asleep_before=raw["step_asleep_before"],
        ask_x=np.asarray(raw["ask_x"], dtype=np.float32),
        ask_t=np.asarray(raw["ask_t"], dtype=np.float32),
        ask_after_step=np.asarray(raw["ask_after_step"], dtype=np.int64),
    )
