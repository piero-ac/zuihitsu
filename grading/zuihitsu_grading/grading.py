"""Builds a Grade from an Essay and its Prompt: detect, ask the LLM, resolve."""

from dataclasses import dataclass

from .detection import VocabItem, detect_vocab
from .length import LengthCheck, check_length
from .llm import ItemJudgement, ItemToJudge, Judge
from .resolution import TargetItemState, resolve_state
from .rules import DetectionRule, detect_grammar


class LengthOutOfRange(Exception):
    def __init__(self, reason: LengthCheck):
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class GrammarPoint:
    """A Grammar Point as a Target Item: its live Detection Rule, and how the Learner was shown it."""

    rule: DetectionRule
    pattern: str
    meaning: str
    formation: str

    @property
    def id(self) -> str:
        return self.rule.id


TargetItem = VocabItem | GrammarPoint


@dataclass(frozen=True)
class TargetItemResult:
    id: str
    state: TargetItemState


@dataclass(frozen=True)
class Grade:
    target_items: list[TargetItemResult]
    complete: bool


def _describe(item: TargetItem) -> dict:
    if isinstance(item, GrammarPoint):
        return {"kind": "grammar", "pattern": item.pattern, "meaning": item.meaning, "formation": item.formation}
    return {"kind": "vocab", "word": item.word, "reading": item.reading}


def grade_essay(
    *,
    essay: str,
    learner_level: str,
    target_items: list[TargetItem],
    min_length: int,
    max_length: int,
    judge: Judge,
) -> Grade:
    length = check_length(essay, min_length, max_length)
    if length != "ok":
        raise LengthOutOfRange(length)

    detected = detect_vocab(essay, [i for i in target_items if isinstance(i, VocabItem)]) | detect_grammar(
        essay, [i.rule for i in target_items if isinstance(i, GrammarPoint)]
    )
    judgements = judge.judge(
        essay=essay,
        learner_level=learner_level,
        items=[ItemToJudge(i.id, i.id in detected, _describe(i)) for i in target_items],
    )
    results = []
    for item in target_items:
        j = judgements.get(item.id, ItemJudgement(correct=None, clear_attempt=False))
        state = resolve_state(detected=item.id in detected, judged_correct=j.correct, clear_attempt=j.clear_attempt)
        results.append(TargetItemResult(item.id, state))
    # Within the length range (checked above) and every Target Item Satisfied.
    complete = all(r.state == "satisfied" for r in results)
    return Grade(target_items=results, complete=complete)
