"""HTTP contract between the web app and the grading service (ADR 0003).

POST /grade
  { "essay": str, "learnerLevel": "N5",
    "prompt": { "minLength": int, "maxLength": int,
                "politenessLevel": "polite" | "plain" (optional, default "polite"),
                "targetItems": [ { "kind": "vocab", "id", "word", "reading", "otherForms": [] }
                               | { "kind": "grammar", "id", "pattern", "meaning", "formation" } ] } }
  200 { "targetItems": [{ "id", "state": "satisfied" | "attempted" | "missing" }], "complete": bool,
        "annotations": [{ "start": int, "end": int,   # code-point offsets into the Essay, end exclusive
                          "category": "particle" | "conjugation" | "word_choice" | "kanji_spelling"
                                      | "politeness_level" | "naturalness",
                          "severity": "error" | "suggestion", "explanation": str,
                          "alternatives": [{ "text": str, "aboveLevel": bool }] }],  # sorted by start
        "overallFeedback": str,
        "padding": { "flagged": bool, "explanation": str | null } }   # flagged => not complete
  422 { "error": "length_out_of_range", "reason": "too_short" | "too_long" }
  422 { "error": "unknown_grammar_point", "id" } for a Grammar Point that isn't live
  502 { "error": "llm_failed" }   (the LLM failed or answered malformed twice: one automatic retry)
GET /grammar-points
  200 { "grammarPoints": [{ "id", "level": "N5" }] }: the live Grammar Points, i.e.
      those whose Detection Rule passed all its test sentences when the service
      started (rules.RuleBook). The web app offers only these in Prompts.
Both need `Authorization: Bearer <GRADING_SHARED_SECRET>` (else 401 { "error": "unauthorized" }),
so only the web app can call the service.
GET /health -> 200 { "ok": true } (open, for the platform's health check)

Run: GRADING_SHARED_SECRET=... uvicorn --factory zuihitsu_grading.app:app_from_env
"""

import logging
import os
import secrets
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Header
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .detection import VocabItem
from .grading import GrammarPoint, LengthOutOfRange, TargetItem, grade_essay
from .llm import AnthropicJudge, Judge, LlmError
from .rules import RuleBook

log = logging.getLogger(__name__)


class VocabTargetItem(BaseModel):
    kind: Literal["vocab"]
    id: str
    word: str
    reading: str
    otherForms: list[str] = Field(default_factory=list)


class GrammarTargetItem(BaseModel):
    kind: Literal["grammar"]
    id: str
    pattern: str
    meaning: str = ""
    formation: str = ""


class PromptIn(BaseModel):
    minLength: int
    maxLength: int
    politenessLevel: Literal["polite", "plain"] = "polite"
    targetItems: list[Annotated[VocabTargetItem | GrammarTargetItem, Field(discriminator="kind")]]


class GradeRequest(BaseModel):
    essay: str
    learnerLevel: str
    prompt: PromptIn


class Unauthorized(Exception):
    pass


class UnknownGrammarPoint(Exception):
    def __init__(self, id: str):
        super().__init__(id)
        self.id = id


def create_app(judge: Judge, *, shared_secret: str | None, rule_book: RuleBook | None = None) -> FastAPI:
    """`rule_book` defaults to the rule files in zuihitsu_grading/grammar_rules."""
    if not shared_secret:
        raise ValueError("GRADING_SHARED_SECRET must be set: only the web app may call the grading service")
    expected = f"Bearer {shared_secret}".encode()

    # The gate (ADR 0002): a rule that fails its test sentences is never offered or graded.
    rules = rule_book if rule_book is not None else RuleBook.load()
    for id, failures in rules.failing.items():
        log.warning("Grammar Point %s is not live: %s", id, "; ".join(failures))

    def target_item(i: VocabTargetItem | GrammarTargetItem) -> TargetItem:
        if isinstance(i, VocabTargetItem):
            return VocabItem(i.id, i.word, i.reading, tuple(i.otherForms))
        rule = rules.live.get(i.id)
        if rule is None:
            raise UnknownGrammarPoint(i.id)
        return GrammarPoint(rule, i.pattern, i.meaning, i.formation)

    def require_web_app(authorization: str = Header(default="")):
        if not secrets.compare_digest(authorization.encode(), expected):
            raise Unauthorized()

    # No /docs or /openapi.json: the service is public on the internet, its only client is the web app.
    app = FastAPI(title="Zuihitsu grading service", docs_url=None, redoc_url=None, openapi_url=None)

    @app.exception_handler(Unauthorized)
    async def unauthorized(_request, _exc):
        return JSONResponse({"error": "unauthorized"}, status_code=401)

    @app.exception_handler(UnknownGrammarPoint)
    async def unknown_grammar_point(_request, exc: UnknownGrammarPoint):
        return JSONResponse({"error": "unknown_grammar_point", "id": exc.id}, status_code=422)

    @app.get("/health")
    def health():
        return {"ok": True}

    @app.get("/grammar-points", dependencies=[Depends(require_web_app)])
    def grammar_points():
        return {"grammarPoints": [{"id": r.id, "level": r.level} for r in rules.live.values()]}

    @app.post("/grade", dependencies=[Depends(require_web_app)])
    async def grade(req: GradeRequest):
        items = [target_item(i) for i in req.prompt.targetItems]
        try:
            # Sudachi and the LLM call are blocking, so grade off the event loop.
            g = await run_in_threadpool(
                grade_essay,
                essay=req.essay,
                learner_level=req.learnerLevel,
                target_items=items,
                min_length=req.prompt.minLength,
                max_length=req.prompt.maxLength,
                judge=judge,
                politeness_level=req.prompt.politenessLevel,
            )
        except LengthOutOfRange as e:
            return JSONResponse({"error": "length_out_of_range", "reason": e.reason}, status_code=422)
        except LlmError:
            return JSONResponse({"error": "llm_failed"}, status_code=502)
        return {
            "targetItems": [{"id": r.id, "state": r.state} for r in g.target_items],
            "complete": g.complete,
            "annotations": [
                {
                    "start": a.start,
                    "end": a.end,
                    "category": a.category,
                    "severity": a.severity,
                    "explanation": a.explanation,
                    "alternatives": [{"text": alt.text, "aboveLevel": alt.above_level} for alt in a.alternatives],
                }
                for a in g.annotations
            ],
            "overallFeedback": g.overall_feedback,
            "padding": {"flagged": g.padding.flagged, "explanation": g.padding.explanation},
        }

    return app


def app_from_env() -> FastAPI:
    """The real service, configured from env. Run with `uvicorn --factory`."""
    return create_app(AnthropicJudge(), shared_secret=os.environ.get("GRADING_SHARED_SECRET"))
