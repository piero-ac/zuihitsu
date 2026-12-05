"""The service offers and grades only Grammar Points whose rule passes its test sentences."""

import json

import pytest
from fastapi.testclient import TestClient

from zuihitsu_grading.app import create_app
from zuihitsu_grading.llm import ItemJudgement, Judgement, Padding
from zuihitsu_grading.rules import RuleBook

SECRET = "secret"
AUTH = {"authorization": f"Bearer {SECRET}"}

TE_SHIMAU = {
    "id": "te-shimau-chau",
    "pattern": "〜てしまう / 〜ちゃう",
    "rule": {
        "sequences": ["て|で:接続助詞 しまう:動詞", "ちゃう|じゃう:助動詞"],
        "should_match": ["財布をなくしてしまった。", "全部食べちゃった。"],
        "near_misses": ["本を箱にしまった。"],
    },
}
# Matches its own near miss, so it must never be offered.
BROKEN = {
    "id": "shimau-broken",
    "pattern": "〜しまう",
    "rule": {
        "sequences": ["しまう:動詞"],
        "should_match": ["財布をなくしてしまった。", "全部しまった。"],
        "near_misses": ["本を箱にしまった。"],
    },
}
# Curated, but its rule isn't written yet.
NO_RULE = {"id": "te-oku", "pattern": "〜ておく"}


class JudgeAllCorrect:
    def judge(self, *, items, **_):
        return Judgement(
            items={i.id: ItemJudgement(correct=i.detected, clear_attempt=False) for i in items},
            annotations=[],
            overall_feedback="",
            padding=Padding(flagged=False),
        )


@pytest.fixture
def client(tmp_path):
    (tmp_path / "n4.json").write_text(
        json.dumps({"level": "N4", "grammar_points": [TE_SHIMAU, BROKEN, NO_RULE]}, ensure_ascii=False),
        encoding="utf-8",
    )
    return TestClient(create_app(JudgeAllCorrect(), shared_secret=SECRET, rule_book=RuleBook.load(tmp_path)))


def grade(client, essay, item_id):
    return client.post(
        "/grade",
        headers=AUTH,
        json={
            "essay": essay,
            "learnerLevel": "N4",
            "prompt": {
                "minLength": 5,
                "maxLength": 60,
                "targetItems": [
                    {"kind": "grammar", "id": item_id, "pattern": "〜てしまう", "meaning": "", "formation": ""}
                ],
            },
        },
    )


def test_lists_only_grammar_points_whose_rule_passes_its_test_sentences(client):
    res = client.get("/grammar-points", headers=AUTH)
    assert res.status_code == 200
    assert res.json() == {"grammarPoints": [{"id": "te-shimau-chau", "level": "N4"}]}


def test_the_grammar_point_list_needs_the_shared_secret(client):
    assert client.get("/grammar-points").status_code == 401


def test_a_detected_grammar_point_judged_correct_is_satisfied(client):
    res = grade(client, "宿題を家に忘れてしまいました。", "te-shimau-chau")
    assert res.status_code == 200
    assert res.json()["targetItems"] == [{"id": "te-shimau-chau", "state": "satisfied"}]
    assert res.json()["complete"] is True


def test_a_near_miss_leaves_the_grammar_point_missing(client):
    res = grade(client, "母は本を箱にしまいました。", "te-shimau-chau")
    assert res.json()["targetItems"] == [{"id": "te-shimau-chau", "state": "missing"}]
    assert res.json()["complete"] is False


@pytest.mark.parametrize("item_id", ["shimau-broken", "te-oku", "no-such-point"])
def test_refuses_to_grade_a_grammar_point_that_is_not_live(client, item_id):
    res = grade(client, "宿題を家に忘れてしまいました。", item_id)
    assert res.status_code == 422
    assert res.json() == {"error": "unknown_grammar_point", "id": item_id}
