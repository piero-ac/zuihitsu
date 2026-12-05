"""The LLM behind a thin wrapper, so the model can be swapped (ADR 0002).

`Judge` is the seam: grading only needs "for each Target Item, is it used
correctly (if detected) or clearly attempted (if not)". `AnthropicJudge` asks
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


class Judge(Protocol):
    def judge(
        self, *, essay: str, learner_level: str, items: list[ItemToJudge]
    ) -> dict[str, ItemJudgement]: ...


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
            }
        },
        "required": ["items"],
    },
}

INSTRUCTIONS = """You grade a Japanese learner's Essay. The learner was asked to use the Target Items listed in the JSON below: Vocab Items ("kind": "vocab", a word) and Grammar Points ("kind": "grammar", a pattern with its meaning and how it attaches).
"detected": true means a morphological analyser found the item in the Essay. For each detected item, judge whether it is used correctly and naturally (set "correct"). Words written in kana instead of kanji are fine.
For each undetected item, set "clear_attempt" to true only if the learner clearly tried to use it but wrote it so wrongly the analyser missed it.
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

    def judge(self, *, essay, learner_level, items):
        payload = {
            "essay": essay,
            "learnerLevel": learner_level,
            "targetItems": [
                {"id": i.id, **i.description, "detected": i.detected} for i in items
            ],
        }
        body = {
            "model": self.model,
            "max_tokens": 2048,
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
        return _parse(content, items)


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
