"""Target Item state resolution (ADR 0002, GLOSSARY: Satisfied / Attempted / Missing)."""

from typing import Literal

TargetItemState = Literal["satisfied", "attempted", "missing"]


def resolve_state(*, detected: bool, judged_correct: bool | None, clear_attempt: bool) -> TargetItemState:
    """
    - Satisfied only if the item was detected *and* the LLM judged it correct.
    - Attempted if detected but not judged correct, or not detected but the LLM
      saw a clear attempt (the only upgrade the LLM may make).
    - Missing otherwise.
    """
    if detected:
        return "satisfied" if judged_correct is True else "attempted"
    return "attempted" if clear_attempt else "missing"
