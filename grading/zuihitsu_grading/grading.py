"""Builds a Grade from an Essay and its Prompt: detect, ask the LLM, resolve."""

from dataclasses import dataclass

from .detection import VocabItem, detect_vocab
from .length import LengthCheck, check_length
from .llm import Alternative, ItemJudgement, ItemToJudge, Judge, LlmAnnotation, LlmError, Padding
from .resolution import TargetItemState, resolve_severity, resolve_state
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
class Annotation:
    """An Annotation located in the Essay: `start`/`end` are code-point offsets, end exclusive."""

    start: int
    end: int
    category: str
    severity: str
    explanation: str
    alternatives: tuple[Alternative, ...]


@dataclass(frozen=True)
class Grade:
    target_items: list[TargetItemResult]
    complete: bool
    annotations: list[Annotation]
    overall_feedback: str
    padding: Padding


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
    politeness_level: str = "polite",
) -> Grade:
    length = check_length(essay, min_length, max_length)
    if length != "ok":
        raise LengthOutOfRange(length)

    detected = detect_vocab(essay, [i for i in target_items if isinstance(i, VocabItem)]) | detect_grammar(
        essay, [i.rule for i in target_items if isinstance(i, GrammarPoint)]
    )
    items = [ItemToJudge(i.id, i.id in detected, _describe(i)) for i in target_items]
    # A failed or malformed LLM response is retried once; a second LlmError propagates.
    try:
        judgement = judge.judge(
            essay=essay, learner_level=learner_level, items=items, politeness_level=politeness_level
        )
    except LlmError:
        judgement = judge.judge(
            essay=essay, learner_level=learner_level, items=items, politeness_level=politeness_level
        )
    results = []
    for item in target_items:
        j = judgement.items.get(item.id, ItemJudgement(correct=None, clear_attempt=False))
        state = resolve_state(detected=item.id in detected, judged_correct=j.correct, clear_attempt=j.clear_attempt)
        results.append(TargetItemResult(item.id, state))
    # Within the length range (checked above), every Target Item Satisfied, and not padded.
    complete = all(r.state == "satisfied" for r in results) and not judgement.padding.flagged
    return Grade(
        target_items=results,
        complete=complete,
        annotations=_locate(essay, judgement.annotations),
        overall_feedback=judgement.overall_feedback,
        padding=judgement.padding,
    )


def _locate(essay: str, annotations: list[LlmAnnotation]) -> list[Annotation]:
    """Turns quoted spans into offsets, in Essay order. A quote not in the Essay is dropped, not fatal."""
    located = []
    for a in annotations:
        start = -1
        for _ in range(a.occurrence):
            start = essay.find(a.quote, start + 1)
            if start == -1:
                break
        if start == -1:
            continue
        severity = resolve_severity(category=a.category, severity=a.severity, quote=a.quote)
        located.append(Annotation(start, start + len(a.quote), a.category, severity, a.explanation, a.alternatives))
    return sorted(located, key=lambda a: (a.start, a.end))
