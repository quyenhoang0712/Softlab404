#!/usr/bin/env bash
set -euo pipefail

# Reproducible local training pipeline for PIP Terminal Tutor (MacBook M1 8GB, CPU-only)
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VENV_PY="${ROOT_DIR}/pip-ml/tutor/.venv/bin/python"

if [[ ! -x "${VENV_PY}" ]]; then
  echo "[Setup] Creating CPU-only Python venv at pip-ml/tutor/.venv ..."
  python3 -m venv "${ROOT_DIR}/pip-ml/tutor/.venv"
  "${VENV_PY}" -m pip install --quiet -r "${ROOT_DIR}/pip-ml/tutor/requirements.txt"
fi

echo "[1/5] Extracting Softlab Terminal Knowledge Base..."
"${VENV_PY}" "${ROOT_DIR}/pip-ml/tutor/extract_knowledge.py"

echo "[2/5] Generating & validating bilingual dataset (train/val/test group split)..."
"${VENV_PY}" "${ROOT_DIR}/pip-ml/tutor/generate_dataset.py"

echo "[3/5] Training, comparing, evaluating & exporting browser intent model..."
"${VENV_PY}" "${ROOT_DIR}/pip-ml/tutor/train_and_eval.py"

echo "[4/5] Training the follow-up model (sentences that lean on the one before)..."
(cd "${ROOT_DIR}/pip-ml/tutor" && "${VENV_PY}" train_follow_ups.py)

echo "[5/5] Running Node unit tests & Python-vs-Browser inference parity check..."
cd "${ROOT_DIR}/frontend" && npm test
echo "[Done] PIP Terminal Tutor training pipeline complete."
