"""Target Item state resolution (ADR 0002, GLOSSARY: Satisfied / Attempted / Missing), and Annotation severity."""

from typing import Literal

TargetItemState = Literal["satisfied", "attempted", "missing"]


def resolve_state(*, detected: bool, judged_correct: bool | None, clear_attempt: bool) -> TargetItemState:
    """
    - Satisfied only if the item was detected *and* the LLM judged it correct.
    - Attempted if detected but not judged correct, or not detected but the LLM
      saw a clear attempt (the only upgrade the LLM may make).
    - Missing otherwise.
    """
    if detected:
        return "satisfied" if judged_correct is True else "attempted"
    return "attempted" if clear_attempt else "missing"


def _is_kana(text: str) -> bool:
    # The hiragana and katakana blocks, small kana and ー included.
    return bool(text) and all("ぁ" <= c <= "ゟ" or "゠" <= c <= "ヿ" for c in text)


def resolve_severity(*, category: str, severity: str, quote: str) -> str:
    """An Annotation's severity in the Grade. Writing a word in kana is never an Error
    (GLOSSARY), so a kanji_spelling Error on an all-kana span becomes a Suggestion."""
    if category == "kanji_spelling" and severity == "error" and _is_kana(quote):
        return "suggestion"
    return severity
