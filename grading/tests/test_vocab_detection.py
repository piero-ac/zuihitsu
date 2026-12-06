"""Vocab Item detection by dictionary form, kana spellings included, against real Sudachi."""

import pytest

from zuihitsu_grading.detection import VocabItem, detect_vocab

RYOKOU = VocabItem(id="ryokou", word="旅行", reading="りょこう")
TABERU = VocabItem(id="taberu", word="食べる", reading="たべる")
SHUKUDAI = VocabItem(id="shukudai", word="宿題", reading="しゅくだい")
KAISHA = VocabItem(id="kaisha", word="会社", reading="かいしゃ")
KAU = VocabItem(id="kau", word="買う", reading="かう")
TAKAI = VocabItem(id="takai", word="高い", reading="たかい")
OKASHI = VocabItem(id="okashi", word="お菓子", reading="おかし")
ISHA = VocabItem(id="isha", word="医者", reading="いしゃ")
ASATTE = VocabItem(id="asatte", word="あさって", reading="あさって", other_forms=("明後日",))


def detected(text: str, item: VocabItem) -> bool:
    return item.id in detect_vocab(text, [item])


def test_detects_a_vocab_item_written_as_its_word():
    assert detected("夏に京都へ旅行しました。", RYOKOU)


@pytest.mark.parametrize("text", ["昨日すしを食べました。", "もう食べた？", "食べなかった。", "食べて寝た。"])
def test_detects_a_verb_in_any_conjugated_form(text):
    assert detected(text, TABERU)


def test_does_not_detect_an_absent_item():
    assert not detected("昨日は家で本を読みました。", RYOKOU)


@pytest.mark.parametrize(
    "text,item",
    [
        ("らいねん、りょこうします。", RYOKOU),
        ("ばんごはんをたべました。", TABERU),
        ("たべなかった。", TABERU),
        # All-hiragana text that Sudachi segments badly (しゅく+だい, か+いしゃ).
        ("きのうはしゅくだいをしました。", SHUKUDAI),
        ("ちちはかいしゃにいきます。", KAISHA),  # ちち|はか|いしゃ: starts inside the token before
        ("まいにちかいしゃへいきます。", KAISHA),  # まいにち|か|いしゃ
        ("ほんをかいました。", KAU),
    ],
)
def test_detects_an_item_written_in_kana(text, item):
    assert detected(text, item)


def test_detects_an_item_by_another_of_its_spellings():
    assert detected("明後日、映画を見ます。", ASATTE)


@pytest.mark.parametrize(
    "text,item",
    [
        ("この本はたかいです。", KAU),  # たかい, not かう
        ("ペンをつかう。", KAU),  # かう inside つかう
        ("はいしゃにいきました。", KAISHA),  # はいしゃ (dentist)
        ("きょうはあたたかいです。", TAKAI),  # たかい inside the one word あたたかい
        ("それはおかしいです。", OKASHI),  # おかし inside the one word おかしい
    ],
)
def test_does_not_detect_a_reading_inside_another_word(text, item):
    assert not detected(text, item)


@pytest.mark.xfail(
    strict=True,
    reason="Sudachi itself segments かいしゃ as か|いしゃ (医者), so the token match fires. "
    "Fixing it needs a kana-word lexicon; the LLM verdict keeps it from being Satisfied.",
)
def test_does_not_detect_a_word_that_sudachi_splits_out_of_a_longer_kana_word():
    assert not detected("まいにちかいしゃへいきます。", ISHA)


def test_reports_only_the_items_present():
    items = [RYOKOU, TABERU, SHUKUDAI]
    assert detect_vocab("りょこうでおいしいものを食べた。", items) == {"ryokou", "taberu"}
