"""Essay length: the count of kana and kanji only (GLOSSARY: Minimum Length).

The browser counter (web/src/lib/essay-length.ts) uses the same character
ranges; both run shared/length-cases.json. Change them together.
"""

import re
from typing import Literal

# Hiragana (incl. ゝゞ), katakana (incl. ー, excluding ・), katakana phonetic
# extensions, halfwidth katakana, 々〆〇, and CJK ideographs (BMP + extensions).
_COUNTED = re.compile(
    "["
    "ぁ-ゖゝ-ゟ"
    "ァ-ヺー-ヿ"
    "ㇰ-ㇿ"
    "ｦ-ﾟ"
    "々-〇"
    "㐀-䶿一-鿿豈-﫿"
    "\U00020000-\U0003134f"
    "]"
)

LengthCheck = Literal["ok", "too_short", "too_long"]


def count_length(text: str) -> int:
    return len(_COUNTED.findall(text))


def check_length(text: str, minimum: int, maximum: int) -> LengthCheck:
    n = count_length(text)
    if n < minimum:
        return "too_short"
    if n > maximum:
        return "too_long"
    return "ok"
