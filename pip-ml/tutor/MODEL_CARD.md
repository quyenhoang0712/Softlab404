# Model Card — PIP Terminal Tutor Intent Classifier (`pip-intent-v1.2`)

## 1. Model Overview

- **Model Version**: `pip-intent-v1.2`
- **Selected Architecture**: `LogisticRegression(C=4.0, class_weight="balanced", random_state=42)` over TF-IDF word 1–2 grams and char_wb 3–5 grams. Of all n-grams, the 12,000 the classifier leans on most are kept.
- **Command model**: a second logistic regression over the same features picks which of 45 commands (or small-talk topics, `say:…`, including Mac Studio CV, contact, and room sleep/wake answers) answers the question, among those its intent allows. Questions that name their command (explanation, syntax, typo) are answered from the text instead.
- **Runtime**: 100% on-device client-side browser inference (`frontend/src/pip/tutor/intentClassifier.ts`), no external LLM APIs.
- **Exported Bundle Size**: about 305 kB of JSON, 142 kB as sent (brotli). Weights and idf are packed as whole numbers in base64 (`train_and_eval.py` writes them, `intentClassifier.ts` reads them); against the unpacked model no answer changed on the training and test sentences, fetched only when a visitor touches PIP or types a `pip` command.
- **Selection Criterion**: **Validation Macro-F1** (`0.8378`), answers below the confidence threshold counted as "unknown", as the browser does. The chosen model is then refitted on train + validation.
- **Dependencies**: `scikit-learn==1.7.2`, `numpy==2.3.5`, `scipy==1.16.3`, `random_seed=42`.

## 2. Intended Use & Scope

- Classifies bilingual English and Vietnamese (with and without diacritics, chat spelling, typos) Softlab Terminal questions into 13 intents: `advanced_usage`, `beginner_tutorial`, `command_explanation`, `command_identification`, `command_syntax`, `contextual_recommendation`, `error_recognition`, `feature_discovery`, `natural_language_request`, `room_navigation`, `small_talk`, `typo_correction`, `unknown_unsupported`.
- Pairs with Softlab's Damerau-Levenshtein Command Error Corrector, Bayesian Knowledge Tracing (BKT), and Disjoint LinUCB Adaptive Teaching Engine.
- **Safety invariant**: Never auto-executes commands. Suggestions always require explicit user confirmation.

## 3. Offline Evaluation

### Everyday sentences (the figure nearest to real visitors)

`everyday/test.tsv`: 158 sentences written the way people type, never trained on: 136 questions and, since v1.2, 22 of small talk. Graded in the browser code with `node scripts/eval-everyday.mjs` (in `frontend/`).

| | v1.0 (templates only) | v1.1 (everyday sentences) | v1.2 (+ small talk) | v1.2 (+ Mac Studio) |
| --- | ---: | ---: | ---: | ---: |
| Questions understood | 54% (73/136) | 89% (121/136) | 87.5% (119/136) | 91.2% (124/136) |
| Right command suggested | 48% (42/88) | 88% (77/88) | 84% (74/88) | 89.8% (79/88) |
| Small talk understood | - | - | 86% (19/22) | 81.8% (18/22) |
| Right small-talk topic | - | - | 82% (18/22) | 77.3% (17/22) |

`everyday/mac_studio_test.tsv`: 48 held-out sentences for the Mac Studio topics (`say:cv`, `say:contact`, `say:room_sleep`, `say:room_wake`, 12 each) plus 16 near misses (lights, music, computer vision book, `pip read cv`, PIP's own sleep/wake, unrelated `liên quan`/`github`/`email` phrases), never trained on. Before retraining: 0/48 positive topics, 0/16 near misses wrongly taken. After retraining: **48/48 (100%)** positive topics, **0/16 (0%)** near misses wrongly taken.

Small talk cost a few questions. 40 fresh sentences written after v1.1 was finished: 40% understood by v1.0, 90% by v1.1, 85% by v1.2.

Cross-validated on the everyday *training* sentences the model scores about 77%: those accept one intent each, where the graded ones allow for ambiguous wording. The older sentences were written by Claude and the Mac Studio ones by Antigravity, not collected from visitors, so expect real use to score lower. After grading, one rule was changed because of a graded sentence: a single misspelled word (`hlpe`) is corrected again.

### Template split (`train=5397`, `val=962`, `test=387`, no `template_group` overlap)

Validation holds everyday sentences too, which is why it reads lower than the template-only test.

| Model / Baseline | Val Accuracy | Val Macro-F1 | Test Accuracy | Test Macro-F1 | Unknown Rejection Recall |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frequency Baseline | 0.1372 | 0.0186 | 0.0000 | 0.0000 | 0.0000 |
| Rule-based Baseline | 0.3077 | 0.3501 | 0.4832 | 0.5509 | 0.3158 |
| Multinomial Naive Bayes | 0.8139 | 0.7943 | 0.9483 | 0.9499 | 0.8684 |
| **Logistic Regression (Selected)** | 0.8524 | 0.8378 | 0.9871 | 0.9843 | 1.0000 |
| Linear SVM (`LinearSVC`) | 0.7630 | 0.7822 | 0.9897 | 0.9927 | 1.0000 |

The exported browser model scores 0.9871 accuracy and 0.9843 Macro-F1 on the same test split.

## 4. Limitations & Risks

1. **Written, not collected**: the templates and the everyday sentences are both made up. New slang, compound questions and topics neither covers will be misread; the honest next step is grading on what visitors really ask, with their consent.
2. **Closed Softlab vocabulary**: Out-of-scope OS commands and general knowledge queries are rejected (`unknown_unsupported`) via class prediction and `confidenceThreshold = 0.25`, but borderline queries may occasionally misclassify.
3. **Privacy**: No raw user inputs, passwords, or tokens are transmitted off-device or stored in the intent model.

## 5. Retraining Instructions (MacBook M1 8 GB RAM, CPU-only)

```bash
bash pip-ml/tutor/run_pipeline.sh
```
