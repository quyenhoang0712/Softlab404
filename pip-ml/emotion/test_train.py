"""Unit tests for features.py, fake_labels.py, and train.py."""

from __future__ import annotations

import json
import math
from pathlib import Path
import sys
import unittest

_HERE = Path(__file__).resolve().parent
if str(_HERE) not in sys.path:
    sys.path.insert(0, str(_HERE))

import common  # noqa: E402
import fake_labels  # noqa: E402
import features  # noqa: E402

try:
    import numpy as np
    import torch
    import train

    _HAS_ML_DEPS = True
except ImportError:  # pragma: no cover - fallback when run outside torch/numpy venv
    np = None  # type: ignore[assignment]
    torch = None  # type: ignore[assignment]
    train = None  # type: ignore[assignment]
    _HAS_ML_DEPS = False


def _sample_scenario() -> dict:
    return {
        "id": "s_hand_01",
        "family": "test_hand",
        "start": {"energy": 0.6, "familiarity": 0.4, "hour": 23.9},
        "steps": [
            {"t": 0.0, "e": "room_enter"},
            {"t": 10.0, "e": "prop_play"},
            {"t": 70.0, "e": "rest"},
            {"t": 190.0, "e": "wake"},
        ],
        "ask": [30.0, 130.0, 250.0],
    }


class TestFeaturesHandComputed(unittest.TestCase):
    def test_hand_computed_step_and_ask_vectors(self) -> None:
        sc = _sample_scenario()
        raw = features.scenario_features_raw(sc)

        self.assertEqual(len(raw["step_x"]), 4)
        self.assertEqual(len(raw["ask_x"]), 3)
        self.assertEqual(raw["ask_after_step"], [1, 2, 3])

        for vec in raw["step_x"] + raw["ask_x"]:
            self.assertEqual(len(vec), 49)

        # Step 0: t=0.0, room_enter, dt=0.0, energy=0.6, asleep=0, fam=0.4, hour=23.9
        v0 = raw["step_x"][0]
        self.assertEqual(sum(v0[:42]), 1.0)
        self.assertEqual(v0[common.K.index("room_enter")], 1.0)
        self.assertAlmostEqual(v0[42], 0.0, places=6)
        self.assertAlmostEqual(v0[43], 0.0, places=6)
        self.assertAlmostEqual(v0[44], 0.6, places=6)
        self.assertEqual(v0[45], 0.0)
        self.assertAlmostEqual(v0[46], 0.4, places=6)
        ang0 = 2.0 * math.pi * 23.9 / 24.0
        self.assertAlmostEqual(v0[47], math.sin(ang0), places=6)
        self.assertAlmostEqual(v0[48], math.cos(ang0), places=6)

        # Ask 0: t=30.0 (20s after prop_play at t=10.0)
        # Energy: 0.6 - 10s idle (0.005*10/60) - 20s play (0.03*20/60)
        expected_e_30 = 0.6 - (0.005 * 10.0 / 60.0) - (0.03 * 20.0 / 60.0)
        a0 = raw["ask_x"][0]
        self.assertEqual(sum(a0[:42]), 1.0)
        self.assertEqual(a0[features.QUERY_IDX], 1.0)
        self.assertAlmostEqual(a0[42], math.log1p(20.0) / 8.0, places=6)
        self.assertAlmostEqual(a0[43], math.log1p(30.0) / 8.0, places=6)
        self.assertAlmostEqual(a0[44], expected_e_30, places=6)
        self.assertEqual(a0[45], 0.0)
        self.assertAlmostEqual(a0[46], 0.4, places=6)
        hr_30 = (23.9 + 30.0 / 3600.0) % 24.0
        self.assertAlmostEqual(a0[47], math.sin(2.0 * math.pi * hr_30 / 24.0), places=6)
        self.assertAlmostEqual(a0[48], math.cos(2.0 * math.pi * hr_30 / 24.0), places=6)

        # Ask 1: t=130.0 (60s after rest at t=70.0 -> asleep=1.0, charging +10%/min)
        # Energy at 70: 0.6 - 10s idle - 40s play (10..50) - 20s idle (50..70)
        # Energy at 130: e_70 + 60s rest (+0.10)
        expected_e_130 = (
            0.6
            - (0.005 * 10.0 / 60.0)
            - (0.03 * 40.0 / 60.0)
            - (0.005 * 20.0 / 60.0)
            + 0.10
        )
        a1 = raw["ask_x"][1]
        self.assertEqual(a1[features.QUERY_IDX], 1.0)
        self.assertAlmostEqual(a1[42], math.log1p(60.0) / 8.0, places=6)
        self.assertAlmostEqual(a1[43], math.log1p(130.0) / 8.0, places=6)
        self.assertAlmostEqual(a1[44], expected_e_130, places=6)
        self.assertEqual(a1[45], 1.0)

        # Ask 2: t=250.0 (60s after wake at t=190.0 -> awake, crosses midnight hour wrap)
        # Wait: 23.9 + 250/3600 = 23.969444 (still < 24); verify exact wrap at 600s too
        a2 = raw["ask_x"][2]
        self.assertEqual(a2[45], 0.0)
        self.assertAlmostEqual(a2[44], common.energy_at(sc, 250.0), places=6)
        self.assertAlmostEqual(features.hour_at(23.9, 600.0), (23.9 + 600.0 / 3600.0) % 24.0, places=6)
        self.assertLess(features.hour_at(23.9, 600.0), 1.0)

    def test_ask_equal_to_step_timestamp(self) -> None:
        sc = {
            "id": "s_eq",
            "family": "test_eq",
            "start": {"energy": 0.8, "familiarity": 0.5, "hour": 12.0},
            "steps": [{"t": 0.0, "e": "room_enter"}, {"t": 15.0, "e": "head_pat"}],
            "ask": [15.0, 25.0],
        }
        raw = features.scenario_features_raw(sc)
        self.assertEqual(raw["ask_after_step"], [1, 1])
        self.assertAlmostEqual(raw["ask_x"][0][42], 0.0, places=6)
        self.assertAlmostEqual(raw["ask_x"][1][42], math.log1p(10.0) / 8.0, places=6)

    def test_fake_labels_deterministic_and_valid(self) -> None:
        sc = _sample_scenario()
        common.validate(sc)
        l1 = fake_labels.label_scenario(sc, annotator_seed=42)
        l2 = fake_labels.label_scenario(sc, annotator_seed=42)
        self.assertEqual(l1, l2)
        common.validate_label(sc, l1)


@unittest.skipUnless(_HAS_ML_DEPS, "torch and numpy are required for training tests")
class TestTrainPipeline(unittest.TestCase):
    def setUp(self) -> None:
        torch.set_num_threads(2)
        torch.manual_seed(123)

    def test_numpy_features_match_hand_computed(self) -> None:
        sc = _sample_scenario()
        sf = features.scenario_features(sc)
        raw = features.scenario_features_raw(sc)
        self.assertEqual(sf.step_x.shape, (4, 49))
        self.assertEqual(sf.ask_x.shape, (3, 49))
        self.assertEqual(sf.step_x.dtype, np.float32)
        np.testing.assert_allclose(sf.step_x, np.asarray(raw["step_x"], dtype=np.float32), atol=1e-6)
        np.testing.assert_allclose(sf.ask_x, np.asarray(raw["ask_x"], dtype=np.float32), atol=1e-6)

    def test_peek_purity_float_and_quantized(self) -> None:
        base_steps = [
            {"t": 0.0, "e": "room_enter"},
            {"t": 10.0, "e": "poke_spam"},
            {"t": 40.0, "e": "say_sorry"},
            {"t": 90.0, "e": "head_pat"},
        ]
        sc_few = {
            "id": "s_few",
            "family": "grudge",
            "start": {"energy": 0.7, "familiarity": 0.5, "hour": 14.0},
            "steps": base_steps,
            "ask": [50.0, 120.0],
        }
        sc_many = {
            "id": "s_many",
            "family": "grudge",
            "start": {"energy": 0.7, "familiarity": 0.5, "hour": 14.0},
            "steps": base_steps,
            "ask": [5.0, 15.0, 25.0, 50.0, 60.0, 80.0, 100.0, 120.0],
        }

        model = train.PipEmotionGRU(hidden_size=16, dropout=0.0)
        model.eval()

        f_few = features.scenario_features(sc_few)
        f_many = features.scenario_features(sc_many)

        p1, v1, a1 = model.predict_scenario(f_few)
        p2, v2, a2 = model.predict_scenario(f_many)

        # Indices 3 (t=50.0) and 7 (t=120.0) in sc_many must match indices 0 and 1 in sc_few
        np.testing.assert_allclose(p1[0], p2[3], atol=1e-6)
        np.testing.assert_allclose(p1[1], p2[7], atol=1e-6)
        self.assertAlmostEqual(float(v1[0]), float(v2[3]), places=6)
        self.assertAlmostEqual(float(v1[1]), float(v2[7]), places=6)
        self.assertAlmostEqual(float(a1[0]), float(a2[3]), places=6)
        self.assertAlmostEqual(float(a1[1]), float(a2[7]), places=6)

        # Same check on the exported quantised NumPy network
        exported = train.export_model_dict(model, trained_on="test", training_summary={})
        qw = train.load_quantized_weights(exported)
        qp1, qv1, qa1 = train.run_quantized_scenario(qw, f_few)
        qp2, qv2, qa2 = train.run_quantized_scenario(qw, f_many)
        np.testing.assert_allclose(qp1[0], qp2[3], atol=1e-6)
        np.testing.assert_allclose(qp1[1], qp2[7], atol=1e-6)
        self.assertAlmostEqual(float(qv1[0]), float(qv2[3]), places=6)
        self.assertAlmostEqual(float(qa1[1]), float(qa2[7]), places=6)

    def test_export_reimport_and_parity(self) -> None:
        model = train.PipEmotionGRU(hidden_size=32, dropout=0.0)
        model.eval()
        exported = train.export_model_dict(
            model,
            trained_on="fake-unit-test",
            training_summary={"note": "unit-test"},
        )
        encoded = json.dumps(exported, separators=(",", ":"))
        self.assertLess(len(encoded.encode("utf-8")), train.MAX_MODEL_JSON_BYTES)

        reloaded = json.loads(encoded)
        qw = train.load_quantized_weights(reloaded)

        # Load dequantised weights back into a PyTorch PipEmotionGRU and check exact agreement
        deq_model = train.PipEmotionGRU(hidden_size=32, dropout=0.0)
        with torch.no_grad():
            deq_model.gru.weight_ih_l0.copy_(torch.from_numpy(qw.w_ih))
            deq_model.gru.weight_hh_l0.copy_(torch.from_numpy(qw.w_hh))
            deq_model.gru.bias_ih_l0.copy_(torch.from_numpy(qw.b_ih))
            deq_model.gru.bias_hh_l0.copy_(torch.from_numpy(qw.b_hh))
            deq_model.head.weight.copy_(torch.from_numpy(qw.w_head))
            deq_model.head.bias.copy_(torch.from_numpy(qw.b_head))
        # `fade_shift` is the same zero start in both models, so the rates already agree
        np.testing.assert_allclose(deq_model.fade_rates().detach().numpy(), qw.fade, rtol=1e-6)
        deq_model.eval()

        sf = features.scenario_features(_sample_scenario())
        pt_p, pt_v, pt_a = deq_model.predict_scenario(sf)
        np_p, np_v, np_a = train.run_quantized_scenario(qw, sf)
        np.testing.assert_allclose(np_p, pt_p, atol=1e-5)
        np.testing.assert_allclose(np_v, pt_v, atol=1e-5)
        np.testing.assert_allclose(np_a, pt_a, atol=1e-5)

        # Original float model should also be close to int8 quantised model
        fl_p, fl_v, fl_a = model.predict_scenario(sf)
        np.testing.assert_allclose(np_p, fl_p, atol=2e-2)
        np.testing.assert_allclose(np_v, fl_v, atol=2e-2)
        np.testing.assert_allclose(np_a, fl_a, atol=2e-2)

    def test_any_memory_fades_within_half_an_hour(self) -> None:
        # By construction, for any weights: a poke spree and a pat leave the same PIP behind once enough time has passed
        torch.manual_seed(3)
        model = train.PipEmotionGRU(hidden_size=32, dropout=0.0)
        with torch.no_grad():
            model.fade_shift.fill_(50.0)  # the slowest fading that training could ever reach
        def after(event: str, wait: float) -> np.ndarray:
            sc = {
                "id": event, "family": "x", "start": {"energy": 0.8, "familiarity": 0.4, "hour": 14.0},
                "steps": [{"t": 0.0, "e": "room_enter"}, {"t": 10.0, "e": event}], "ask": [10.0 + wait],
            }
            return model.predict_scenario(features.scenario_features(sc))[0][0]
        soon = np.abs(after("poke_spam", 2.0) - after("head_pat", 2.0)).max()
        late = np.abs(after("poke_spam", 1790.0) - after("head_pat", 1790.0)).max()
        self.assertGreater(soon, 0.0)
        self.assertLess(late, soon * 0.15)

    def test_annotator_join_jsd_and_deterministic_split(self) -> None:
        scenarios = [
            {
                "id": f"s_{i:03d}",
                "family": f"fam_{i % 3}",
                "start": {"energy": 0.7, "familiarity": 0.5, "hour": 12.0},
                "steps": [{"t": 0.0, "e": "room_enter"}, {"t": 10.0, "e": "head_pat"}],
                "ask": [20.0],
            }
            for i in range(30)
        ]
        # Annotator A and B agree completely on even scenarios, disagree strongly on odd
        la, lb = [], []
        for i, sc in enumerate(scenarios):
            if i % 2 == 0:
                la.append({"id": sc["id"], "at": [{"t": 20.0, "p": [0.9, 0.02, 0.02, 0.02, 0.02, 0.02], "v": 0.8, "a": 0.5}]})
                lb.append({"id": sc["id"], "at": [{"t": 20.0, "p": [0.9, 0.02, 0.02, 0.02, 0.02, 0.02], "v": 0.6, "a": 0.7}]})
            else:
                la.append({"id": sc["id"], "at": [{"t": 20.0, "p": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], "v": 0.9, "a": 0.6}]})
                lb.append({"id": sc["id"], "at": [{"t": 20.0, "p": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], "v": -0.5, "a": 0.6}]})

        joined = train.join_annotations(scenarios, [la, lb])
        self.assertEqual(len(joined), 30)
        # Perfect agreement -> weight == 1.0, averaged v == 0.7, a == 0.6
        self.assertAlmostEqual(float(joined[0].weights[0]), 1.0, places=6)
        self.assertAlmostEqual(float(joined[0].target_v[0]), 0.7, places=6)
        self.assertAlmostEqual(float(joined[0].target_a[0]), 0.6, places=6)
        # Orthogonal disagreement -> JSD == 1.0 -> weight == 0.0
        self.assertAlmostEqual(float(joined[1].weights[0]), 0.0, places=6)

        tr1, va1, te1 = train.split_scenarios(joined)
        tr2, va2, te2 = train.split_scenarios(joined)
        self.assertEqual([x.features.scenario_id for x in tr1], [x.features.scenario_id for x in tr2])
        self.assertEqual([x.features.scenario_id for x in va1], [x.features.scenario_id for x in va2])
        self.assertEqual([x.features.scenario_id for x in te1], [x.features.scenario_id for x in te2])
        self.assertEqual(len(tr1) + len(va1) + len(te1), 30)

    def test_students_learn_the_mean_answer_of_their_teachers(self) -> None:
        scenarios = [
            {"id": "u1", "family": "x", "start": {"energy": 0.8, "familiarity": 0.2, "hour": 10.0}, "steps": [{"t": 0.0, "e": "room_enter"}], "ask": [5.0, 90.0]},
            {"id": "u2", "family": "x", "start": {"energy": 0.3, "familiarity": 0.9, "hour": 23.0}, "steps": [{"t": 1.0, "e": "head_pat"}], "ask": [4.0]},
        ]
        torch.manual_seed(3)
        teachers = [train.PipEmotionGRU(hidden_size=6), train.PipEmotionGRU(hidden_size=6)]
        items = train.distill_from_teachers(teachers, scenarios)

        self.assertEqual([len(item.target_v) for item in items], [2, 1])
        for item in items:
            each = [teacher.predict_scenario(item.features) for teacher in teachers]
            np.testing.assert_allclose(item.target_p, np.mean([e[0] for e in each], axis=0), atol=1e-5)
            np.testing.assert_allclose(item.target_v, np.mean([e[1] for e in each], axis=0), atol=1e-5)
            np.testing.assert_allclose(item.target_a, np.mean([e[2] for e in each], axis=0), atol=1e-5)
            # No labeler answered these, so they say nothing about how well labelers agree.
            self.assertEqual(item.annotator_labels, [])

    def test_overfits_30_synthetic_scenarios(self) -> None:
        # Build 30 diverse synthetic scenarios spanning all 6 emotions
        templates = [
            ("happy", [{"t": 0.0, "e": "room_enter"}, {"t": 5.0, "e": "head_pat"}], [15.0], 0.85, 0.7, 14.0),
            ("sulky", [{"t": 0.0, "e": "room_enter"}, {"t": 5.0, "e": "poke_spam"}], [15.0], 0.8, 0.1, 13.0),
            ("sad", [{"t": 0.0, "e": "room_enter"}, {"t": 5.0, "e": "say_insult"}], [15.0], 0.8, 0.95, 15.0),
            ("excited", [{"t": 0.0, "e": "room_enter"}, {"t": 5.0, "e": "music_play"}, {"t": 10.0, "e": "lesson_pass"}], [18.0], 0.85, 0.6, 16.0),
            ("shy", [{"t": 0.0, "e": "hide_seek"}, {"t": 8.0, "e": "found_hiding"}], [14.0], 0.8, 0.2, 11.0),
            ("sleepy", [{"t": 0.0, "e": "room_enter"}, {"t": 5.0, "e": "rest"}], [40.0], 0.15, 0.5, 23.5),
        ]
        scenarios = []
        labels = []
        for idx in range(30):
            fam, base_steps, base_asks, energy, fam_val, hr = templates[idx % len(templates)]
            shift = (idx // len(templates)) * 1.5
            sc = {
                "id": f"syn_{idx:03d}",
                "family": fam,
                "start": {
                    "energy": round(max(0.05, min(0.95, energy + (idx % 3 - 1) * 0.03)), 3),
                    "familiarity": round(max(0.05, min(0.95, fam_val)), 3),
                    "hour": round((hr + (idx % 5) * 0.2) % 24.0, 2),
                },
                "steps": [{"t": st["t"] + (shift if j > 0 else 0.0), "e": st["e"]} for j, st in enumerate(base_steps)],
                "ask": [a + shift for a in base_asks],
            }
            scenarios.append(sc)
            labels.append(fake_labels.label_scenario(sc, annotator_seed=0, noise_scale=0.0))

        joined = train.join_annotations(scenarios, [labels])
        model, _ = train.train_single_seed(
            joined,
            [],  # no val split: explicitly test overfitting capacity on the 30 scenarios
            hidden_size=32,
            epochs=140,
            batch_size=15,
            lr=1e-2,
            weight_decay=0.0,
            dropout=0.0,
            patience=140,
            seed=7,
            augment=False,
        )
        tp, tv, ta, _ = train.collect_targets(joined)
        pp, pv, pa, _ = train.predict_dataset(model, joined)
        metrics = train.evaluate_predictions(pp, pv, pa, tp, tv, ta)

        self.assertGreaterEqual(metrics["top1"], 0.90, f"Expected >=0.90 top1 on 30 scenarios, got {metrics}")
        self.assertLess(metrics["kl"], 0.15, f"Expected KL < 0.15 on 30 scenarios, got {metrics}")
        self.assertLess(metrics["vMae"], 0.10, f"Expected vMae < 0.10 on 30 scenarios, got {metrics}")
        self.assertLess(metrics["aMae"], 0.10, f"Expected aMae < 0.10 on 30 scenarios, got {metrics}")


if __name__ == "__main__":
    unittest.main()
