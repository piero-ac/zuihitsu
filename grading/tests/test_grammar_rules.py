"""The gate for offering a Grammar Point (ADR 0002): every Detection Rule in the
rule files must pass all its test sentences against real Sudachi, and the
curated lists must agree with the pinned OpenJLPT snapshot.

The grading service applies the same gate at startup (rules.gate_failures),
so a rule that fails here is never offered or graded, even if this suite
isn't run.
"""

import json
from pathlib import Path

import pytest

from zuihitsu_grading.rules import RULES_DIR, RuleBook, detect_grammar, gate_failures, load_curated

OPENJLPT_GRAMMAR = Path(__file__).parents[2] / "web" / "data" / "openjlpt" / "grammar"

CURATED = load_curated(RULES_DIR)
RULES = [g.rule for g in CURATED if g.rule is not None]


@pytest.mark.parametrize("rule", RULES, ids=[r.id for r in RULES])
def test_each_rule_passes_its_test_sentences(rule):
    assert gate_failures(rule) == []


def test_there_are_live_n5_grammar_points():
    assert len([r for r in RULES if r.level == "N5"]) >= 5


def test_curated_grammar_points_match_the_openjlpt_snapshot():
    for g in CURATED:
        entries = {e["id"]: e for e in json.loads((OPENJLPT_GRAMMAR / f"{g.level.lower()}.json").read_text())}
        assert g.id in entries, f"{g.id} is not an OpenJLPT {g.level} Grammar Point"
        assert g.pattern == entries[g.id]["pattern"], g.id
        assert g.wikibooks in {None, "N5", "N4", "N3", "N2", "N1"}, g.id


def test_each_grammar_point_is_curated_once():
    ids = [g.id for g in CURATED]
    assert len(ids) == len(set(ids))


def test_a_grammar_point_left_out_says_why_and_has_no_rule():
    for g in CURATED:
        if g.not_live is not None:
            assert g.not_live.strip() and g.rule is None, g.id


def test_rules_derived_from_jplens_name_their_source_rule():
    for r in RULES:
        if r.derived_from is not None:
            assert r.derived_from.startswith("jplens:") and len(r.derived_from) > len("jplens:"), r.id


# The seeded E2E fixture puts only 〜ている, 〜てから and 〜たことがある in N5
# Prompts, so the other N5 rules are checked together here, on a whole Essay.
# Uses 〜が好き, 〜前に, もう〜た, 〜ながら and 〜ましょう. 後で is "later", not 〜後で.
MUSIC_ESSAY = (
    "私は音楽が大好きです。毎晩、寝る前にピアノの曲を聞きます。今日はもう宿題をしました。"
    "今から好きな曲を聞きながら、本を読みます。週末は一緒にコンサートへ行きましょう。後で電話します。"
)


def test_the_live_n5_grammar_points_include_the_common_ones():
    n5 = [r for r in RuleBook.load().live.values() if r.level == "N5"]
    assert len(n5) >= 30
    assert {"nagara", "mae-ni", "mou-ta", "ga-suki-ga-kirai", "mashou", "ato-de"} <= {r.id for r in n5}


def test_an_n5_essay_has_each_grammar_point_it_uses_detected_and_no_other():
    live = RuleBook.load().live
    ids = ["ga-suki-ga-kirai", "mae-ni", "mou-ta", "nagara", "mashou", "ato-de"]
    assert detect_grammar(MUSIC_ESSAY, [live[i] for i in ids]) == {
        "ga-suki-ga-kirai",
        "mae-ni",
        "mou-ta",
        "nagara",
        "mashou",
    }
