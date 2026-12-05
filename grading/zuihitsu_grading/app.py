"""HTTP contract between the web app and the grading service (ADR 0003).

POST /grade
  { "essay": str, "learnerLevel": "N5",
    "prompt": { "minLength": int, "maxLength": int,
                "politenessLevel": "polite" | "plain" (optional, default "polite"),
                "targetItems": [{ "kind": "vocab", "id", "word", "reading", "otherForms": [] }] } }
  200 { "targetItems": [{ "id", "state": "satisfied" | "attempted" | "missing" }], "complete": bool,
        "annotations": [{ "start": int, "end": int,   # code-point offsets into the Essay, end exclusive
                          "category": "particle" | "conjugation" | "word_choice" | "kanji_spelling"
                                      | "politeness_level" | "naturalness",
                          "severity": "error" | "suggestion", "explanation": str,
                          "alternatives": [{ "text": str, "aboveLevel": bool }] }],  # sorted by start
        "overallFeedback": str,
        "padding": { "flagged": bool, "explanation": str | null } }   # flagged => not complete
  422 { "error": "length_out_of_range", "reason": "too_short" | "too_long" }
  502 { "error": "llm_failed" }   (the LLM failed or answered malformed twice: one automatic retry)
  401 { "error": "unauthorized" } unless the request carries
      `Authorization: Bearer <GRADING_SHARED_SECRET>`, so only the web app can call it.
GET /health -> 200 { "ok": true } (open, for the platform's health check)

Run: GRADING_SHARED_SECRET=... uvicorn --factory zuihitsu_grading.app:app_from_env
"""

import os
import secrets
from typing import Literal

from fastapi import Depends, FastAPI, Header
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .detection import VocabItem
from .grading import LengthOutOfRange, grade_essay
from .llm import AnthropicJudge, Judge, LlmError


class VocabTargetItem(BaseModel):
    kind: Literal["vocab"]
    id: str
    word: str
    reading: str
    otherForms: list[str] = Field(default_factory=list)


class PromptIn(BaseModel):
    minLength: int
    maxLength: int
    politenessLevel: Literal["polite", "plain"] = "polite"
    targetItems: list[VocabTargetItem]


class GradeRequest(BaseModel):
    essay: str
    learnerLevel: str
    prompt: PromptIn


class Unauthorized(Exception):
    pass


def create_app(judge: Judge, *, shared_secret: str | None) -> FastAPI:
    if not shared_secret:
        raise ValueError("GRADING_SHARED_SECRET must be set: only the web app may call the grading service")
    expected = f"Bearer {shared_secret}".encode()

    def require_web_app(authorization: str = Header(default="")):
        if not secrets.compare_digest(authorization.encode(), expected):
            raise Unauthorized()

    # No /docs or /openapi.json: the service is public on the internet, its only client is the web app.
    app = FastAPI(title="Zuihitsu grading service", docs_url=None, redoc_url=None, openapi_url=None)

    @app.exception_handler(Unauthorized)
    async def unauthorized(_request, _exc):
        return JSONResponse({"error": "unauthorized"}, status_code=401)

    @app.get("/health")
    def health():
        return {"ok": True}

    @app.post("/grade", dependencies=[Depends(require_web_app)])
    async def grade(req: GradeRequest):
        try:
            # Sudachi and the LLM call are blocking, so grade off the event loop.
            g = await run_in_threadpool(
                grade_essay,
                essay=req.essay,
                learner_level=req.learnerLevel,
                vocab_items=[
                    VocabItem(i.id, i.word, i.reading, tuple(i.otherForms)) for i in req.prompt.targetItems
                ],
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
