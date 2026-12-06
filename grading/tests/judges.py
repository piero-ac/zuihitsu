"""Test doubles for the LLM seam (`Judge` in zuihitsu_grading/llm.py), shared by the service tests."""

from zuihitsu_grading.llm import ItemJudgement, Judgement, Padding


class JudgeDetectedAsCorrect:
    """Judges every detected Target Item correct and sees no clear attempts, like the unscripted stub LLM."""

    def judge(self, *, items, **_):
        return Judgement(
            items={i.id: ItemJudgement(correct=i.detected, clear_attempt=False) for i in items},
            annotations=[],
            overall_feedback="Well done.",
            padding=Padding(flagged=False),
        )


class JudgeThatMustNotBeCalled:
    def __init__(self, why: str = "this request must not reach the LLM"):
        self.why = why

    def judge(self, **_):
        raise AssertionError(self.why)
