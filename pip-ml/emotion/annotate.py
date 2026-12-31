#!/usr/bin/env python3
"""Batch-annotate PIP emotion scenarios via the `agy` CLI in print mode."""

from __future__ import annotations

import argparse
from concurrent.futures import Future, ThreadPoolExecutor, as_completed
import json
import math
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any, Callable

try:
    from .common import (
        E,
        K,
        PLAY_DURATION_S,
        PLAY_EVENTS,
        append_jsonl,
        asleep_at,
        energy_at,
        read_jsonl,
        validate,
        validate_label,
    )
except ImportError:  # pragma: no cover - direct script execution
    from common import (
        E,
        K,
        PLAY_DURATION_S,
        PLAY_EVENTS,
        append_jsonl,
        asleep_at,
        energy_at,
        read_jsonl,
        validate,
        validate_label,
    )

QUOTA_EXIT_CODE = 3
RENORM_TOLERANCE = 0.05

EVENT_DESCRIPTIONS: dict[str, str] = {
    "click": "The visitor clicks on PIP",
    "head_pat": "The visitor gently pats PIP on the head",
    "hover": "The visitor hovers the cursor near PIP",
    "poke_spam": "The visitor pokes PIP many times in a row",
    "command_ok": "A command succeeds",
    "command_err": "A command fails with an error",
    "lesson_pass": "The visitor passes a lesson with PIP",
    "feedback_pos": "The visitor gives positive feedback",
    "feedback_neg": "The visitor gives negative feedback",
    "suggestion_accept": "The visitor accepts PIP's suggestion",
    "suggestion_dismiss": "The visitor dismisses PIP's suggestion",
    "room_enter": "The visitor enters the room",
    "room_exit": "The visitor leaves the room",
    "workspace_open": "The visitor opens the workspace",
    "workspace_close": "The visitor closes the workspace",
    "camera_start": "The visitor turns on the camera",
    "camera_stop": "The visitor turns off the camera",
    "gesture_ok": "The camera recognizes a visitor gesture",
    "lighting_night": "The room lights switch to night mode",
    "lighting_day": "The room lights switch to daytime mode",
    "mischief_knock": "PIP mischievously knocks something over",
    "mischief_zap": "PIP gets a surprise shock from the oscilloscope",
    "mischief_righted": "The visitor stands back up what PIP knocked over",
    "found_hiding": "The visitor finds PIP hiding",
    "prop_play": "PIP rides the record player or toy car",
    "prop_lamp": "PIP curls up beside the warm lamp",
    "music_play": "Music starts playing in the room",
    "ignored": "About two minutes pass with no attention from the visitor",
    "pip_command": "The visitor runs a PIP command",
    "hide_seek": "A game of hide-and-seek begins",
    "rest": "PIP settles down to rest and recharge",
    "wake": "PIP wakes up from resting",
    "say_greeting": "The visitor types a greeting to PIP",
    "say_how_are_you": "The visitor asks how PIP is doing",
    "say_thanks": "The visitor thanks PIP",
    "say_praise": "The visitor praises PIP",
    "say_insult": "The visitor insults PIP",
    "say_love": "The visitor tells PIP they love it",
    "say_goodbye": "The visitor says goodbye to PIP",
    "say_sorry": "The visitor apologizes to PIP",
    "say_laugh": "The visitor laughs with PIP",
}

assert set(EVENT_DESCRIPTIONS) == set(K), "EVENT_DESCRIPTIONS must cover all events in K"

BATCH_LABEL_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "labels": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "at": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "t": {"type": "number"},
                                "p": {
                                    "type": "array",
                                    "items": {"type": "number"},
                                    "minItems": len(E),
                                    "maxItems": len(E),
                                },
                                "v": {"type": "number"},
                                "a": {"type": "number"},
                            },
                            "required": ["t", "p", "v", "a"],
                            "additionalProperties": False,
                        },
                    },
                },
                "required": ["id", "at"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["labels"],
    "additionalProperties": False,
}

_QUOTA_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\bquota\b.{0,40}\b(exceeded|exhausted|used up|reached|depleted|limit|out|zero|empty)\b", re.I),
    re.compile(r"\b(out of|no|insufficient|exceeded|exhausted)\b.{0,30}\bquota\b", re.I),
    re.compile(r"\brate[\s_-]*limit(ed|ing|s)?\b", re.I),
    re.compile(r"\btoo many requests\b", re.I),
    re.compile(r"\bresource[\s_-]*exhausted\b", re.I),
    re.compile(r"\b(http|status|error|code)\s*[:=]?\s*429\b", re.I),
    re.compile(r"\b429\b.{0,30}\b(too many|rate|quota|limit|exhausted)\b", re.I),
    re.compile(r"\b(usage|weekly|daily|5-hour)\s+limit\b.{0,30}\b(reached|exceeded|hit)\b", re.I),
    re.compile(r"\b(ai credits?|credits?)\b.{0,30}\b(exhausted|depleted|used up|insufficient|out)\b", re.I),
)


class QuotaExceededError(RuntimeError):
    """Raised when the CLI output or error indicates quota exhaustion or rate limiting."""


def is_quota_or_rate_limit(text: str) -> bool:
    """Return True if `text` indicates quota exhaustion or rate limiting."""
    if not text:
        return False
    return any(pat.search(text) for pat in _QUOTA_PATTERNS)


def _format_num(x: float) -> str:
    if abs(x - round(x)) < 1e-9:
        return str(int(round(x)))
    return f"{x:.1f}".rstrip("0").rstrip(".")


def _format_clock(hour: float, offset_s: float = 0.0, *, with_seconds: bool = False) -> str:
    total_s = int(round((hour * 3600.0 + offset_s))) % 86400
    hh = total_s // 3600
    mm = (total_s % 3600) // 60
    ss = total_s % 60
    if with_seconds:
        return f"{hh:02d}:{mm:02d}:{ss:02d}"
    return f"{hh:02d}:{mm:02d}"


def _time_of_day_words(hour: float) -> str:
    h = hour % 24.0
    if h >= 23.0 or h < 5.0:
        return "late night"
    if h < 12.0:
        return "morning"
    if h < 17.0:
        return "afternoon"
    return "evening"


def _familiarity_words(fam: float) -> str:
    if fam < 0.15:
        return "stranger"
    if fam < 0.35:
        return "new acquaintance"
    if fam < 0.65:
        return "familiar visitor"
    if fam < 0.85:
        return "good friend"
    return "old friend"


def _in_play_at(scenario: dict[str, Any], t: float) -> bool:
    asleep = False
    play_until = -1.0
    for step in scenario["steps"]:
        step_t = float(step["t"])
        if step_t > t:
            break
        ev = step["e"]
        if ev == "rest":
            asleep = True
            play_until = -1.0
        else:
            if asleep:
                asleep = False
            if ev in PLAY_EVENTS:
                play_until = max(play_until, step_t + PLAY_DURATION_S)
    return (not asleep) and (t <= play_until)


def format_scenario_story(scenario: dict[str, Any]) -> str:
    """Format a scenario as a readable chronological story with ask checkpoints."""
    start = scenario["start"]
    hour = float(start["hour"])
    fam = float(start["familiarity"])
    start_energy = float(start["energy"])

    lines: list[str] = [
        f"### Scenario {scenario['id']}",
        (
            f"Setting: Local time {_format_clock(hour)} ({_time_of_day_words(hour)}). "
            f"Visitor familiarity is {fam:.2f} ({_familiarity_words(fam)}). "
            f"Starting battery is {start_energy * 100.0:.1f}%."
        ),
        "Story:",
    ]

    steps = scenario["steps"]
    asks = scenario["ask"]
    step_idx = 0
    ask_idx = 0
    prev_event_t: float | None = None

    while step_idx < len(steps) or ask_idx < len(asks):
        next_step_t = float(steps[step_idx]["t"]) if step_idx < len(steps) else math.inf
        next_ask_t = float(asks[ask_idx]) if ask_idx < len(asks) else math.inf

        if next_step_t <= next_ask_t:
            st = steps[step_idx]
            st_t = float(st["t"])
            ev = st["e"]
            desc = EVENT_DESCRIPTIONS[ev]
            clock = _format_clock(hour, st_t, with_seconds=True)
            if prev_event_t is None:
                delta_str = ""
            else:
                delta_str = f", +{_format_num(st_t - prev_event_t)}s"
            lines.append(f"- t = {_format_num(st_t)}s ({clock}{delta_str}): {desc} ({ev}).")
            prev_event_t = st_t
            step_idx += 1
        else:
            ask_t = next_ask_t
            clock = _format_clock(hour, ask_t, with_seconds=True)
            energy_pct = energy_at(scenario, ask_t) * 100.0
            is_asleep = asleep_at(scenario, ask_t)
            if is_asleep:
                state_str = "asleep (resting/charging)"
            elif _in_play_at(scenario, ask_t):
                state_str = "awake, in play"
            else:
                state_str = "awake"
            since_str = (
                f"{_format_num(ask_t - prev_event_t)}s after previous event; "
                if prev_event_t is not None
                else ""
            )
            lines.append(
                f"- [ASK at t = {_format_num(ask_t)}s] "
                f"({since_str}clock {clock}; battery {energy_pct:.1f}%; {state_str})"
            )
            ask_idx += 1

    ask_list = ", ".join(_format_num(float(a)) for a in asks)
    lines.append(f"Return labels for {scenario['id']} at exact timestamps t = [{ask_list}].")
    return "\n".join(lines)


def build_prompt(rubric_text: str, batch: list[dict[str, Any]]) -> str:
    """Build the full annotation prompt containing the rubric and readable stories."""
    emotion_list = ", ".join(E)
    stories = "\n\n".join(format_scenario_story(sc) for sc in batch)
    return (
        "You are labelling PIP's emotional state for a machine-learning dataset.\n"
        "IMPORTANT INSTRUCTIONS:\n"
        "- Do NOT use any tools, do NOT run shell commands, and do NOT read or inspect any files.\n"
        "- Return ONLY the JSON object matching the provided schema, with no extra commentary.\n"
        f"- For every scenario below, output one item in `labels` with matching `id` and one `at` entry per `[ASK at t = ...]` timestamp in exact order.\n"
        f"- `p` is 6 probabilities in exact order [{emotion_list}] summing to 1.0.\n"
        "- `v` is valence in [-1, 1] (-1 miserable to 1 delighted).\n"
        "- `a` is arousal in [0, 1] (0 nearly asleep to 1 bouncing).\n\n"
        "Judge every [ASK] only by what happened before it: PIP cannot know what comes later in the story.\n\n"
        "=== LABELLING RUBRIC ===\n"
        f"{rubric_text.strip()}\n"
        "=== END RUBRIC ===\n\n"
        f"Label all {len(batch)} scenarios below:\n\n"
        f"{stories}\n"
    )


def _strip_code_fences(text: str) -> str:
    stripped = text.strip()
    if stripped.startswith("```"):
        stripped = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", stripped)
        stripped = re.sub(r"\s*```$", "", stripped)
    return stripped.strip()


def _parse_json_loose(text: str) -> Any:
    """Parse JSON from raw text, code fences, or the last JSON block in noisy stdout."""
    cleaned = _strip_code_fences(text)
    if not cleaned:
        raise ValueError("Empty model output")
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # Try scanning lines from the bottom (e.g., if log lines precede JSON).
    for line in reversed(cleaned.splitlines()):
        s = line.strip()
        if s.startswith("{") or s.startswith("["):
            try:
                return json.loads(s)
            except json.JSONDecodeError:
                continue

    # Try extracting the outermost JSON object or array.
    for open_ch, close_ch in (("{", "}"), ("[", "]")):
        start = cleaned.find(open_ch)
        end = cleaned.rfind(close_ch)
        if start != -1 and end > start:
            try:
                return json.loads(cleaned[start : end + 1])
            except json.JSONDecodeError:
                continue

    raise ValueError(f"Could not parse JSON from output: {cleaned[:200]!r}")


def _extract_labels_payload(parsed: Any) -> list[dict[str, Any]]:
    """Unwrap `agy --output-format json` envelope or direct JSON into a list of label dicts."""
    if isinstance(parsed, list):
        return parsed

    if isinstance(parsed, dict):
        # Check for envelope error fields first.
        if parsed.get("is_error") or parsed.get("error"):
            err_msg = str(parsed.get("error") or parsed.get("result") or parsed.get("message") or parsed)
            if is_quota_or_rate_limit(err_msg):
                raise QuotaExceededError(err_msg)
            raise ValueError(f"CLI returned error envelope: {err_msg[:300]}")

        if "labels" in parsed and isinstance(parsed["labels"], list):
            return parsed["labels"]

        for key in ("structured_output", "result", "response", "output", "text", "content", "message"):
            if key not in parsed or parsed[key] is None:
                continue
            val = parsed[key]
            if isinstance(val, str):
                if is_quota_or_rate_limit(val):
                    raise QuotaExceededError(val)
                inner = _parse_json_loose(val)
                return _extract_labels_payload(inner)
            if isinstance(val, (dict, list)):
                return _extract_labels_payload(val)

    raise ValueError(f"Unexpected JSON payload structure: {type(parsed).__name__}")


def parse_agy_output(stdout: str, stderr: str, returncode: int) -> list[dict[str, Any]]:
    """Parse subprocess output from `agy --print --output-format json`, checking for quota errors."""
    combined = f"{stderr}\n{stdout}"
    if returncode != 0:
        if is_quota_or_rate_limit(combined):
            first_line = next((ln.strip() for ln in combined.splitlines() if ln.strip()), "quota/rate limit")
            raise QuotaExceededError(first_line)
        raise RuntimeError(f"agy exited with code {returncode}: {stderr.strip()[:300] or stdout.strip()[:300]}")

    try:
        parsed = _parse_json_loose(stdout)
    except ValueError as exc:
        if is_quota_or_rate_limit(combined):
            first_line = next((ln.strip() for ln in combined.splitlines() if ln.strip()), "quota/rate limit")
            raise QuotaExceededError(first_line) from exc
        raise

    return _extract_labels_payload(parsed)


def normalize_and_validate_label(scenario: dict[str, Any], raw_label: Any) -> dict[str, Any]:
    """Renormalize probability vectors whose sum is within 0.05 of 1.0, then run validate_label."""
    if not isinstance(raw_label, dict):
        raise ValueError(f"Expected label dict, got {type(raw_label).__name__}")

    raw_at = raw_label.get("at")
    if not isinstance(raw_at, list):
        raise ValueError("Label missing 'at' list")

    normalized_at: list[dict[str, Any]] = []
    for entry in raw_at:
        if not isinstance(entry, dict):
            raise ValueError("Label 'at' entry must be a dict")
        new_entry = dict(entry)
        p = entry.get("p")
        if (
            isinstance(p, list)
            and len(p) == len(E)
            and all(isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) for x in p)
            and all(0.0 <= float(x) <= 1.0 for x in p)
        ):
            total = sum(float(x) for x in p)
            if total > 0.0 and abs(total - 1.0) <= RENORM_TOLERANCE:
                new_entry["p"] = [round(float(x) / total, 6) for x in p]
        normalized_at.append(new_entry)

    normalized = {"id": raw_label.get("id"), "at": normalized_at}
    validate_label(scenario, normalized)
    return normalized


def _parse_timeout_seconds(duration: str) -> float:
    s = duration.strip().lower()
    if s.endswith("ms"):
        return max(1.0, float(s[:-2]) / 1000.0)
    if s.endswith("s"):
        return max(1.0, float(s[:-1]))
    if s.endswith("m"):
        return max(1.0, float(s[:-1]) * 60.0)
    if s.endswith("h"):
        return max(1.0, float(s[:-1]) * 3600.0)
    return max(1.0, float(s))


def run_agy_batch(
    batch: list[dict[str, Any]],
    *,
    model: str,
    rubric_text: str,
    agy_bin: str = "agy",
    print_timeout: str = "300s",
    runner: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], float]:
    """Invoke `agy` on one batch from an empty temp dir; return (valid_labels, failed_scenarios, elapsed_s)."""
    prompt = build_prompt(rubric_text, batch)
    schema_str = json.dumps(BATCH_LABEL_SCHEMA, separators=(",", ":"))
    cmd = [
        agy_bin,
        "--print",
        prompt,
        "--model",
        model,
        "--output-format",
        "json",
        "--json-schema",
        schema_str,
        "--sandbox",
        "--mode",
        "plan",
        "--print-timeout",
        print_timeout,
    ]
    sub_timeout = _parse_timeout_seconds(print_timeout) + 30.0

    t0 = time.monotonic()
    with tempfile.TemporaryDirectory(prefix="pip_annotate_") as tmpdir:
        proc = runner(
            cmd,
            cwd=tmpdir,
            capture_output=True,
            text=True,
            stdin=subprocess.DEVNULL,
            timeout=sub_timeout,
            check=False,
        )
    elapsed = time.monotonic() - t0

    raw_labels = parse_agy_output(proc.stdout or "", proc.stderr or "", proc.returncode)
    by_id: dict[str, Any] = {}
    for item in raw_labels:
        if isinstance(item, dict) and isinstance(item.get("id"), str):
            by_id.setdefault(item["id"], item)

    valid_labels: list[dict[str, Any]] = []
    failed_scenarios: list[dict[str, Any]] = []
    for sc in batch:
        raw = by_id.get(sc["id"])
        if raw is None:
            failed_scenarios.append(sc)
            continue
        try:
            clean = normalize_and_validate_label(sc, raw)
        except ValueError:
            failed_scenarios.append(sc)
        else:
            valid_labels.append(clean)

    return valid_labels, failed_scenarios, elapsed


def _chunk(items: list[Any], size: int) -> list[list[Any]]:
    return [items[i : i + size] for i in range(0, len(items), size)]


def _load_existing_ids(out_path: Path) -> set[str]:
    if not out_path.exists():
        return set()
    rows = read_jsonl(out_path)
    return {row["id"] for row in rows if isinstance(row.get("id"), str)}


def annotate_dataset(
    *,
    model: str,
    in_path: Path,
    out_path: Path,
    batch_size: int = 20,
    limit: int | None = None,
    jobs: int = 2,
    rubric_path: Path | None = None,
    agy_bin: str = "agy",
    print_timeout: str = "300s",
    runner: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
) -> int:
    """Run batch annotation with incremental append, resume, one retry pass, and quota handling."""
    if batch_size <= 0:
        raise ValueError(f"batch_size must be > 0, got {batch_size}")
    if jobs <= 0:
        raise ValueError(f"jobs must be > 0, got {jobs}")

    rubric_file = rubric_path or Path(__file__).with_name("RUBRIC.md")
    rubric_text = rubric_file.read_text(encoding="utf-8")

    scenarios = read_jsonl(in_path)
    if limit is not None:
        scenarios = scenarios[:limit]
    for sc in scenarios:
        validate(sc)

    done_ids = _load_existing_ids(out_path)
    resumed_count = sum(1 for sc in scenarios if sc["id"] in done_ids)
    pending = [sc for sc in scenarios if sc["id"] not in done_ids]

    if not pending:
        print(f"Done: {resumed_count} labels already present in {out_path}; 0 batches run; 0 failures.")
        return 0

    write_lock = threading.Lock()
    stop_event = threading.Event()
    quota_error_holder: list[str] = []

    written_new = 0
    batch_durations: list[float] = []
    batch_counter = 0

    def run_pass(items: list[dict[str, Any]], pass_name: str) -> list[dict[str, Any]]:
        nonlocal written_new, batch_counter
        batches = _chunk(items, batch_size)
        failed: list[dict[str, Any]] = []

        def worker(b: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]], float]:
            if stop_event.is_set():
                return [], [], 0.0
            return run_agy_batch(
                b,
                model=model,
                rubric_text=rubric_text,
                agy_bin=agy_bin,
                print_timeout=print_timeout,
                runner=runner,
            )

        with ThreadPoolExecutor(max_workers=jobs) as pool:
            futures: dict[Future[tuple[list[dict[str, Any]], list[dict[str, Any]], float]], list[dict[str, Any]]] = {}
            next_idx = 0

            def submit_more() -> None:
                nonlocal next_idx
                while not stop_event.is_set() and len(futures) < jobs and next_idx < len(batches):
                    b = batches[next_idx]
                    next_idx += 1
                    futures[pool.submit(worker, b)] = b

            submit_more()
            while futures:
                done_future = next(as_completed(list(futures.keys())))
                batch_in = futures.pop(done_future)
                try:
                    valid_labels, batch_failed, elapsed = done_future.result()
                except QuotaExceededError as exc:
                    stop_event.set()
                    if not quota_error_holder:
                        quota_error_holder.append(str(exc))
                    continue
                except Exception as exc:
                    # Non-quota batch failure: schedule all scenarios in batch for retry / failure.
                    failed.extend(batch_in)
                    print(
                        f"[{pass_name}] batch error ({len(batch_in)} scenarios failed): {exc}",
                        file=sys.stderr,
                    )
                    submit_more()
                    continue

                if stop_event.is_set() and not valid_labels and not batch_failed:
                    continue

                with write_lock:
                    to_write = [lbl for lbl in valid_labels if lbl["id"] not in done_ids]
                    if to_write:
                        append_jsonl(out_path, to_write)
                        for lbl in to_write:
                            done_ids.add(lbl["id"])
                        written_new += len(to_write)
                    batch_counter += 1
                    batch_durations.append(elapsed)
                    print(
                        f"[{pass_name}] batch {batch_counter}: +{len(to_write)} ok, "
                        f"{len(batch_failed)} failed ({elapsed:.2f}s)"
                    )

                failed.extend(batch_failed)
                submit_more()

        return failed

    def _report_quota_stop() -> int:
        total_now = resumed_count + written_new
        raw_reason = quota_error_holder[0] if quota_error_holder else "quota exhausted or rate-limited"
        reason = " ".join(raw_reason.splitlines()).strip()[:180]
        print(
            f"Stopped due to quota/rate limit ({reason}); saved {total_now} labels to {out_path}.",
            file=sys.stderr,
        )
        return QUOTA_EXIT_CODE

    retry_pool = run_pass(pending, "pass1")
    if stop_event.is_set():
        return _report_quota_stop()

    final_failures: list[dict[str, Any]] = []
    if retry_pool:
        final_failures = run_pass(retry_pool, "retry")
        if stop_event.is_set():
            return _report_quota_stop()

    avg_s = (sum(batch_durations) / len(batch_durations)) if batch_durations else 0.0
    total_done = resumed_count + written_new
    print(
        f"Annotated {total_done}/{len(scenarios)} scenarios "
        f"(+{written_new} new, {resumed_count} resumed) | "
        f"{avg_s:.2f}s/batch across {len(batch_durations)} batches | "
        f"failures: {len(final_failures)}"
    )
    if final_failures:
        sample_ids = ", ".join(sc["id"] for sc in final_failures[:10])
        suffix = "..." if len(final_failures) > 10 else ""
        print(f"Failed scenario IDs: {sample_ids}{suffix}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Annotate PIP emotion scenarios via `agy` CLI.")
    parser.add_argument("--model", required=True, help="Model ID passed to `agy --model`")
    parser.add_argument("--in", dest="in_path", required=True, type=Path, help="Input scenarios JSONL")
    parser.add_argument("--out", dest="out_path", required=True, type=Path, help="Output labels JSONL")
    parser.add_argument("--batch", type=int, default=20, help="Scenarios per batch (default: 20)")
    parser.add_argument("--limit", type=int, default=None, help="Optional cap on total input scenarios")
    parser.add_argument("--jobs", type=int, default=2, help="Concurrent agy subprocesses (default: 2)")
    parser.add_argument("--timeout", default="300s", help="Per-batch --print-timeout (default: 300s)")
    parser.add_argument("--agy-bin", default="agy", help="Path to agy executable (default: agy)")
    parser.add_argument(
        "--rubric",
        type=Path,
        default=Path(__file__).with_name("RUBRIC.md"),
        help="Path to RUBRIC.md",
    )
    args = parser.parse_args(argv)

    return annotate_dataset(
        model=args.model,
        in_path=args.in_path,
        out_path=args.out_path,
        batch_size=args.batch,
        limit=args.limit,
        jobs=args.jobs,
        rubric_path=args.rubric,
        agy_bin=args.agy_bin,
        print_timeout=args.timeout,
    )


if __name__ == "__main__":
    sys.exit(main())
