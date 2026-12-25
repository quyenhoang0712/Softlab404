# Model Card — PIP Terminal Tutor Intent Classifier (`pip-intent-v1.1`)

## 1. Model Overview

- **Model Version**: `pip-intent-v1.1`
- **Selected Architecture**: `LogisticRegression(C=4.0, class_weight="balanced", random_state=42)` over TF-IDF word 1–2 grams and char_wb 3–5 grams. Of all n-grams, the 12,000 the classifier leans on most are kept.
- **Command model**: a second logistic regression over the same features picks which of 31 commands answers the question, among those its intent allows. Questions that name their command (explanation, syntax, typo) are answered from the text instead.
- **Runtime**: 100% on-device client-side browser inference (`web/src/pip/tutor/intentClassifier.ts`), no external LLM APIs.
- **Exported Bundle Size**: `910.87 KB` JSON (about 319 kB gzipped; v1.0 was 224 kB), fetched only when a visitor touches PIP or types a `pip` command.
- **Selection Criterion**: **Validation Macro-F1** (`0.8456`), answers below the confidence threshold counted as "unknown", as the browser does. The chosen model is then refitted on train + validation.
- **Dependencies**: `scikit-learn==1.7.2`, `numpy==2.3.5`, `scipy==1.16.3`, `random_seed=42`.

## 2. Intended Use & Scope

- Classifies bilingual English and Vietnamese (with and without diacritics, chat spelling, typos) Softlab Terminal questions into 12 intents: `advanced_usage`, `beginner_tutorial`, `command_explanation`, `command_identification`, `command_syntax`, `contextual_recommendation`, `error_recognition`, `feature_discovery`, `natural_language_request`, `room_navigation`, `typo_correction`, `unknown_unsupported`.
- Pairs with Softlab's Damerau-Levenshtein Command Error Corrector, Bayesian Knowledge Tracing (BKT), and Disjoint LinUCB Adaptive Teaching Engine.
- **Safety invariant**: Never auto-executes commands. Suggestions always require explicit user confirmation.

## 3. Offline Evaluation

### Everyday sentences (the figure nearest to real visitors)

`everyday/test.tsv`: 136 sentences written the way people type, never trained on. Graded in the browser code with `node scripts/eval-everyday.mjs` (in `web/`).

| | v1.0 (templates only) | v1.1 |
| --- | ---: | ---: |
| Intent understood | 54% (73/136) | **89% (121/136)** |
| Right command suggested | 48% (42/88) | **88% (77/88)** |
| Intent, 40 fresh sentences written after training was finished | 40% (16/40) | **90% (36/40)** |
| Command, the same fresh sentences | 28% (7/25) | **92% (23/25)** |

Cross-validated on the everyday *training* sentences the model scores about 77%: those accept one intent each, where the graded ones allow for ambiguous wording. All these sentences were written by one author (Claude), not collected from visitors, so expect real use to score lower. After grading, one rule was changed because of a graded sentence: a single misspelled word (`hlpe`) is corrected again.

### Template split (`train=4351`, `val=793`, `test=387`, no `template_group` overlap)

Validation holds everyday sentences too, which is why it reads lower than the template-only test.

| Model / Baseline | Val Accuracy | Val Macro-F1 | Test Accuracy | Test Macro-F1 | Unknown Rejection Recall |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frequency Baseline | 0.1299 | 0.0192 | 0.1499 | 0.0217 | 0.0000 |
| Rule-based Baseline | 0.3493 | 0.3868 | 0.4832 | 0.5509 | 0.3158 |
| Multinomial Naive Bayes | 0.8033 | 0.7827 | 0.9612 | 0.9610 | 0.9211 |
| **Logistic Regression (Selected)** | 0.8651 | 0.8456 | 0.9871 | 0.9843 | 1.0000 |
| Linear SVM (`LinearSVC`) | 0.8058 | 0.8067 | 0.9897 | 0.9927 | 1.0000 |

The exported browser model scores 0.9871 accuracy and 0.9843 Macro-F1 on the same test split.

## 4. Limitations & Risks

1. **Written, not collected**: the templates and the everyday sentences are both made up. New slang, compound questions and topics neither covers will be misread; the honest next step is grading on what visitors really ask, with their consent.
2. **Closed Softlab vocabulary**: Out-of-scope OS commands and general knowledge queries are rejected (`unknown_unsupported`) via class prediction and `confidenceThreshold = 0.25`, but borderline queries may occasionally misclassify.
3. **Privacy**: No raw user inputs, passwords, or tokens are transmitted off-device or stored in the intent model.

## 5. Retraining Instructions (MacBook M1 8 GB RAM, CPU-only)

```bash
bash ml/pip_tutor/run_pipeline.sh
```
