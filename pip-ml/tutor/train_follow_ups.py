"""
What a short sentence asks for when it leans on the one before: 'bài kế đi', 'ván nữa', 'explain that again'.

A small model of its own, beside the intent model: same features and file format, so the browser runs both with one piece of
code, and training one leaves the other as it was. Learned from follow_ups/train.txt, and as 'own' (stands by itself) from
all of everyday/train.txt. Writes frontend/src/pip/tutor/followModel.json. Graded in the browser's code, by
frontend/scripts/eval-follow-ups.mjs, on sentences that are not learned from.
"""

from __future__ import annotations

import random
import re
from pathlib import Path

import numpy as np
from joblib import Parallel, delayed
from sklearn.model_selection import StratifiedGroupKFold

import train_and_eval as base
from everyday_data import read_train, strip_accents, variants, words

HERE = Path(__file__).resolve().parent / "follow_ups"
OUT = base.ROOT / "frontend" / "src" / "pip" / "tutor" / "followModel.json"
FEATURES = 5000
SEED = 42
# Said around anything, and changing nothing.
BEFORE = ["", "", "", "pip ơi ", "rồi ", "ok ", "giờ ", "thôi ", "pip ", "ê ", "hey ", "ok so ", "well "]
AFTER = ["", "", "", " đi", " nha", " coi", " luôn", " pip", " giùm t", " nào", " đi mà", " please", " now", " then"]
# Nearly all sentences stand by themselves, so they would drown the rest.
OWN_WEIGHT = 0.35


def read() -> list[tuple[str, str]]:
    rows, label = [], None
    for line in (HERE / "train.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        header = re.match(r"\[(\w+)\]", line)
        if header:
            label = header[1]
        else:
            rows.append((label, line))
    return rows


def stand_aside(text: str) -> str:
    """Numbers and names of books as the browser hands them over (takeOut in followUp.ts)."""
    text = re.sub(r"\bai ?20 ?k\b|\bcv\b|\bcomputer vision\b|\bthị giác máy tính\b|\bpython\b", "bbb", text)
    return re.sub(r"\b\d{1,3}\b", "nnn", text)


def dressed(text: str, rng: random.Random) -> list[str]:
    """The sentence with and without the small words people put around it. Vietnamese ones go with Vietnamese."""
    vietnamese = strip_accents(text) != text or not re.search(r"\b(the|it|me|one|that|more|again|to|i|you|no|yes)\b", text)
    before = BEFORE[:9] if vietnamese else BEFORE[:3] + BEFORE[9:]
    after = AFTER[:11] if vietnamese else AFTER[:3] + AFTER[11:]
    return [text, *(f"{rng.choice(before)}{text}{rng.choice(after)}" for _ in range(3))]


def graded() -> set[tuple[str, ...]]:
    lines = (HERE / "test.tsv").read_text(encoding="utf-8").splitlines()
    return {words(line.split("\t")[1]) for line in lines if line.strip() and not line.startswith("#")}


def build():
    rng = random.Random(SEED)
    follow = read()
    held_back = graded()
    leaks = [text for _, text in follow if words(text) in held_back]
    if leaks:
        raise ValueError(f"graded sentences in the training data: {leaks}")
    leaning = {words(t) for label, t in follow if label != "own"}
    # A sentence that could be either, such as 'tiếp đi', is taken as leaning: with nothing before it, this model is not asked.
    # Asking for a book by name comes to the same either way.
    own = [("own", stand_aside(text)) for _, command, text in read_train() if words(text) not in leaning | held_back and command != "pip read"]
    texts, labels, weights, groups = [], [], [], []
    for group, (label, text) in enumerate([*follow, *own]):
        seen = list(dict.fromkeys(v for d in (dressed(text, rng) if group < len(follow) else [text]) for v in variants(d)))
        for v in seen:
            # 'nnn' in chat spelling stays as it is; everything else is as typed.
            texts.append(base.preprocess_text(v))
            labels.append(label)
            weights.append((OWN_WEIGHT if group >= len(follow) else 1.0) / len(seen))
            groups.append(group)
    return texts, np.array(labels), np.array(weights) * 5, np.array(groups)


def main() -> None:
    texts, labels, weights, groups = build()
    print(f"{len(set(groups))} sentences, {len(texts)} with their spellings, {len(set(labels))} kinds")

    def fold(train, test):
        vec = base.make_vectorizer()
        clf = base.make_logistic_regression().fit(vec.fit_transform([texts[i] for i in train]), labels[train], sample_weight=weights[train])
        return list(zip(labels[test], clf.predict(vec.transform([texts[i] for i in test]))))

    folds = StratifiedGroupKFold(5, shuffle=True, random_state=SEED).split(texts, labels, groups)
    right = [pair for pairs in Parallel(n_jobs=4)(delayed(fold)(*f) for f in folds) for pair in pairs]
    for label in sorted(set(labels)):
        mine = [g for l, g in right if l == label]
        print(f"  {label:9} {sum(g == label for g in mine) / len(mine):.0%} of {len(mine)}")

    base.MAX_FEATURES = FEATURES
    vec = base.select_vectorizer(texts, labels, weights)
    clf = base.make_logistic_regression().fit(vec.fit_transform(texts), labels, sample_weight=weights)
    base.BROWSER_MODEL_PATH = OUT
    base.MODEL_VERSION = "pip-follow-v1"
    nothing = {"labels": [], "byIntent": {}, "bias": [], "weightScale": 1, "weights": base.encode_csr_weights([], 1)}
    _, size = base.export_linear_model("logistic_regression", clf, vec, clf.classes_.tolist(), 0.0, {"trainSize": len(set(groups)), "featureCount": len(vec.get_feature_names_out())}, nothing)
    print(f"{OUT.name}: {size} KB")


if __name__ == "__main__":
    main()
