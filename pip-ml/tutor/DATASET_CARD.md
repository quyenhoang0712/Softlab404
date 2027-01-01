# Dataset Card — PIP Terminal Tutor Dataset (`pip-tutor-dataset-v1.2`)

## 1. Provenance & Composition

- **Dataset Version**: `pip-tutor-dataset-v1.2`
- **Source**: `synthetic_template_v1` — generated deterministically (`SEED = 42`) from Softlab's live Command Registry (`frontend/src/shared/config/commandNames.ts`, `frontend/src/room3d/registry.ts`, `frontend/src/pip/commands/pipCommands.ts`) via `pip-ml/tutor/extract_knowledge.py` and `pip-ml/tutor/generate_dataset.py`.
- **Separation from Live Telemetry**: Strictly offline synthetic training data. Never mixed with live user interaction data stored in browser IndexedDB/localStorage.
- **Everyday sentences**: `everyday_v1`, 7,337 samples from the 2,547 hand-written sentences of `everyday/train.txt`, each with unaccented and chat-spelling variants (`everyday_data.py`), including Mac Studio CV, contact, room sleep/wake questions, requests to PIP itself and contrast negatives.
- **Graded sentences**: `everyday/test.tsv` (158 sentences), `everyday/mac_studio_test.tsv` (48 positive Mac Studio sentences + 16 near misses) and `everyday/pip_test.tsv` (76 sentences to PIP) are never trained on; `generate_dataset.py` checks every `everyday/*.tsv` file and stops if any graded sentence turns up in the training data.
- **Follow-ups**: `follow_ups/train.txt`, hand-written sentences under the 16 kinds they belong to, for the separate follow-up model; `dev.tsv` and `test.tsv` are its graded sets (`train_follow_ups.py` stops if a graded sentence is in training).
- **Total Validated Samples**: **9,891** (`en`: 3,064 · `vi`: 6,827).

## 2. Schema

Each JSONL record in `data/dataset_all.jsonl`, `train.jsonl`, `val.jsonl`, and `test.jsonl` contains:
`sample_id`, `language`, `user_input`, `intent`, `target_command`, `context`, `difficulty`, `explanation`, `expected_action`, `source`, `validation_status`, and `template_group` (for leak-free splitting).

## 3. Validation & Quality Checks

- **Raw generated samples**: 9,961
- **Exact duplicates removed**: 70
- **Invalid Softlab commands rejected**: 0 (100% of non-null `target_command` values verified against `terminal_knowledge.json`)
- **Cross-intent near-duplicate conflicts (Jaccard >= 0.90)**: 0
- **Leakage-resistant splitting**: templates are stratified by `template_group` (70/15/15) with strict disjoint-group assertions; everyday sentences go to train or validation (1 in 7) with all their variants. Train 8,071 / val 1,433 / test 387.

## 4. Class Distribution (13 Intents)

| Intent | Samples |
| --- | ---: |
| `natural_language_request` | 3,448 |
| `small_talk` | 1,313 |
| `unknown_unsupported` | 881 |
| `command_identification` | 727 |
| `command_explanation` | 542 |
| `feature_discovery` | 434 |
| `typo_correction` | 416 |
| `room_navigation` | 405 |
| `beginner_tutorial` | 375 |
| `error_recognition` | 364 |
| `advanced_usage` | 338 |
| `contextual_recommendation` | 334 |
| `command_syntax` | 314 |

## 5. Known Limitations

- Templates and hand-written sentences are both made up: they do not capture the full diversity of real users.
- Class counts are imbalanced (314 to 3,448), addressed during training with `class_weight="balanced"` and evaluated via **Macro-F1**.
- As Softlab adds new commands or rooms, re-run `bash pip-ml/tutor/run_pipeline.sh` to keep the Knowledge Base and exported browser model synchronized.
