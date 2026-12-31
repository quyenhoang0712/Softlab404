# Dataset Card — PIP Terminal Tutor Dataset (`pip-tutor-dataset-v1.2`)

## 1. Provenance & Composition

- **Dataset Version**: `pip-tutor-dataset-v1.2`
- **Source**: `synthetic_template_v1` — generated deterministically (`SEED = 42`) from Softlab's live Command Registry (`frontend/src/shared/config/commandNames.ts`, `frontend/src/room3d/registry.ts`, `frontend/src/pip/commands/pipCommands.ts`) via `pip-ml/tutor/extract_knowledge.py` and `pip-ml/tutor/generate_dataset.py`.
- **Separation from Live Telemetry**: Strictly offline synthetic training data. Never mixed with live user interaction data stored in browser IndexedDB/localStorage.
- **Everyday sentences**: `everyday_v1`, 3,377 samples from the 1,181 hand-written sentences of `everyday/train.txt`, each with unaccented and chat-spelling variants (`everyday_data.py`).
- **Graded sentences**: `everyday/test.tsv` is never trained on; `generate_dataset.py` stops if one of its sentences turns up in the data.
- **Total Validated Samples**: **5,931** (`en`: 2,059 · `vi`: 3,872).

## 2. Schema

Each JSONL record in `data/dataset_all.jsonl`, `train.jsonl`, `val.jsonl`, and `test.jsonl` contains:
`sample_id`, `language`, `user_input`, `intent`, `target_command`, `context`, `difficulty`, `explanation`, `expected_action`, `source`, `validation_status`, and `template_group` (for leak-free splitting).

## 3. Validation & Quality Checks

- **Raw generated samples**: 5,972
- **Exact duplicates removed**: 41
- **Invalid Softlab commands rejected**: 0 (100% of non-null `target_command` values verified against `terminal_knowledge.json`)
- **Cross-intent near-duplicate conflicts (Jaccard >= 0.90)**: 0
- **Leakage-resistant splitting**: templates are stratified by `template_group` (70/15/15) with strict disjoint-group assertions; everyday sentences go to train or validation (1 in 7) with all their variants. Train 4,700 / val 844 / test 387.

## 4. Class Distribution (13 Intents)

| Intent | Samples |
| --- | ---: |
| `natural_language_request` | 801 |
| `command_identification` | 714 |
| `unknown_unsupported` | 654 |
| `command_explanation` | 518 |
| `feature_discovery` | 434 |
| `typo_correction` | 416 |
| `small_talk` | 400 |
| `room_navigation` | 385 |
| `error_recognition` | 364 |
| `beginner_tutorial` | 356 |
| `command_syntax` | 314 |
| `advanced_usage` | 310 |
| `contextual_recommendation` | 265 |

## 5. Known Limitations

- Templates and hand-written sentences are both made up: they do not capture the full diversity of real users.
- Class counts are mildly imbalanced (265 to 801), addressed during training with `class_weight="balanced"` and evaluated via **Macro-F1**.
- As Softlab adds new commands or rooms, re-run `bash pip-ml/tutor/run_pipeline.sh` to keep the Knowledge Base and exported browser model synchronized.
