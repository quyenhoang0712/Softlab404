"""Unit tests for common.py, generate.py, and annotate.py."""

from __future__ import annotations

from collections import Counter
import contextlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

# Allow running via `python3 -m unittest` from either repo root or pip-ml/emotion/.
_HERE = Path(__file__).resolve().parent
if str(_HERE) not in sys.path:
    sys.path.insert(0, str(_HERE))

import annotate  # noqa: E402
import common  # noqa: E402
import generate  # noqa: E402


def _make_scenario(
    *,
    sid: str = "s000001",
    family: str = "test_family",
    energy: float = 0.8,
    familiarity: float = 0.3,
    hour: float = 21.5,
    steps: list[dict] | None = None,
    ask: list[float] | None = None,
) -> dict:
    return {
        "id": sid,
        "family": family,
        "start": {"energy": energy, "familiarity": familiarity, "hour": hour},
        "steps": steps if steps is not None else [{"t": 0, "e": "room_enter"}, {"t": 12.5, "e": "poke_spam"}],
        "ask": ask if ask is not None else [20, 60, 180],
    }


def _valid_label_for(scenario: dict, p: list[float] | None = None, v: float = 0.2, a: float = 0.5) -> dict:
    probs = p if p is not None else [0.5, 0.1, 0.1, 0.1, 0.1, 0.1]
    return {
        "id": scenario["id"],
        "at": [{"t": t, "p": list(probs), "v": v, "a": a} for t in scenario["ask"]],
    }


class TestConstantsAndIO(unittest.TestCase):
    def test_emotion_and_event_constants(self) -> None:
        self.assertEqual(
            common.E,
            ("happy", "sad", "sulky", "excited", "shy", "sleepy"),
        )
        self.assertEqual(len(common.K), 41)
        self.assertEqual(len(set(common.K)), 41)
        self.assertEqual(common.K[0], "click")
        self.assertEqual(common.K[-1], "say_laugh")

    def test_jsonl_roundtrip_and_append(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sub" / "rows.jsonl"
            rows1 = [{"id": "s1", "x": 1}, {"id": "s2", "x": 2}]
            common.write_jsonl(path, rows1)
            self.assertEqual(common.read_jsonl(path), rows1)

            rows2 = [{"id": "s3", "x": 3}]
            common.append_jsonl(path, rows2)
            self.assertEqual(common.read_jsonl(path), rows1 + rows2)


class TestEnergyAndSleep(unittest.TestCase):
    def test_idle_drain(self) -> None:
        sc = _make_scenario(energy=0.8, steps=[{"t": 0, "e": "room_enter"}], ask=[120])
        # 2 minutes idle = -1.0% = -0.01
        self.assertAlmostEqual(common.energy_at(sc, 0), 0.8, places=6)
        self.assertAlmostEqual(common.energy_at(sc, 120), 0.79, places=6)

    def test_play_drain_40s_window_for_all_play_events(self) -> None:
        for ev in ("prop_play", "hide_seek", "mischief_knock", "music_play"):
            with self.subTest(event=ev):
                sc = _make_scenario(
                    energy=0.8,
                    steps=[{"t": 0, "e": "room_enter"}, {"t": 10, "e": ev}],
                    ask=[110],
                )
                # [0, 10]: 10s idle -> -0.005 * 10/60
                # [10, 50]: 40s play -> -0.03 * 40/60 = -0.02
                # [50, 110]: 60s idle -> -0.005
                expected = 0.8 - (0.005 * 10 / 60) - (0.03 * 40 / 60) - 0.005
                self.assertAlmostEqual(common.energy_at(sc, 110), expected, places=6)

    def test_overlapping_play_extends_window(self) -> None:
        sc = _make_scenario(
            energy=0.8,
            steps=[{"t": 0, "e": "prop_play"}, {"t": 20, "e": "music_play"}],
            ask=[120],
        )
        # Play from 0 to 60 (60s -> -0.03), then idle 60 to 120 (60s -> -0.005)
        expected = 0.8 - 0.03 - 0.005
        self.assertAlmostEqual(common.energy_at(sc, 120), expected, places=6)

    def test_rest_charging_and_wake_events(self) -> None:
        sc = _make_scenario(
            energy=0.2,
            steps=[
                {"t": 0, "e": "room_enter"},
                {"t": 60, "e": "rest"},
                {"t": 180, "e": "wake"},
                {"t": 240, "e": "rest"},
                {"t": 300, "e": "head_pat"},
            ],
            ask=[360],
        )
        self.assertFalse(common.asleep_at(sc, 0))
        self.assertFalse(common.asleep_at(sc, 59.9))
        self.assertTrue(common.asleep_at(sc, 60))
        self.assertTrue(common.asleep_at(sc, 150))
        self.assertFalse(common.asleep_at(sc, 180))
        self.assertTrue(common.asleep_at(sc, 240))
        self.assertTrue(common.asleep_at(sc, 299.9))
        self.assertFalse(common.asleep_at(sc, 300))
        self.assertFalse(common.asleep_at(sc, 360))

        # [0, 60]: -0.005 -> 0.195
        # [60, 180]: +0.20 -> 0.395
        # [180, 240]: -0.005 -> 0.390
        # [240, 300]: +0.10 -> 0.490
        # [300, 360]: -0.005 -> 0.485
        self.assertAlmostEqual(common.energy_at(sc, 360), 0.485, places=6)

    def test_rest_cancels_play_and_continuous_clamping(self) -> None:
        # Starts at 0.95, rests 120s (hits cap 1.0 at 30s, stays 1.0), wakes and plays 40s (-0.02 -> 0.98).
        sc = _make_scenario(
            energy=0.95,
            steps=[
                {"t": 0, "e": "prop_play"},
                {"t": 0.5, "e": "rest"},
                {"t": 120.5, "e": "wake"},
                {"t": 121.0, "e": "music_play"},
            ],
            ask=[161.0],
        )
        self.assertAlmostEqual(common.energy_at(sc, 120.5), 1.0, places=6)
        # [120.5, 121.0] idle (-0.005 * 0.5/60), [121.0, 161.0] play (-0.02)
        expected = 1.0 - (0.005 * 0.5 / 60.0) - 0.02
        self.assertAlmostEqual(common.energy_at(sc, 161.0), expected, places=6)

        # Clamping at 0.0 then charging back up
        sc_low = _make_scenario(
            energy=0.01,
            steps=[{"t": 0, "e": "prop_play"}, {"t": 60, "e": "rest"}],
            ask=[120],
        )
        self.assertAlmostEqual(common.energy_at(sc_low, 60), 0.0, places=6)
        self.assertAlmostEqual(common.energy_at(sc_low, 120), 0.10, places=6)


class TestValidation(unittest.TestCase):
    def test_valid_scenario_passes(self) -> None:
        common.validate(_make_scenario())

    def test_invalid_scenarios_raise_value_error(self) -> None:
        # Out-of-range energy
        with self.assertRaises(ValueError):
            common.validate(_make_scenario(energy=1.2))
        # Bool instead of float
        with self.assertRaises(ValueError):
            common.validate(_make_scenario(familiarity=True))  # type: ignore[arg-type]
        # Unknown event
        with self.assertRaises(ValueError):
            common.validate(_make_scenario(steps=[{"t": 0, "e": "dance_party"}], ask=[10]))
        # Non-increasing timestamps
        with self.assertRaises(ValueError):
            common.validate(_make_scenario(steps=[{"t": 10, "e": "click"}, {"t": 10, "e": "hover"}], ask=[20]))
        # Empty / too many asks
        with self.assertRaises(ValueError):
            common.validate(_make_scenario(ask=[]))
        with self.assertRaises(ValueError):
            common.validate(_make_scenario(ask=[10, 20, 30, 40, 50]))
        # Ask not after first step
        with self.assertRaises(ValueError):
            common.validate(_make_scenario(steps=[{"t": 5, "e": "click"}], ask=[5]))
        # Ignored too soon after start/attention
        with self.assertRaises(ValueError):
            common.validate(_make_scenario(steps=[{"t": 0, "e": "room_enter"}, {"t": 109.0, "e": "ignored"}], ask=[120]))
        # Ignored after >= 110s passes (even with autonomous prop_lamp in between)
        common.validate(
            _make_scenario(
                steps=[
                    {"t": 0, "e": "room_enter"},
                    {"t": 40, "e": "prop_lamp"},
                    {"t": 115, "e": "ignored"},
                ],
                ask=[130],
            )
        )
        # Non-waking event while asleep raises
        for bad_ev in ("prop_play", "mischief_knock", "ignored", "rest", "prop_lamp", "music_play", "hide_seek", "mischief_zap"):
            with self.subTest(bad_while_asleep=bad_ev):
                with self.assertRaises(ValueError):
                    common.validate(
                        _make_scenario(
                            steps=[{"t": 0, "e": "rest"}, {"t": 200, "e": bad_ev}],
                            ask=[220],
                        )
                    )
        # Visitor event while asleep wakes PIP and is valid
        common.validate(
            _make_scenario(
                steps=[{"t": 0, "e": "rest"}, {"t": 120, "e": "head_pat"}, {"t": 130, "e": "prop_play"}],
                ask=[150],
            )
        )

    def test_validate_label(self) -> None:
        sc = _make_scenario(ask=[20, 60])
        common.validate_label(sc, _valid_label_for(sc))
        # Sum within 0.02 passes
        common.validate_label(sc, _valid_label_for(sc, p=[0.515, 0.1, 0.1, 0.1, 0.1, 0.1]))
        # Sum off by > 0.02 fails
        with self.assertRaises(ValueError):
            common.validate_label(sc, _valid_label_for(sc, p=[0.55, 0.1, 0.1, 0.1, 0.1, 0.1]))
        # Wrong id fails
        bad = _valid_label_for(sc)
        bad["id"] = "s999999"
        with self.assertRaises(ValueError):
            common.validate_label(sc, bad)
        # Mismatched ask timestamp fails
        bad_t = _valid_label_for(sc)
        bad_t["at"][1]["t"] = 61
        with self.assertRaises(ValueError):
            common.validate_label(sc, bad_t)
        # Out-of-range v or a fails
        with self.assertRaises(ValueError):
            common.validate_label(sc, _valid_label_for(sc, v=-1.1))
        with self.assertRaises(ValueError):
            common.validate_label(sc, _valid_label_for(sc, a=1.05))


class TestGenerator(unittest.TestCase):
    def test_determinism_and_constraints(self) -> None:
        s1 = generate.generate_scenarios(n=500, seed=42)
        s2 = generate.generate_scenarios(n=500, seed=42)
        s3 = generate.generate_scenarios(n=500, seed=99)
        self.assertEqual(s1, s2)
        self.assertNotEqual(s1, s3)
        self.assertEqual(len(s1), 500)

        fams = Counter(sc["family"] for sc in s1)
        self.assertGreaterEqual(len(fams), 24)
        self.assertLessEqual(fams["random_valid"] / len(s1), 0.10)

        sigs = set()
        low_energy = 0
        night = 0
        for sc in s1:
            common.validate(sc)
            self.assertGreaterEqual(len(sc["steps"]), 1)
            self.assertLessEqual(len(sc["steps"]), 25)
            sigs.add(generate._canonical_signature(sc))
            if sc["start"]["energy"] < 0.35:
                low_energy += 1
            h = sc["start"]["hour"]
            if h >= 23.0 or h < 5.0:
                night += 1
        self.assertEqual(len(sigs), len(s1))
        self.assertGreaterEqual(low_energy / len(s1), 0.25)
        self.assertGreaterEqual(night / len(s1), 0.25)

        # Verify friend_vs_stranger pairs exist with identical steps & ask and contrasting familiarity.
        fvs_groups: dict[str, list[dict]] = {}
        for sc in s1:
            if sc["family"] == "friend_vs_stranger":
                key = json.dumps({"steps": sc["steps"], "ask": sc["ask"]}, sort_keys=True)
                fvs_groups.setdefault(key, []).append(sc)
        self.assertTrue(fvs_groups)
        for pair in fvs_groups.values():
            self.assertEqual(len(pair), 2)
            fams_sorted = sorted(x["start"]["familiarity"] for x in pair)
            self.assertLessEqual(fams_sorted[0], 0.15)
            self.assertGreaterEqual(fams_sorted[1], 0.85)

        # Verify delay_sweep groups exist with identical start & steps and exact 5 delay offsets.
        ds_groups: dict[str, list[dict]] = {}
        for sc in s1:
            if sc["family"] == "delay_sweep":
                key = json.dumps({"start": sc["start"], "steps": sc["steps"]}, sort_keys=True)
                ds_groups.setdefault(key, []).append(sc)
        self.assertTrue(ds_groups)
        for grp in ds_groups.values():
            self.assertEqual(len(grp), 5)
            last_t = grp[0]["steps"][-1]["t"]
            offsets = sorted(round(x["ask"][0] - last_t, 1) for x in grp)
            self.assertEqual(offsets, [5.0, 30.0, 90.0, 240.0, 600.0])

    def test_full_4000_event_coverage(self) -> None:
        scenarios = generate.generate_scenarios(n=4000, seed=7)
        self.assertEqual(len(scenarios), 4000)
        ev_scenarios: Counter[str] = Counter({e: 0 for e in common.K})
        for sc in scenarios:
            for e in {st["e"] for st in sc["steps"]}:
                ev_scenarios[e] += 1
        for e in common.K:
            self.assertGreaterEqual(
                ev_scenarios[e],
                250,
                f"Event {e!r} appeared in only {ev_scenarios[e]} scenarios (< 250)",
            )


class TestAnnotate(unittest.TestCase):
    def test_story_formatting_and_prompt(self) -> None:
        sc = _make_scenario(
            sid="s000042",
            energy=0.40,
            familiarity=0.90,
            hour=23.5,
            steps=[
                {"t": 0, "e": "room_enter"},
                {"t": 60, "e": "rest"},
                {"t": 180, "e": "wake"},
            ],
            ask=[120, 200],
        )
        story = annotate.format_scenario_story(sc)
        self.assertIn("23:30", story)
        self.assertIn("0.90 (old friend)", story)
        self.assertIn("asleep (resting/charging)", story)
        self.assertIn("awake", story)
        # At t=120: 0.40 - 0.005 (60s idle) + 0.10 (60s rest) = 49.5%
        self.assertIn("battery 49.5%", story)
        # Never dumps raw scenario JSON keys
        self.assertNotIn('"steps":', story)

        rubric_text = (_HERE / "RUBRIC.md").read_text(encoding="utf-8")
        prompt = annotate.build_prompt(rubric_text, [sc])
        self.assertIn(rubric_text.strip(), prompt)
        self.assertIn("Do NOT use any tools", prompt)
        self.assertIn("do NOT read or inspect any files", prompt)

    def test_parse_agy_output_variants(self) -> None:
        sc = _make_scenario(sid="s000001", ask=[20, 60])
        lbl = _valid_label_for(sc)

        # 1. structured_output envelope
        out1 = json.dumps({"type": "result", "structured_output": {"labels": [lbl]}})
        self.assertEqual(annotate.parse_agy_output(out1, "", 0), [lbl])

        # 2. result as markdown-fenced JSON string
        fenced = "```json\n" + json.dumps({"labels": [lbl]}) + "\n```"
        out2 = json.dumps({"type": "result", "result": fenced})
        self.assertEqual(annotate.parse_agy_output(out2, "", 0), [lbl])

        # 3. noisy leading log line before JSON object
        out3 = "INFO starting session\n" + json.dumps({"labels": [lbl]})
        self.assertEqual(annotate.parse_agy_output(out3, "", 0), [lbl])

    def test_renormalization_tolerance(self) -> None:
        sc = _make_scenario(sid="s000001", ask=[20])
        # Sum = 1.04 (within 0.05) -> renormalized and accepted
        raw_ok = _valid_label_for(sc, p=[0.54, 0.1, 0.1, 0.1, 0.1, 0.1])
        clean = annotate.normalize_and_validate_label(sc, raw_ok)
        self.assertAlmostEqual(sum(clean["at"][0]["p"]), 1.0, places=5)

        # Sum = 1.12 (outside 0.05) -> rejected
        raw_bad = _valid_label_for(sc, p=[0.62, 0.1, 0.1, 0.1, 0.1, 0.1])
        with self.assertRaises(ValueError):
            annotate.normalize_and_validate_label(sc, raw_bad)

    def test_annotate_retry_empty_cwd_and_resume(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            in_path = tmp_path / "scenarios.jsonl"
            out_path = tmp_path / "labels.jsonl"

            scenarios = [
                _make_scenario(sid=f"s{i:06d}", ask=[20, 60])
                for i in range(1, 7)
            ]
            common.write_jsonl(in_path, scenarios)

            # Pre-populate s000001 to verify resume skips it.
            common.write_jsonl(out_path, [_valid_label_for(scenarios[0])])

            attempts_by_id: Counter[str] = Counter()
            seen_cwds: list[Path] = []
            sc_map = {sc["id"]: sc for sc in scenarios}

            def fake_runner(cmd, *, cwd, capture_output, text, stdin, timeout, check):
                cwd_path = Path(cwd)
                seen_cwds.append(cwd_path)
                # Empty temporary directory check
                self.assertEqual(list(cwd_path.iterdir()), [])
                self.assertIn("--print", cmd)
                self.assertIn("--model", cmd)
                self.assertIn("--output-format", cmd)
                self.assertIn("--json-schema", cmd)
                self.assertIn("--sandbox", cmd)
                self.assertIn("--mode", cmd)
                self.assertIn("plan", cmd)
                self.assertIn("--print-timeout", cmd)

                prompt_text = cmd[cmd.index("--print") + 1]
                batch_ids = [sid for sid in sc_map if f"### Scenario {sid}" in prompt_text]
                self.assertNotIn("s000001", batch_ids)  # Resumed, must be skipped!

                labels_out = []
                for sid in batch_ids:
                    attempts_by_id[sid] += 1
                    if sid == "s000002" and attempts_by_id[sid] == 1:
                        # Invalid sum (> 0.05 off) on first attempt -> should retry once and succeed!
                        labels_out.append(_valid_label_for(sc_map[sid], p=[0.9, 0.2, 0.1, 0.1, 0.1, 0.1]))
                    elif sid == "s000003":
                        # Always invalid -> retried once, then reported as failure (not retried a 3rd time)
                        labels_out.append(_valid_label_for(sc_map[sid], v=9.9))
                    elif sid == "s000004":
                        # Slightly off (sum=0.96, within 0.05) -> renormalized and accepted!
                        labels_out.append(_valid_label_for(sc_map[sid], p=[0.46, 0.1, 0.1, 0.1, 0.1, 0.1]))
                    else:
                        labels_out.append(_valid_label_for(sc_map[sid]))

                envelope = {"structured_output": {"labels": labels_out}}
                return subprocess.CompletedProcess(cmd, 0, stdout=json.dumps(envelope), stderr="")

            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = annotate.annotate_dataset(
                    model="fake-model",
                    in_path=in_path,
                    out_path=out_path,
                    batch_size=2,
                    limit=6,
                    jobs=2,
                    runner=fake_runner,
                )

            self.assertEqual(rc, 0)
            self.assertTrue(seen_cwds)
            # s000001 skipped; s000002 tried twice (succeeded on retry); s000003 tried twice (failed both)
            self.assertEqual(attempts_by_id["s000001"], 0)
            self.assertEqual(attempts_by_id["s000002"], 2)
            self.assertEqual(attempts_by_id["s000003"], 2)
            self.assertEqual(attempts_by_id["s000004"], 1)

            saved = common.read_jsonl(out_path)
            saved_ids = [row["id"] for row in saved]
            self.assertEqual(set(saved_ids), {"s000001", "s000002", "s000004", "s000005", "s000006"})
            for row in saved:
                common.validate_label(sc_map[row["id"]], row)

    def test_quota_stop_exit_code_3(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            in_path = tmp_path / "scenarios.jsonl"
            out_path = tmp_path / "labels.jsonl"

            scenarios = [_make_scenario(sid=f"s{i:06d}", ask=[20]) for i in range(1, 7)]
            common.write_jsonl(in_path, scenarios)
            sc_map = {sc["id"]: sc for sc in scenarios}
            call_count = 0

            def quota_runner(cmd, *, cwd, capture_output, text, stdin, timeout, check):
                nonlocal call_count
                call_count += 1
                prompt_text = cmd[cmd.index("--print") + 1]
                batch_ids = [sid for sid in sc_map if f"### Scenario {sid}" in prompt_text]
                if call_count == 1:
                    labels_out = [_valid_label_for(sc_map[sid]) for sid in batch_ids]
                    return subprocess.CompletedProcess(
                        cmd, 0, stdout=json.dumps({"structured_output": {"labels": labels_out}}), stderr=""
                    )
                return subprocess.CompletedProcess(
                    cmd,
                    1,
                    stdout="",
                    stderr="Error 429: RESOURCE_EXHAUSTED - Your quota is used up.\nRetry later.",
                )

            out_buf = io.StringIO()
            err_buf = io.StringIO()
            with contextlib.redirect_stdout(out_buf), contextlib.redirect_stderr(err_buf):
                rc = annotate.annotate_dataset(
                    model="fake-model",
                    in_path=in_path,
                    out_path=out_path,
                    batch_size=2,
                    limit=6,
                    jobs=1,
                    runner=quota_runner,
                )

            self.assertEqual(rc, 3)
            # Should stop after batch 2 without calling batch 3!
            self.assertEqual(call_count, 2)
            # Batch 1's 2 labels must already be persisted on disk.
            saved = common.read_jsonl(out_path)
            self.assertEqual(len(saved), 2)
            # One-line error message on stderr.
            err_lines = [ln for ln in err_buf.getvalue().splitlines() if ln.strip()]
            self.assertEqual(len(err_lines), 1)
            self.assertIn("quota", err_lines[0].lower())


if __name__ == "__main__":
    unittest.main()
