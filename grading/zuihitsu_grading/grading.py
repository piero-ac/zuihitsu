"""Builds a Grade from an Essay and its Prompt: detect, ask the LLM, resolve."""

from dataclasses import dataclass

from .detection import VocabItem, detect_vocab
from .length import LengthCheck, check_length
from .llm import ItemJudgement, ItemToJudge, Judge
from .resolution import TargetItemState, resolve_state


class LengthOutOfRange(Exception):
    def __init__(self, reason: LengthCheck):
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class TargetItemResult:
    id: str
    state: TargetItemState


@dataclass(frozen=True)
class Grade:
    target_items: list[TargetItemResult]
    complete: bool


def grade_essay(
    *,
    essay: str,
    learner_level: str,
    vocab_items: list[VocabItem],
    min_length: int,
    max_length: int,
    judge: Judge,
) -> Grade:
    length = check_length(essay, min_length, max_length)
    if length != "ok":
        raise LengthOutOfRange(length)

    detected = detect_vocab(essay, vocab_items)
    judgements = judge.judge(
        essay=essay,
        learner_level=learner_level,
        items=[ItemToJudge(i.id, i.word, i.reading, i.id in detected) for i in vocab_items],
    )
    results = []
    for item in vocab_items:
        j = judgements.get(item.id, ItemJudgement(correct=None, clear_attempt=False))
        state = resolve_state(detected=item.id in detected, judged_correct=j.correct, clear_attempt=j.clear_attempt)
        results.append(TargetItemResult(item.id, state))
    # Within the length range (checked above) and every Target Item Satisfied.
    complete = all(r.state == "satisfied" for r in results)
    return Grade(target_items=results, complete=complete)
