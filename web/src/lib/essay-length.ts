/**
 * Essay length: the count of kana and kanji only (GLOSSARY: Minimum Length).
 *
 * The grading service (grading/zuihitsu_grading/length.py) uses the same
 * character ranges, and both run shared/length-cases.json. Change them together.
 */
const COUNTED =
  /[ぁ-ゖゝ-ゟァ-ヺー-ヿㇰ-ㇿｦ-ﾟ々-〇㐀-䶿一-鿿豈-﫿\u{20000}-\u{3134f}]/gu;

export type LengthCheck = "ok" | "too_short" | "too_long";

export function countLength(text: string): number {
  return text.match(COUNTED)?.length ?? 0;
}

export function checkLength(text: string, minimum: number, maximum: number): LengthCheck {
  const n = countLength(text);
  if (n < minimum) return "too_short";
  if (n > maximum) return "too_long";
  return "ok";
}
