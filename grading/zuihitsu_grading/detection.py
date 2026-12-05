"""Target Item detection over Sudachi's analysis (ADR 0002).

Detection decides only whether an item is *present*; the LLM judges whether
it is used correctly.
"""

import threading
from dataclasses import dataclass, field
from functools import cache

from sudachipy import Dictionary, SplitMode

# A kana reading this long is matched anywhere in the Essay's kana, because
# Sudachi segments all-hiragana text badly (かいしゃ -> はか|いしゃ). Shorter
# readings (かう) would match inside other words (つかう), so they only count
# through a token's dictionary form.
MIN_SUBSTRING_READING = 3


@dataclass(frozen=True)
class VocabItem:
    id: str
    word: str
    reading: str
    other_forms: tuple[str, ...] = field(default=())


@cache
def _dictionary() -> Dictionary:
    return Dictionary(dict="core")


_local = threading.local()


def _tokenizer():
    # Sudachi tokenizers aren't thread-safe, and the service grades in a threadpool.
    if not hasattr(_local, "tokenizer"):
        _local.tokenizer = _dictionary().tokenizer(mode=SplitMode.C)
    return _local.tokenizer


def _to_hiragana(text: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in text)


def _lemmas(text: str) -> set[str]:
    """Dictionary and normalized forms of every word, at long and short split modes."""
    lemmas: set[str] = set()
    for m in _tokenizer().tokenize(text):
        for unit in [m, *m.split(SplitMode.A)]:
            # dictionary_form keeps the Learner's spelling (りょこう);
            # normalized_form gives the standard one (旅行).
            lemmas.add(unit.dictionary_form())
            lemmas.add(unit.normalized_form())
    return lemmas


def detect_vocab(text: str, items: list[VocabItem]) -> set[str]:
    """Returns the ids of the Vocab Items that appear in `text`, in any conjugated form or spelling."""
    lemmas = _lemmas(text)
    kana_text = _to_hiragana(text)
    found = set()
    for item in items:
        forms = {item.word, item.reading, *item.other_forms}
        if forms & lemmas or (
            len(item.reading) >= MIN_SUBSTRING_READING and item.reading in kana_text
        ):
            found.add(item.id)
    return found
