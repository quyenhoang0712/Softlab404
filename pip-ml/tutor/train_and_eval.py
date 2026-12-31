"""
Phase 3 & Phase 11: Train, Compare, Evaluate & Export PIP Intent Classifier.

Trains and compares:
  - Frequency-based baseline
  - Rule-based keyword baseline
  - Multinomial Naive Bayes (TF-IDF word + char_wb n-grams)
  - Logistic Regression (TF-IDF word + char_wb n-grams)
  - Linear SVM (TF-IDF word + char_wb n-grams)

Selects the winning model strictly on VALIDATION Macro-F1 (never training accuracy),
evaluates finally on two held-out sets, the template TEST split and the hand-written everyday
sentences (everyday/test.tsv, the number closer to real visitors), exports a compact browser-ready
JSON model (`frontend/src/pip/tutor/intentModel.json`), and writes golden parity cases
(`pip-ml/tutor/data/parity_cases.json`) to verify exact Python vs Browser inference.
"""

from __future__ import annotations

import base64
import json
import math
import re
import struct
import time
import unicodedata
from collections import Counter
from pathlib import Path

import numpy as np
import scipy
import sklearn
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import FeatureUnion
from sklearn.svm import LinearSVC

from everyday_data import read_test

SEED = 42
MODEL_VERSION = "pip-intent-v1.2"
# A hand-written sentence and its spellings together weigh this many template sentences.
EVERYDAY_WEIGHT = 3.0
# The n-grams kept are those the classifier leans on most, not the most frequent: those come from the templates.
MAX_FEATURES = 12000
# Weights smaller than this are left out of the browser model; the rest keep two decimals.
PRUNE_BELOW = 0.1
# Below this confidence PIP says it does not understand. Set by cross-validation on the everyday training sentences.
REJECT_BELOW = 0.25
# The same for the command model, which has more classes and matters less in its small weights.
PRUNE_COMMANDS_BELOW = 0.2
# Compact format 2 quantization scales (matches frontend/src/pip/tutor/intentClassifier.ts).
IDF_SCALE = 100
INTENT_WEIGHT_SCALE = 100
COMMAND_WEIGHT_SCALE = 20
# Intents whose command is a word in the question ("what does clear do", "hepl"): the browser reads it there.
COMMAND_IS_NAMED = {"command_explanation", "command_syntax", "typo_correction", "unknown_unsupported"}
# Several commands do the same thing: PIP suggests the one the Terminal teaches.
TAUGHT_COMMAND = {
    "joinroom 01": "join lab", "joinroom workspace": "join lab", "cd workspace": "join lab", "joinroom": "join lab",
    "enter": "join lab", "enterroom": "rooms", "ls": "rooms", "exit": "back",
    "pip learn": "pip stats", "pip predict": "pip suggest", "pip skills": "pip progress",
}
ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = Path(__file__).resolve().parent / "data"
BROWSER_MODEL_PATH = ROOT / "frontend" / "src" / "pip" / "tutor" / "intentModel.json"
EVAL_REPORT_PATH = DATA_DIR / "eval_report.json"
PARITY_PATH = DATA_DIR / "parity_cases.json"


def preprocess_text(text: str) -> str:
    """
    Deterministic preprocessing shared 1:1 between Python and Browser JS.
    Preserves Vietnamese diacritics while normalizing whitespace and case.
    """
    s = unicodedata.normalize("NFC", text).lower().strip()
    s = re.sub(r"\s+", " ", s)
    return s


def load_jsonl(path: Path) -> list[dict]:
    with path.open("r", encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def rule_based_predict(text: str) -> str:
    t = preprocess_text(text)
    if any(k in t for k in ["sudo ", "docker", "git push", "npm ", "weather", "thời tiết", "phở", "bitcoin", "shopee", "youtube"]):
        return "unknown_unsupported"
    if any(k in t for k in ["cú pháp", "cu phap", "syntax", "arguments", "tham số", "parameters", "how to write"]):
        return "command_syntax"
    if any(k in t for k in ["giải thích", "giai thich", "explain", "what does", "làm gì", "meaning of", "describe"]):
        return "command_explanation"
    if any(k in t for k in ["lỗi", "loi", "error", "offline", "not found", "tại sao", "why did", "fail"]):
        return "error_recognition"
    if any(k in t for k in ["nhầm", "typo", "sửa lỗi gõ", "hepl", "joinrom", "neofecth", "histroy", "clera"]):
        return "typo_correction"
    if any(k in t for k in ["bài học", "lesson", "tutorial", "người mới", "new here", "from scratch", "tutor", "practice"]):
        return "beginner_tutorial"
    if any(k in t for k in ["tiếp theo", "tiep theo", "next", "recommend", "gợi ý", "goi y", "suggest"]):
        return "contextual_recommendation"
    if any(k in t for k in ["linucb", "dashboard", "bkt", "mastery", "architecture", "kiến trúc", "thống kê", "ridge"]):
        return "advanced_usage"
    if any(k in t for k in ["phòng", "phong", "room", "workspace", "node 01", "quay lại", "back"]):
        return "room_navigation"
    if any(k in t for k in ["tính năng", "features", "hand tracking", "porsche", "who built", "ai tạo"]):
        return "feature_discovery"
    if any(k in t for k in ["lệnh nào", "lenh nao", "which command", "what command", "dùng lệnh gì"]):
        return "command_identification"
    return "natural_language_request"


def evaluate_predictions(y_true: list[str], y_pred: list[str], labels: list[str]) -> dict:
    per_class_f1 = f1_score(y_true, y_pred, labels=labels, average=None, zero_division=0)
    cm = confusion_matrix(y_true, y_pred, labels=labels)
    unk_idx = labels.index("unknown_unsupported")
    unk_true = sum(1 for y in y_true if y == "unknown_unsupported")
    unk_correct = int(cm[unk_idx][unk_idx])
    unk_rejection_recall = unk_correct / unk_true if unk_true > 0 else 0.0

    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision_macro": round(float(precision_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "recall_macro": round(float(recall_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "unknown_rejection_recall": round(float(unk_rejection_recall), 4),
        "per_class_f1": {lbl: round(float(val), 4) for lbl, val in zip(labels, per_class_f1)},
        "confusion_matrix": cm.tolist(),
    }


def make_vectorizer(words: list[str] | None = None, chars: list[str] | None = None) -> FeatureUnion:
    # Word token regex matches ASCII + Unicode letters/digits including Vietnamese diacritics
    word_vec = TfidfVectorizer(
        analyzer="word",
        token_pattern=r"(?u)\b\w+\b",
        ngram_range=(1, 2),
        sublinear_tf=True,
        vocabulary=words,
        norm="l2",
    )
    char_vec = TfidfVectorizer(
        analyzer="char_wb",
        ngram_range=(3, 5),
        sublinear_tf=True,
        min_df=1 if chars else 2,
        vocabulary=chars,
        norm="l2",
    )
    return FeatureUnion([("word", word_vec), ("char", char_vec)])


def select_vectorizer(texts: list[str], labels: list[str], weights: np.ndarray) -> FeatureUnion:
    """A vectorizer over the MAX_FEATURES n-grams with the largest weight for any intent."""
    vec = make_vectorizer()
    clf = make_logistic_regression().fit(vec.fit_transform(texts), labels, sample_weight=weights)
    keep = set(np.argsort(-np.abs(clf.coef_).max(axis=0), kind="stable")[:MAX_FEATURES].tolist())
    word_v, char_v = vec.transformer_list[0][1], vec.transformer_list[1][1]
    offset = len(word_v.vocabulary_)
    return make_vectorizer(
        sorted(t for t, i in word_v.vocabulary_.items() if i in keep),
        sorted(t for t, i in char_v.vocabulary_.items() if i + offset in keep),
    )


def make_logistic_regression() -> LogisticRegression:
    return LogisticRegression(C=4.0, max_iter=2000, random_state=SEED, class_weight="balanced")


def train_command_model(rows: list[dict], vec: FeatureUnion) -> dict:
    """Which command answers the question, over the intent model's own features. Chosen among those its intent allows."""
    asked = [r for r in rows if r["intent"] not in COMMAND_IS_NAMED]
    commands = [TAUGHT_COMMAND.get(r["target_command"], r["target_command"]) for r in asked]
    clf = make_logistic_regression()
    clf.fit(vec.transform([preprocess_text(r["user_input"]) for r in asked]), commands, sample_weight=sample_weights(asked))
    labels = clf.classes_.tolist()
    return {
        "labels": labels,
        "byIntent": {
            intent: sorted({labels.index(c) for r, c in zip(asked, commands) if r["intent"] == intent})
            for intent in sorted({r["intent"] for r in asked})
        },
        "bias": [round(float(b), 3) for b in clf.intercept_],
        "weightScale": COMMAND_WEIGHT_SCALE,
        "weights": encode_csr_weights(sparse_rows(clf.coef_, PRUNE_COMMANDS_BELOW), COMMAND_WEIGHT_SCALE),
    }


def _push_varint(out: bytearray, n: int) -> None:
    while n >= 0x80:
        out.append((n & 0x7F) | 0x80)
        n >>= 7
    out.append(n)


def _zigzag(n: int) -> int:
    return n * 2 if n >= 0 else (-n) * 2 - 1


def _read_all_varints(b64: str) -> list[int]:
    raw = base64.b64decode(b64)
    out: list[int] = []
    p = 0
    n = len(raw)
    while p < n:
        v = 0
        shift = 0
        while True:
            b = raw[p]
            p += 1
            v |= (b & 0x7F) << shift
            if not (b & 0x80):
                break
            shift += 7
        out.append(v)
    return out


def _unzigzag(z: int) -> int:
    return -((z + 1) >> 1) if (z & 1) else (z >> 1)


def pack_terms(vocab: dict[str, int]) -> str:
    ordered = [""] * len(vocab)
    for term, idx in vocab.items():
        if "\n" in term:
            raise ValueError(f"Newline in vocabulary term: {term!r}")
        ordered[int(idx)] = term
    return "\n".join(ordered)


def pack_idf(idf, scale: int) -> str:
    packed = struct.pack(f"<{len(idf)}H", *(round(float(x) * scale) for x in idf))
    return base64.b64encode(packed).decode("ascii")


def encode_csc_weights(rows: list[dict], n_features: int, scale: int) -> dict[str, str]:
    """Column-major sparse weights: 16-bit class mask per feature + zigzag varint values."""
    if len(rows) > 16:
        raise ValueError(f"CSC 16-bit mask supports at most 16 classes, got {len(rows)}")
    cols: list[list[tuple[int, int]]] = [[] for _ in range(n_features)]
    for c, row in enumerate(rows):
        for idx, val in zip(row["i"], row["v"]):
            q = round(val * scale)
            if q != 0:
                cols[idx].append((c, q))
    masks = []
    vals = bytearray()
    for col in cols:
        mask = 0
        for c, q in col:
            mask |= 1 << c
            _push_varint(vals, _zigzag(q))
        masks.append(mask)
    return {
        "m": base64.b64encode(struct.pack(f"<{n_features}H", *masks)).decode("ascii"),
        "v": base64.b64encode(bytes(vals)).decode("ascii"),
    }


def decode_csc_weights(enc: dict[str, str], n_features: int, n_classes: int, scale: int) -> list[dict]:
    masks = struct.unpack(f"<{n_features}H", base64.b64decode(enc["m"]))
    zv = _read_all_varints(enc["v"])
    rows = [{"i": [], "v": []} for _ in range(n_classes)]
    k = 0
    for f, mask in enumerate(masks):
        c = 0
        while mask:
            if mask & 1:
                rows[c]["i"].append(f)
                rows[c]["v"].append(_unzigzag(zv[k]) / scale)
                k += 1
            mask >>= 1
            c += 1
    return rows


def encode_csr_weights(rows: list[dict], scale: int) -> dict[str, str]:
    """Row-major sparse weights: row lengths + delta-coded indices + zigzag varint values."""
    lens, ib, vb = bytearray(), bytearray(), bytearray()
    for row in rows:
        kept_i: list[int] = []
        kept_v: list[int] = []
        prev = 0
        for idx, val in zip(row["i"], row["v"]):
            q = round(val * scale)
            if q == 0:
                continue
            kept_i.append(idx - prev)
            prev = idx
            kept_v.append(_zigzag(q))
        _push_varint(lens, len(kept_i))
        for d in kept_i:
            _push_varint(ib, d)
        for v in kept_v:
            _push_varint(vb, v)
    return {
        "n": base64.b64encode(bytes(lens)).decode("ascii"),
        "i": base64.b64encode(bytes(ib)).decode("ascii"),
        "v": base64.b64encode(bytes(vb)).decode("ascii"),
    }


def decode_csr_weights(enc: dict[str, str], n_rows: int, scale: int) -> list[dict]:
    lens = _read_all_varints(enc["n"])
    di = _read_all_varints(enc["i"])
    zv = _read_all_varints(enc["v"])
    rows: list[dict] = []
    k = 0
    for r in range(n_rows):
        idx = 0
        ri: list[int] = []
        rv: list[float] = []
        for _ in range(lens[r]):
            idx += di[k]
            ri.append(idx)
            rv.append(_unzigzag(zv[k]) / scale)
            k += 1
        rows.append({"i": ri, "v": rv})
    return rows


def sparse_rows(weights: np.ndarray, prune_below: float) -> list[dict]:
    """Drops near-zero weights and keeps two decimals, for a compact browser bundle."""
    rows = []
    for row in weights:
        kept = np.flatnonzero(np.abs(row) >= prune_below)
        rows.append({"i": kept.tolist(), "v": [round(float(row[i]), 2) for i in kept]})
    return rows


def score_rows(bias: list[float], rows: list[dict], features: dict[int, float]) -> list[float]:
    return [
        b + sum(features.get(i, 0.0) * v for i, v in zip(row["i"], row["v"])) for b, row in zip(bias, rows)
    ]


def sample_weights(rows: list[dict]) -> np.ndarray:
    group_size = Counter(r["template_group"] for r in rows)
    return np.array(
        [EVERYDAY_WEIGHT / group_size[r["template_group"]] if r["source"] == "everyday_v1" else 1.0 for r in rows]
    )


def everyday_scores(predict) -> dict:
    """Share of the hand-written test sentences given one of their accepted intents."""
    rows = read_test()
    right = [predict(preprocess_text(r["user_input"])) in r["intents"] for r in rows]
    per_intent = {}
    for label in sorted({r["intents"][0] for r in rows}):
        of_label = [ok for ok, r in zip(right, rows) if r["intents"][0] == label]
        per_intent[label] = f"{sum(of_label)}/{len(of_label)}"
    return {"accuracy": round(sum(right) / len(right), 4), "size": len(rows), "per_intent": per_intent}


def predict_as_browser(clf, X, threshold: float) -> list[str]:
    """What the browser would answer: softmax over the scores, and 'unknown' below the threshold."""
    scores = clf.predict_joint_log_proba(X) if isinstance(clf, MultinomialNB) else clf.decision_function(X)
    probs = softmax(scores)
    return [
        str(clf.classes_[i]) if p >= threshold else "unknown_unsupported"
        for i, p in zip(probs.argmax(axis=1), probs.max(axis=1))
    ]


def softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=1, keepdims=True)
    exps = np.exp(shifted)
    return exps / np.sum(exps, axis=1, keepdims=True)


def export_linear_model(
    model_name: str,
    clf,
    vec: FeatureUnion,
    labels: list[str],
    threshold: float,
    metadata: dict,
    command_model: dict,
) -> tuple[dict, float]:
    word_v: TfidfVectorizer = vec.transformer_list[0][1]
    char_v: TfidfVectorizer = vec.transformer_list[1][1]

    # Linear decision weights (K x F) and intercept (K,)
    if isinstance(clf, MultinomialNB):
        weights = clf.feature_log_prob_
        bias = clf.class_log_prior_
        score_mode = "log_softmax"
    else:
        weights = clf.coef_
        bias = clf.intercept_
        score_mode = "softmax" if isinstance(clf, LogisticRegression) else "margin"

    n_features = len(word_v.idf_) + len(char_v.idf_)
    payload = {
        "format": 2,
        "modelVersion": MODEL_VERSION,
        "selectedModel": model_name,
        "scoreMode": score_mode,
        "confidenceThreshold": round(float(threshold), 4),
        "labels": labels,
        "preprocessing": {
            "unicodeNormalization": "NFC",
            "lowercase": True,
            "collapseWhitespace": True,
        },
        "wordVectorizer": {
            "ngramRange": [1, 2],
            "sublinearTf": True,
            "terms": pack_terms(word_v.vocabulary_),
            "idfScale": IDF_SCALE,
            "idf": pack_idf(word_v.idf_, IDF_SCALE),
        },
        "charVectorizer": {
            "ngramRange": [3, 5],
            "sublinearTf": True,
            "terms": pack_terms(char_v.vocabulary_),
            "idfScale": IDF_SCALE,
            "idf": pack_idf(char_v.idf_, IDF_SCALE),
        },
        "bias": [round(float(b), 4) for b in bias],
        "weightScale": INTENT_WEIGHT_SCALE,
        "weights": encode_csc_weights(sparse_rows(weights, PRUNE_BELOW), n_features, INTENT_WEIGHT_SCALE),
        "commands": command_model,
        "metadata": metadata,
    }

    BROWSER_MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    BROWSER_MODEL_PATH.write_text(serialized, encoding="utf-8")
    size_kb = round(len(serialized.encode("utf-8")) / 1024, 2)
    return payload, size_kb


def predict_with_exported(payload: dict, text: str) -> dict:
    """Reference Python implementation of exact browser inference over exported JSON."""
    s = preprocess_text(text)
    if payload.get("format") == 2:
        wv_terms = payload["wordVectorizer"]["terms"].split("\n")
        w_vocab = {t: i for i, t in enumerate(wv_terms)}
        w_idf_raw = struct.unpack(f"<{len(wv_terms)}H", base64.b64decode(payload["wordVectorizer"]["idf"]))
        w_idf = [x / payload["wordVectorizer"]["idfScale"] for x in w_idf_raw]
        cv_terms = payload["charVectorizer"]["terms"].split("\n")
        c_vocab = {t: i for i, t in enumerate(cv_terms)}
        c_idf_raw = struct.unpack(f"<{len(cv_terms)}H", base64.b64decode(payload["charVectorizer"]["idf"]))
        c_idf = [x / payload["charVectorizer"]["idfScale"] for x in c_idf_raw]
        intent_weights = decode_csc_weights(payload["weights"], len(w_idf) + len(c_idf), len(payload["labels"]), payload["weightScale"])
        cmd_weights = decode_csr_weights(payload["commands"]["weights"], len(payload["commands"]["labels"]), payload["commands"]["weightScale"])
    else:
        w_vocab = payload["wordVectorizer"]["vocab"]
        w_idf = payload["wordVectorizer"]["idf"]
        c_vocab = payload["charVectorizer"]["vocab"]
        c_idf = payload["charVectorizer"]["idf"]
        intent_weights = payload["weights"]
        cmd_weights = payload["commands"]["weights"]
    w_dim = len(w_idf)

    # Word n-grams
    tokens = re.findall(r"\b\w+\b", s, flags=re.UNICODE)
    w_counts: dict[int, int] = {}
    for i, tok in enumerate(tokens):
        idx = w_vocab.get(tok)
        if idx is not None:
            w_counts[idx] = w_counts.get(idx, 0) + 1
        if i + 1 < len(tokens):
            bg = f"{tok} {tokens[i + 1]}"
            bidx = w_vocab.get(bg)
            if bidx is not None:
                w_counts[bidx] = w_counts.get(bidx, 0) + 1

    w_feats: dict[int, float] = {}
    w_norm_sq = 0.0
    for idx, cnt in w_counts.items():
        val = (1.0 + math.log(cnt)) * w_idf[idx]
        w_feats[idx] = val
        w_norm_sq += val * val
    if w_norm_sq > 0:
        inv_n = 1.0 / math.sqrt(w_norm_sq)
        for idx in w_feats:
            w_feats[idx] *= inv_n

    # Char_wb n-grams
    c_counts: dict[int, int] = {}
    for tok in re.findall(r"\S+", s):
        padded = f" {tok} "
        plen = len(padded)
        for n in range(3, 6):
            if plen < n:
                continue
            for j in range(plen - n + 1):
                gram = padded[j : j + n]
                idx = c_vocab.get(gram)
                if idx is not None:
                    c_counts[idx] = c_counts.get(idx, 0) + 1

    c_feats: dict[int, float] = {}
    c_norm_sq = 0.0
    for idx, cnt in c_counts.items():
        val = (1.0 + math.log(cnt)) * c_idf[idx]
        c_feats[idx] = val
        c_norm_sq += val * val
    if c_norm_sq > 0:
        inv_n = 1.0 / math.sqrt(c_norm_sq)
        for idx in c_feats:
            c_feats[idx] *= inv_n

    # Combined sparse vector
    combined: dict[int, float] = dict(w_feats)
    for idx, val in c_feats.items():
        combined[w_dim + idx] = val

    # Score classes
    logits = score_rows(payload["bias"], intent_weights, combined)
    arr = np.array([logits], dtype=np.float64)
    probs = softmax(arr)[0]
    top_idx = int(np.argmax(probs))
    top_prob = float(probs[top_idx])
    label = payload["labels"][top_idx]
    rejected = False
    if top_prob < payload["confidenceThreshold"]:
        label = "unknown_unsupported"
        rejected = True

    cm = payload["commands"]
    allowed = cm["byIntent"].get(label)
    command = None
    if allowed:
        command_scores = score_rows(cm["bias"], cmd_weights, combined)
        command = cm["labels"][max(allowed, key=lambda i: command_scores[i])]

    return {
        "intent": label,
        "confidence": round(top_prob, 5),
        "rawTopIntent": payload["labels"][top_idx],
        "rejected": rejected,
        "command": command,
    }


def main() -> None:
    train_rows = load_jsonl(DATA_DIR / "train.jsonl")
    val_rows = load_jsonl(DATA_DIR / "val.jsonl")
    test_rows = load_jsonl(DATA_DIR / "test.jsonl")

    X_train_raw = [preprocess_text(r["user_input"]) for r in train_rows]
    y_train = [r["intent"] for r in train_rows]
    X_val_raw = [preprocess_text(r["user_input"]) for r in val_rows]
    y_val = [r["intent"] for r in val_rows]
    X_test_raw = [preprocess_text(r["user_input"]) for r in test_rows]
    y_test = [r["intent"] for r in test_rows]

    labels = sorted(set(y_train))

    w_train = sample_weights(train_rows)
    vec = select_vectorizer(X_train_raw, y_train, w_train)
    X_train = vec.fit_transform(X_train_raw)
    X_val = vec.transform(X_val_raw)
    X_test = vec.transform(X_test_raw)

    # Baselines on validation & test
    most_freq = Counter(y_train).most_common(1)[0][0]
    freq_val = evaluate_predictions(y_val, [most_freq] * len(y_val), labels)
    freq_test = evaluate_predictions(y_test, [most_freq] * len(y_test), labels)

    rule_val = evaluate_predictions(y_val, [rule_based_predict(x) for x in X_val_raw], labels)
    rule_test = evaluate_predictions(y_test, [rule_based_predict(x) for x in X_test_raw], labels)

    # Candidate ML models
    candidates = {
        "multinomial_nb": MultinomialNB(alpha=0.25),
        "logistic_regression": make_logistic_regression(),
        "linear_svm": LinearSVC(
            C=1.2, random_state=SEED, class_weight="balanced", max_iter=3000
        ),
    }

    val_results = {}
    trained_models = {}
    latencies_ms = {}

    for name, clf in candidates.items():
        clf.fit(X_train, y_train, sample_weight=w_train)
        trained_models[name] = clf

        t0 = time.perf_counter()
        y_val_pred = predict_as_browser(clf, X_val, REJECT_BELOW)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        latencies_ms[name] = round(elapsed_ms / max(1, len(y_val)), 4)
        val_results[name] = evaluate_predictions(y_val, y_val_pred, labels)

    # Select winning model strictly on VALIDATION Macro-F1, answers below the threshold counted as the browser does
    best_name = max(val_results.keys(), key=lambda k: val_results[k]["macro_f1"])

    # The choice is made: the final models also learn from the validation sentences. Both test sets stay unseen.
    X_all_raw, y_all, w_all = X_train_raw + X_val_raw, y_train + y_val, sample_weights(train_rows + val_rows)
    vec = select_vectorizer(X_all_raw, y_all, w_all)
    X_train = vec.fit_transform(X_all_raw)
    X_test = vec.transform(X_test_raw)
    for clf in trained_models.values():
        clf.fit(X_train, y_all, sample_weight=w_all)
    best_clf = trained_models[best_name]

    # Final evaluation on held-out TEST set for all 3 models (for comparison table)
    test_results = {}
    for name, clf in trained_models.items():
        y_test_pred = predict_as_browser(clf, X_test, REJECT_BELOW)
        test_results[name] = evaluate_predictions(y_test, y_test_pred, labels)

    metadata = {
        "randomSeed": SEED,
        "datasetVersion": "pip-tutor-dataset-v1.2",
        "trainSize": len(train_rows),
        "valSize": len(val_rows),
        "testSize": len(test_rows),
        "featureCount": int(X_train.shape[1]),
        "selectedBy": "validation_macro_f1",
        "validationMacroF1": val_results[best_name]["macro_f1"],
        "testMacroF1": test_results[best_name]["macro_f1"],
        "testAccuracy": test_results[best_name]["accuracy"],
        "dependencies": {
            "scikit-learn": sklearn.__version__,
            "numpy": np.__version__,
            "scipy": scipy.__version__,
        },
    }

    exported_payload, model_size_kb = export_linear_model(
        best_name, best_clf, vec, labels, REJECT_BELOW, metadata,
        train_command_model(train_rows + val_rows, vec),
    )

    # Evaluate exported browser-quantized model on test set (verifies quantization doesn't degrade F1)
    t_exp = time.perf_counter()
    exported_test_preds = [predict_with_exported(exported_payload, x)["intent"] for x in X_test_raw]
    exported_latency_ms = round(((time.perf_counter() - t_exp) * 1000.0) / max(1, len(X_test_raw)), 4)
    exported_test_eval = evaluate_predictions(y_test, exported_test_preds, labels)

    everyday_eval = everyday_scores(lambda x: predict_with_exported(exported_payload, x)["intent"])
    metadata["everydayAccuracy"] = everyday_eval["accuracy"]
    BROWSER_MODEL_PATH.write_text(json.dumps(exported_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Build golden parity cases for Python vs Browser JS exact verification
    parity_inputs = [
        "help",
        "làm sao vào phòng 01",
        "vao phong 1 nhanh nhat",
        "giải thích lệnh neofetch",
        "what does joinroom do",
        "cú pháp lệnh lang",
        "syntax of pip feedback",
        "joinrom 01",
        "hepl",
        "neofecth",
        "tại sao joinroom 02 báo offline",
        "why did cd personal fail",
        "mình là người mới hướng dẫn mình bắt đầu",
        "start interactive beginner tutorial",
        "mở bảng debug thông minh của pip",
        "inspect linucb weights and feature vector",
        "nên chạy lệnh gì tiếp theo",
        "what should i run next",
        "softlab có những tính năng gì",
        "where is hand tracking and camera vision",
        "giúp mình đổi giao diện sang tiếng Việt",
        "please clear terminal screen",
        "vô phòng 3d kiểu gì vậy",
        "ko biết xài sao hết",
        "sudo rm -rf /",
        "thời tiết hôm nay ở hà nội thế nào",
        "book a flight to tokyo",
        "cảm ơn pip nhiều nha",
    ]
    parity_cases = [
        {"input": txt, "expected": predict_with_exported(exported_payload, txt)}
        for txt in parity_inputs
    ]
    PARITY_PATH.write_text(json.dumps(parity_cases, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    report = {
        "modelVersion": MODEL_VERSION,
        "selectedModel": best_name,
        "modelSizeKB": model_size_kb,
        "exportedInferenceLatencyMs": exported_latency_ms,
        "labels": labels,
        "metadata": metadata,
        "baselines": {
            "frequency_val": freq_val,
            "frequency_test": freq_test,
            "rule_based_val": rule_val,
            "rule_based_test": rule_test,
        },
        "validation": val_results,
        "test": test_results,
        "exportedBrowserModelTest": exported_test_eval,
        "everydayTest": everyday_eval,
        "pythonInferenceLatencyMs": latencies_ms,
    }
    EVAL_REPORT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"[Phase 3] Selected winner on VALIDATION Macro-F1: {best_name} (val F1={val_results[best_name]['macro_f1']}, test F1={test_results[best_name]['macro_f1']}, exported test F1={exported_test_eval['macro_f1']}, size={model_size_kb} KB)")
    print(f"  everyday sentences (everyday/test.tsv, exported model): {everyday_eval['accuracy']:.4f} of {everyday_eval['size']}")
    for k in ["multinomial_nb", "logistic_regression", "linear_svm"]:
        print(
            f"  {k:22s} | val_acc={val_results[k]['accuracy']:.4f} val_F1={val_results[k]['macro_f1']:.4f} "
            f"| test_acc={test_results[k]['accuracy']:.4f} test_F1={test_results[k]['macro_f1']:.4f} "
            f"| unk_rej={test_results[k]['unknown_rejection_recall']:.4f} | lat={latencies_ms[k]:.4f}ms"
        )
    print(f"  {'rule_based_baseline':22s} | val_acc={rule_val['accuracy']:.4f} val_F1={rule_val['macro_f1']:.4f} | test_acc={rule_test['accuracy']:.4f} test_F1={rule_test['macro_f1']:.4f}")
    print(f"  {'frequency_baseline':22s} | val_acc={freq_val['accuracy']:.4f} val_F1={freq_val['macro_f1']:.4f} | test_acc={freq_test['accuracy']:.4f} test_F1={freq_test['macro_f1']:.4f}")


if __name__ == "__main__":
    main()
