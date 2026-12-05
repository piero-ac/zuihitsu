"""Only the web app can call the grading service: /grade needs the shared secret."""

import pytest
from fastapi.testclient import TestClient

from zuihitsu_grading.app import create_app
from zuihitsu_grading.llm import ItemJudgement, Judgement, Padding

SECRET = "s3cret-shared-with-the-web-app"

REQUEST = {
    "essay": "きのう、ともだちとりょこうしました。とてもたのしかったです。",
    "learnerLevel": "N5",
    "prompt": {
        "minLength": 20,
        "maxLength": 60,
        "targetItems": [{"kind": "vocab", "id": "ryokou", "word": "旅行", "reading": "りょこう"}],
    },
}


class JudgeAllCorrect:
    def judge(self, *, items, **_):
        return Judgement(
            items={i.id: ItemJudgement(correct=True, clear_attempt=False) for i in items},
            annotations=[],
            overall_feedback="Well done.",
            padding=Padding(flagged=False),
        )


class JudgeThatMustNotBeCalled:
    def judge(self, **_):
        raise AssertionError("an unauthenticated request must not reach the LLM")


def test_grades_a_request_that_carries_the_shared_secret():
    client = TestClient(create_app(JudgeAllCorrect(), shared_secret=SECRET))
    res = client.post("/grade", json=REQUEST, headers={"authorization": f"Bearer {SECRET}"})
    assert res.status_code == 200
    assert res.json()["targetItems"] == [{"id": "ryokou", "state": "satisfied"}]
    assert res.json()["complete"] is True


@pytest.mark.parametrize(
    "headers",
    [{}, {"authorization": "Bearer wrong-secret"}, {"authorization": SECRET}, {"x-api-key": SECRET}],
    ids=["no header", "wrong secret", "not bearer", "other header"],
)
def test_rejects_a_request_without_the_shared_secret(headers):
    client = TestClient(create_app(JudgeThatMustNotBeCalled(), shared_secret=SECRET))
    res = client.post("/grade", json=REQUEST, headers=headers)
    assert res.status_code == 401
    assert res.json() == {"error": "unauthorized"}


def test_health_stays_open_for_the_platform_health_check():
    client = TestClient(create_app(JudgeThatMustNotBeCalled(), shared_secret=SECRET))
    assert client.get("/health").status_code == 200


@pytest.mark.parametrize("secret", ["", None])
def test_refuses_to_start_without_a_shared_secret(secret):
    with pytest.raises(ValueError):
        create_app(JudgeThatMustNotBeCalled(), shared_secret=secret)
