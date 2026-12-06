"""Detection Rules over Sudachi's analysis (ADR 0002), against real Sudachi.

These pin the rule format that the rule files (zuihitsu_grading/grammar_rules/)
are written in. Each Grammar Point's own test sentences run in
test_grammar_rules.py.
"""

import pytest

from zuihitsu_grading.rules import DetectionRule, detect_grammar


def rule(*sequences: str) -> DetectionRule:
    return DetectionRule(id="r", level="N5", pattern="test", sequences=tuple(sequences))


def detected(text: str, r: DetectionRule) -> bool:
    return r.id in detect_grammar(text, [r])


TE_SHIMAU = rule("て|で:接続助詞 しまう:動詞", "ちゃう|じゃう:助動詞")


@pytest.mark.parametrize("text", ["財布をなくしてしまった。", "全部食べちゃった。", "飲んじゃいました。"])
def test_a_rule_matches_conjugated_and_contracted_forms(text):
    assert detected(text, TE_SHIMAU)


def test_a_rule_does_not_match_the_same_word_without_its_context():
    # しまう "put away": same lemma, but no て before it.
    assert not detected("本を箱にしまった。", TE_SHIMAU)


def test_a_word_matches_by_surface_dictionary_or_normalized_form():
    assert detected("書いて下さい。", rule("て:接続助詞 ください|下さい"))
    assert detected("読んでいます。", rule("で いる"))  # い -> いる
    assert detected("読んでました。", rule("でる"))  # で -> でる
    assert detected("飲んじゃった。", rule("ちゃう"))  # じゃっ -> normalized ちゃう
    assert not detected("食べた。", rule("食べ:形容詞"))  # right word, wrong part of speech


def test_a_conjugation_form_condition_matches_by_prefix():
    assert detected("食べながら", rule(":動詞;連用形 ながら"))
    assert not detected("食べるながら", rule(":動詞;連用形 ながら"))


def test_alternatives_without_conditions_take_those_of_the_next_alternative():
    r = rule("ない|無い:形容詞")
    assert detected("時間が無い。", r)
    assert not detected("食べない。", r)  # ない here is 助動詞


def test_optional_any_and_end_elements():
    assert detected("見たことがある", rule("た こと が? ある"))
    assert detected("見たことある", rule("た こと が? ある"))
    assert detected("雨だよ。", rule("だ * $"))
    assert not detected("雨だよね。", rule("だ よ $"))


def test_negative_lookahead():
    r = rule("た こと !を")
    assert detected("見たことがある", r)
    assert not detected("見たことを話す", r)


def test_surface_only_match():
    assert detected("知らず", rule("=ず"))
    assert not detected("知りません", rule("=ず"))  # ん has dictionary form ず


def test_reports_only_the_rules_that_match():
    a = DetectionRule(id="a", level="N5", pattern="a", sequences=("たい:助動詞",))
    b = DetectionRule(id="b", level="N5", pattern="b", sequences=("て:接続助詞 から:格助詞",))
    assert detect_grammar("日本へ行きたいです。", [a, b]) == {"a"}
