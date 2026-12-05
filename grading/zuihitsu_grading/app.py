"""HTTP contract between the web app and the grading service (ADR 0003).

POST /grade
  { "essay": str, "learnerLevel": "N5",
    "prompt": { "minLength": int, "maxLength": int,
                "targetItems": [{ "kind": "vocab", "id", "word", "reading", "otherForms": [] }] } }
  200 { "targetItems": [{ "id", "state": "satisfied" | "attempted" | "missing" }], "complete": bool }
  422 { "error": "length_out_of_range", "reason": "too_short" | "too_long" }
  502 { "error": "llm_failed" }   (the LLM failed or answered malformed twice: one automatic retry)
GET /health -> 200 { "ok": true }

Run: uvicorn zuihitsu_grading.app:app
"""

from typing import Literal

from fastapi import FastAPI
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
    targetItems: list[VocabTargetItem]


class GradeRequest(BaseModel):
    essay: str
    learnerLevel: str
    prompt: PromptIn


def create_app(judge: Judge) -> FastAPI:
    app = FastAPI(title="Zuihitsu grading service")

    @app.get("/health")
    def health():
        return {"ok": True}

    @app.post("/grade")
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
            )
        except LengthOutOfRange as e:
            return JSONResponse({"error": "length_out_of_range", "reason": e.reason}, status_code=422)
        except LlmError:
            return JSONResponse({"error": "llm_failed"}, status_code=502)
        return {
            "targetItems": [{"id": r.id, "state": r.state} for r in g.target_items],
            "complete": g.complete,
        }

    return app


def _default_app() -> FastAPI:
    return create_app(AnthropicJudge())


app = _default_app()
