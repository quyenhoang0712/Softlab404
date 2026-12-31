"""
Everyday sentences for PIP's intent model: hand-written, unlike the templates in generate_dataset.py.

train.txt is learned from, with unaccented and chat-spelling variants added here. test.tsv only grades
the finished model: `check_no_leak` stops the build if a graded sentence is also learned from.
"""

from __future__ import annotations

import re
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent / "everyday"

# How people shorten words in Vietnamese and English chat. The first variant takes the first spelling, the second the last.
CHAT_SPELLING = {
    "không": ["ko", "k", "hok"], "được": ["dc", "đc"], "gì": ["j", "gì z"], "vậy": ["z", "v"], "với": ["vs", "zới"],
    "mình": ["mk", "mik"], "bạn": ["b", "bn"], "phòng": ["phòg", "phog"], "biết": ["bít", "bik"], "rồi": ["r", "rùi"],
    "làm": ["lm", "làm"], "giờ": ["h", "giờ"], "trong": ["trog", "tr"], "nào": ["nèo", "nào z"], "vào": ["vô", "zô"],
    "tiếng": ["tiếg", "tieng"], "thế": ["thía", "thế"], "xóa": ["xoá", "xoa"], "xoá": ["xóa", "xoa"], "giùm": ["dùm", "hộ"],
    "please": ["pls", "plz"], "you": ["u", "ya"], "are": ["r", "are"], "what's": ["whats", "wats"], "what": ["wat", "wut"],
    "how": ["hw", "how"], "the": ["da", "the"], "i'm": ["im", "im"], "want": ["wanna", "want"], "to": ["2", "to"],
}


def strip_accents(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    return "".join(ch for ch in unicodedata.normalize("NFD", text) if unicodedata.category(ch) != "Mn")


def chat_spelling(text: str, take: int) -> str:
    return " ".join(CHAT_SPELLING[w][take] if w in CHAT_SPELLING else w for w in text.split())


def variants(text: str) -> list[str]:
    """The sentence, then the same one as typed in a hurry. No repeats."""
    quick = chat_spelling(text, 0)
    return list(dict.fromkeys([text, strip_accents(text), quick, strip_accents(quick), chat_spelling(text, -1)]))


def read_train() -> list[tuple[str, str | None, str]]:
    """(intent, command, sentence) for every hand-written sentence."""
    rows, label = [], None
    for line in (HERE / "train.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        header = re.fullmatch(r"\[(\w+)\] (.+)", line)
        if header:
            label = (header[1], None if header[2] == "-" else header[2])
        else:
            assert label, f"a sentence before any label: {line}"
            rows.append((*label, line))
    return rows


def read_test(filename: str = "test.tsv") -> list[dict]:
    """The graded sentences. Several intents can be right; the first one is the label for per-intent scores."""
    rows = []
    for line in (HERE / filename).read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.startswith("#"):
            intents, commands, text = line.split("\t")
            rows.append({"intents": intents.split("|"), "commands": commands, "user_input": text})
    return rows


def words(text: str) -> tuple[str, ...]:
    return tuple(re.findall(r"\w+", strip_accents(text.lower())))


def check_no_leak(learned: list[str]) -> None:
    """No graded sentence in any everyday/*.tsv may be learned from, even unaccented, reordered, or in chat spelling."""
    graded = {
        tuple(sorted(words(v))): row["user_input"]
        for tsv in sorted(HERE.glob("*.tsv"))
        for row in read_test(tsv.name)
        for v in variants(row["user_input"])
    }
    leaks = sorted({f"{t!r} is graded as {graded[key]!r}" for t in learned if (key := tuple(sorted(words(t)))) in graded})
    if leaks:
        raise ValueError("graded sentences in the training data:\n  " + "\n  ".join(leaks))
