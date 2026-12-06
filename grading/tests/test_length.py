"""Runs the shared length table (shared/length-cases.json). The browser counter runs the same table."""

import json
from pathlib import Path

import pytest

from zuihitsu_grading.length import check_length, count_length

CASES = json.loads((Path(__file__).parents[2] / "shared" / "length-cases.json").read_text("utf-8"))


@pytest.mark.parametrize("case", CASES["count"], ids=lambda c: c["why"])
def test_counts_only_kana_and_kanji(case):
    assert count_length(case["text"]) == case["expected"]


@pytest.mark.parametrize("case", CASES["check"], ids=lambda c: f'{c["text"]}-{c["min"]}-{c["max"]}')
def test_checks_minimum_and_maximum_length(case):
    assert check_length(case["text"], case["min"], case["max"]) == case["expected"]
