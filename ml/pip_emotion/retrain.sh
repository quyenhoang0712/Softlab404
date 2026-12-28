#!/bin/bash
# Trains PIP's emotion network again from the labels in data/ (about 16 minutes on a MacBook M1, CPU only).
# Usage: retrain.sh [out dir]. Needs numpy and torch. The result is out/model.json and out/parity.json.
set -euo pipefail
cd "$(dirname "$0")"
OUT="${1:-out}"
PY="${PYTHON:-python3}"
mkdir -p "$OUT"

# 8000 fresh visits nobody has labelled, two in five about the moments that are hard to tell apart.
"$PY" generate.py --n 8000 --seed 4242 --out "$OUT/fresh.jsonl"
"$PY" focus.py --n 1600 --seed 991 --out "$OUT/fresh.focus.jsonl"
"$PY" - "$OUT" <<'PY'
import json, sys
out = sys.argv[1]
visits = [json.loads(line) for line in open(f"{out}/fresh.jsonl")][:4800]
visits += [json.loads(line) for line in open(f"{out}/fresh.focus.jsonl")]
with open(f"{out}/unlabeled.jsonl", "w") as f:
    for visit in visits:
        visit["id"] = "u" + visit["id"]
        f.write(json.dumps(visit, separators=(",", ":")) + "\n")
PY
cat data/scenarios.jsonl data/focus.jsonl > "$OUT/scenarios.jsonl"

"$PY" train.py --labels data/labels.gemini.jsonl data/labels.claude.jsonl --scenarios "$OUT/scenarios.jsonl" \
  --unlabeled "$OUT/unlabeled.jsonl" --hidden 32 --out "$OUT"
