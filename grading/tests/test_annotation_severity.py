"""Annotation severity (GLOSSARY: Error, Suggestion): writing a word in kana is never an Error."""

import pytest

from zuihitsu_grading.resolution import resolve_severity

# (category, severity from the LLM, quoted span) -> severity in the Grade
TABLE = [
    ("kanji_spelling", "error", "りょこう", "suggestion"),  # kana where kanji exists: never an Error
    ("kanji_spelling", "error", "コーヒー", "suggestion"),  # katakana and ー are kana too
    ("kanji_spelling", "error", "旅考", "error"),  # a wrong kanji is still an Error
    ("kanji_spelling", "error", "りょ行", "error"),  # kanji and kana mixed: not kana only
    ("kanji_spelling", "suggestion", "りょこう", "suggestion"),
    ("particle", "error", "を", "error"),  # only kanji_spelling is about kana vs kanji
]


@pytest.mark.parametrize("category,severity,quote,expected", TABLE)
def test_resolves_annotation_severity(category, severity, quote, expected):
    assert resolve_severity(category=category, severity=severity, quote=quote) == expected
