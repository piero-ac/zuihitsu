"""The grading service rejects Essays outside the length range, even if the browser check is bypassed."""

import pytest
from fastapi.testclient import TestClient

from zuihitsu_grading.app import create_app


class JudgeThatMustNotBeCalled:
    def judge(self, **_):
        raise AssertionError("an out-of-range Essay must not reach the LLM")


@pytest.mark.parametrize("essay,reason", [("りょこうしました", "too_short"), ("りょこう" * 30, "too_long")])
def test_rejects_an_essay_outside_the_length_range(essay, reason):
    client = TestClient(create_app(JudgeThatMustNotBeCalled(), shared_secret="secret"))
    res = client.post(
        "/grade",
        headers={"authorization": "Bearer secret"},
        json={
            "essay": essay,
            "learnerLevel": "N5",
            "prompt": {
                "minLength": 20,
                "maxLength": 60,
                "targetItems": [{"kind": "vocab", "id": "ryokou", "word": "旅行", "reading": "りょこう"}],
            },
        },
    )
    assert res.status_code == 422
    assert res.json() == {"error": "length_out_of_range", "reason": reason}
