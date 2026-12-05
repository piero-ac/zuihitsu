"""The LLM behind a thin wrapper, so the model can be swapped (ADR 0002).

`Judge` is the seam: grading needs "for each Target Item, is it used
correctly (if detected) or clearly attempted (if not)", plus the Annotations,
the Overall Feedback and the padding flag. `AnthropicJudge` asks
Claude through the Messages API with a forced tool call for structured output.
Under E2E, ANTHROPIC_BASE_URL points at the stub LLM (grading/stub_llm.py),
which speaks the same API.
"""

import json
import os
from dataclasses import dataclass, field
from typing import Protocol

import httpx


class LlmError(Exception):
    """The LLM call failed or returned something we can't use."""


@dataclass(frozen=True)
class ItemToJudge:
    id: str
    detected: bool
    # What the LLM is told the item is: {"kind": "vocab", "word", "reading"}
    # or {"kind": "grammar", "pattern", "meaning", "formation"}.
    description: dict = field(default_factory=dict)


@dataclass(frozen=True)
class ItemJudgement:
    correct: bool | None  # for detected items: used correctly and naturally?
    clear_attempt: bool  # for undetected items: a clear but broken attempt?


# --- Annotations, Overall Feedback, padding -------------------------------

ANNOTATION_CATEGORIES = ("particle", "conjugation", "word_choice", "kanji_spelling", "politeness_level", "naturalness")
SEVERITIES = ("error", "suggestion")


@dataclass(frozen=True)
class Alternative:
    text: str
    above_level: bool  # above the Learner Level, so the Grade labels it


@dataclass(frozen=True)
class LlmAnnotation:
    """An Annotation as the LLM gives it: the span is quoted, not offset (models count characters badly)."""

    quote: str
    occurrence: int  # which occurrence of `quote` in the Essay, from 1
    category: str  # one of ANNOTATION_CATEGORIES
    severity: str  # one of SEVERITIES
    explanation: str
    alternatives: tuple[Alternative, ...]


@dataclass(frozen=True)
class Padding:
    flagged: bool
    explanation: str | None = None


@dataclass(frozen=True)
class Judgement:
    items: dict[str, ItemJudgement]
    annotations: list[LlmAnnotation]
    overall_feedback: str
    padding: Padding


class Judge(Protocol):
    def judge(
        self, *, essay: str, learner_level: str, items: list[ItemToJudge], politeness_level: str = "polite"
    ) -> Judgement: ...


TOOL_NAME = "report_target_items"

TOOL = {
    "name": TOOL_NAME,
    "description": "Report your judgement of each Target Item in the Essay.",
    "input_schema": {
        "type": "object",
        "properties": {
            "items": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "id": {"type": "string"},
                        "correct": {
                            "type": "boolean",
                            "description": "Only for detected items: is it used correctly and naturally?",
                        },
                        "clear_attempt": {
                            "type": "boolean",
                            "description": "Only for undetected items: did the Learner clearly try to use it but break its form?",
                        },
                    },
                    "required": ["id"],
                },
            },
            "annotations": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "quote": {"type": "string", "description": "The exact text of the Essay this is about."},
                        "occurrence": {
                            "type": "integer",
                            "minimum": 1,
                            "description": "Which occurrence of the quote, if it appears more than once. Default 1.",
                        },
                        "category": {"type": "string", "enum": list(ANNOTATION_CATEGORIES)},
                        "severity": {"type": "string", "enum": list(SEVERITIES)},
                        "explanation": {"type": "string", "description": "One or two short sentences."},
                        "alternatives": {
                            "type": "array",
                            "minItems": 1,
                            "items": {
                                "type": "object",
                                "properties": {
                                    "text": {"type": "string", "description": "Replaces the quote."},
                                    "above_level": {
                                        "type": "boolean",
                                        "description": "True if it uses grammar or vocabulary above the learner's level.",
                                    },
                                },
                                "required": ["text"],
                            },
                        },
                    },
                    "required": ["quote", "category", "severity", "explanation", "alternatives"],
                },
            },
            "overall_feedback": {
                "type": "string",
                "description": "Strengths, recurring patterns, and one or two things to focus on next.",
            },
            "padding": {
                "type": "object",
                "properties": {"flagged": {"type": "boolean"}, "explanation": {"type": "string"}},
                "required": ["flagged"],
            },
        },
        "required": ["items", "annotations", "overall_feedback", "padding"],
    },
}

INSTRUCTIONS = """You grade a Japanese learner's Essay. The learner was asked to use the Target Items listed in the JSON below: Vocab Items ("kind": "vocab", a word) and Grammar Points ("kind": "grammar", a pattern with its meaning and how it attaches).
"detected": true means a morphological analyser found the item in the Essay. For each detected item, judge whether it is used correctly and naturally (set "correct"). Words written in kana instead of kanji are fine.
For each undetected item, set "clear_attempt" to true only if the learner clearly tried to use it but wrote it so wrongly the analyser missed it. Then also add an error Annotation on that attempt whose Alternative shows the correct form.

Annotations: annotate every problem in the whole Essay, not just around the Target Items.
- "quote" is the exact text from the Essay; keep it short (the word or phrase at fault).
- "severity": "error" for something incorrect, "suggestion" for something correct that could be more natural or more expressive.
- "category": particle, conjugation, word_choice, kanji_spelling, politeness_level or naturalness.
- Give at least one Alternative. Alternatives use only grammar and vocabulary at or below the learner's JLPT level ("learnerLevel"). If one goes above it, set "above_level": true.
- The Essay must be written in the politeness level in "politenessLevel" (polite = です/ます, plain = だ/である). Any sentence in the other register is an error with category politeness_level.
- Writing a word in kana is never an error. If the learner wrote in kana a word whose kanji is at or below their level, you may add a suggestion (kanji_spelling) to use the kanji.

Padding: if the Essay pads its length with repetition or filler, set padding.flagged to true and explain briefly. Otherwise set it to false.

Overall Feedback: a short paragraph on strengths, recurring patterns, and one or two things to focus on next. Do not rewrite the Essay.
Write explanations and Overall Feedback in English for learners at N5, N4 and N3, and in simple Japanese for N2 and N1.

Call the report_target_items tool with one entry per Target Item."""


class AnthropicJudge:
    def __init__(
        self,
        *,
        api_key: str | None = None,
        base_url: str | None = None,
        model: str | None = None,
        timeout: float = 120.0,
    ):
        self.api_key = api_key or os.environ.get("ANTHROPIC_API_KEY", "")
        self.base_url = (base_url or os.environ.get("ANTHROPIC_BASE_URL") or "https://api.anthropic.com").rstrip("/")
        self.model = model or os.environ.get("GRADING_LLM_MODEL", "claude-sonnet-5-5")
        self.timeout = timeout

    def judge(self, *, essay, learner_level, items, politeness_level="polite"):
        payload = {
            "essay": essay,
            "learnerLevel": learner_level,
            "politenessLevel": politeness_level,
            "targetItems": [
                {"id": i.id, **i.description, "detected": i.detected} for i in items
            ],
        }
        body = {
            "model": self.model,
            "max_tokens": 8192,
            "tools": [TOOL],
            "tool_choice": {"type": "tool", "name": TOOL_NAME},
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": INSTRUCTIONS},
                        # Last block is pure JSON; the stub LLM reads it.
                        {"type": "text", "text": json.dumps(payload, ensure_ascii=False)},
                    ],
                }
            ],
        }
        try:
            res = httpx.post(
                f"{self.base_url}/v1/messages",
                json=body,
                headers={"x-api-key": self.api_key, "anthropic-version": "2023-06-01"},
                timeout=self.timeout,
            )
            res.raise_for_status()
            content = res.json()["content"]
        except (httpx.HTTPError, KeyError, ValueError) as e:
            raise LlmError(str(e)) from e
        return Judgement(items=_parse(content, items), **_parse_feedback(content))


def _parse(content, items: list[ItemToJudge]) -> dict[str, ItemJudgement]:
    tool_use = next((b for b in content if b.get("type") == "tool_use" and b.get("name") == TOOL_NAME), None)
    if tool_use is None:
        raise LlmError("no tool_use block in the response")
    try:
        entries = tool_use["input"]["items"]
        known = {i.id for i in items}
        result = {}
        for e in entries:
            if e["id"] not in known:
                continue
            correct = e.get("correct")
            if correct is not None and not isinstance(correct, bool):
                raise LlmError(f"bad 'correct' for {e['id']}")
            result[e["id"]] = ItemJudgement(correct=correct, clear_attempt=e.get("clear_attempt") is True)
    except (KeyError, TypeError) as e:
        raise LlmError(f"malformed tool input: {e}") from e
    return result


def _parse_feedback(content) -> dict:
    """The Annotations, Overall Feedback and padding flag from the tool call, validated."""
    tool_use = next((b for b in content if b.get("type") == "tool_use" and b.get("name") == TOOL_NAME), None)
    if tool_use is None:
        raise LlmError("no tool_use block in the response")
    data = tool_use.get("input")
    if not isinstance(data, dict):
        raise LlmError("tool input is not an object")

    feedback = data.get("overall_feedback")
    if not isinstance(feedback, str) or not feedback.strip():
        raise LlmError("missing overall_feedback")

    padding = data.get("padding") or {"flagged": False}
    if not isinstance(padding, dict) or not isinstance(padding.get("flagged", False), bool):
        raise LlmError("malformed padding")
    padding_explanation = padding.get("explanation")

    raw = data.get("annotations") or []
    if not isinstance(raw, list):
        raise LlmError("annotations is not a list")

    return {
        "annotations": [_parse_annotation(a) for a in raw],
        "overall_feedback": feedback.strip(),
        "padding": Padding(
            flagged=padding.get("flagged", False),
            explanation=padding_explanation if isinstance(padding_explanation, str) else None,
        ),
    }


def _parse_annotation(a) -> LlmAnnotation:
    if not isinstance(a, dict):
        raise LlmError("annotation is not an object")
    quote, explanation, occurrence = a.get("quote"), a.get("explanation"), a.get("occurrence", 1)
    if not isinstance(quote, str) or not quote:
        raise LlmError("annotation without a quote")
    if not isinstance(explanation, str) or not explanation.strip():
        raise LlmError("annotation without an explanation")
    if a.get("category") not in ANNOTATION_CATEGORIES:
        raise LlmError(f"unknown annotation category {a.get('category')!r}")
    if a.get("severity") not in SEVERITIES:
        raise LlmError(f"unknown annotation severity {a.get('severity')!r}")
    if not isinstance(occurrence, int) or isinstance(occurrence, bool) or occurrence < 1:
        raise LlmError("bad annotation occurrence")
    alternatives = a.get("alternatives")
    if not isinstance(alternatives, list) or not alternatives:
        raise LlmError("annotation without alternatives")
    alts = []
    for alt in alternatives:
        if not isinstance(alt, dict) or not isinstance(alt.get("text"), str) or not alt["text"]:
            raise LlmError("malformed alternative")
        alts.append(Alternative(text=alt["text"], above_level=alt.get("above_level") is True))
    return LlmAnnotation(
        quote=quote,
        occurrence=occurrence,
        category=a["category"],
        severity=a["severity"],
        explanation=explanation.strip(),
        alternatives=tuple(alts),
    )
