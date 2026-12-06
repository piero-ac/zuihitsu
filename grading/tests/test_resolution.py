"""Target Item state resolution (ADR 0002): detected x LLM verdict -> Satisfied / Attempted / Missing."""

import pytest

from zuihitsu_grading.resolution import resolve_state

# (detected, judged_correct, llm_sees_clear_attempt) -> state
TABLE = [
    (True, True, False, "satisfied"),
    (True, False, False, "attempted"),
    (True, None, False, "attempted"),  # no verdict is not a verdict of correct
    (False, None, False, "missing"),
    (False, None, True, "attempted"),  # the LLM may upgrade Missing to Attempted...
    (False, True, True, "attempted"),  # ...but never to Satisfied
    (False, True, False, "missing"),
]


@pytest.mark.parametrize("detected,judged_correct,clear_attempt,expected", TABLE)
def test_resolves_target_item_state(detected, judged_correct, clear_attempt, expected):
    assert (
        resolve_state(detected=detected, judged_correct=judged_correct, clear_attempt=clear_attempt)
        == expected
    )
