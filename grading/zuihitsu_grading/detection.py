"""Target Item detection over Sudachi's analysis (ADR 0002).

Detection decides only whether an item is *present*; the LLM judges whether
it is used correctly.
"""

from dataclasses import dataclass, field

from sudachipy import SplitMode

from .analysis import tokenizer

# A kana reading this long is also matched across Sudachi's tokens, because
# Sudachi segments all-hiragana text badly (かいしゃ -> か|いしゃ, or はか|いしゃ).
# Shorter readings (かう) would match inside other words (つかう), so they only
# count through a token's dictionary form.
MIN_SUBSTRING_READING = 3


@dataclass(frozen=True)
class VocabItem:
    id: str
    word: str
    reading: str
    other_forms: tuple[str, ...] = field(default=())


def _to_hiragana(text: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in text)


def _lemmas(morphemes) -> set[str]:
    """Dictionary and normalized forms of every word, at long and short split modes."""
    lemmas: set[str] = set()
    for m in morphemes:
        for unit in [m, *m.split(SplitMode.A)]:
            # dictionary_form keeps the Learner's spelling (りょこう);
            # normalized_form gives the standard one (旅行).
            lemmas.add(unit.dictionary_form())
            lemmas.add(unit.normalized_form())
    return lemmas


def _token_spans(morphemes) -> list[tuple[int, int]]:
    """(start, end) code-point offsets of each split-mode C token."""
    return [(m.begin(), m.end()) for m in morphemes]


def _reading_spans_tokens(kana_text: str, reading: str, spans: list[tuple[int, int]]) -> bool:
    """Whether `reading` occurs in the text lined up with Sudachi's tokens.

    It must end at a token boundary and cover at least one whole token, so a
    reading inside one word (たかい in あたたかい) doesn't count. Its start may
    fall inside the token before, because Sudachi often glues a kana word's
    first kana onto what precedes it (ちちは|かいしゃ -> ちち|はか|いしゃ).
    """
    ends = {e for _, e in spans}
    at = kana_text.find(reading)
    while at != -1:
        end = at + len(reading)
        if end in ends and any(at <= s and e <= end for s, e in spans):
            return True
        at = kana_text.find(reading, at + 1)
    return False


def detect_vocab(text: str, items: list[VocabItem]) -> set[str]:
    """Returns the ids of the Vocab Items that appear in `text`, in any conjugated form or spelling."""
    morphemes = tokenizer().tokenize(text)
    lemmas = _lemmas(morphemes)
    spans = _token_spans(morphemes)
    kana_text = _to_hiragana(text)
    found = set()
    for item in items:
        forms = {item.word, item.reading, *item.other_forms}
        if forms & lemmas or (
            len(item.reading) >= MIN_SUBSTRING_READING
            and _reading_spans_tokens(kana_text, item.reading, spans)
        ):
            found.add(item.id)
    return found
