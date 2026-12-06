// Runs the shared length table; the grading service runs the same one (grading/tests/test_length.py).
import { describe, expect, test } from "vitest";
import cases from "../../../shared/length-cases.json";
import { checkLength, countLength } from "./essay-length";

describe("countLength counts only kana and kanji", () => {
  test.each(cases.count)("$why", ({ text, expected }) => {
    expect(countLength(text)).toBe(expected);
  });
});

describe("checkLength applies the Minimum and Maximum Length", () => {
  test.each(cases.check)("$text within $min-$max", ({ text, min, max, expected }) => {
    expect(checkLength(text, min, max)).toBe(expected);
  });
});
