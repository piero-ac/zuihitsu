import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";
import { scriptLlm, type ScriptedItem } from "../support/stub-llm";

// The N5 Prompt from the seeded snapshot (e2e/fixtures/openjlpt): 旅行, 食べる, 写真, 友達; 100字 to 300字.
const RYOKOU = "2ba96bef9a";
const TABERU = "86f67e2dc3";
const SHASHIN = "5101640e7e";
const TOMODACHI = "72c525f37a";

const allCorrect: ScriptedItem[] = [RYOKOU, TABERU, SHASHIN, TOMODACHI].map((id) => ({ id, correct: true }));

// Each Essay has text unique to its test (沖縄, 長野, 東京), since stub scripts are global.

// Uses every Vocab Item; mixes in a plain 上手だ.
const OKINAWA_ESSAY =
  "先週、友達と沖縄へ旅行しました。海はとてもきれいでした。毎日おいしい魚を食べました。" +
  "ビーチで写真をたくさんとりました。友達は泳ぐのがとても上手だ。夜はホテルでゆっくりしました。" +
  "また沖縄に行きたいと思います。とても楽しい旅行でした。";

// 写真 written wrongly as 写心, so detection misses it.
const NAGANO_ESSAY =
  "先月、友達と長野へ旅行しました。山がとてもきれいでした。毎日おいしいそばを食べました。" +
  "山の上で写心をたくさんとりました。友達は山がとても好きです。夜は旅館でゆっくりしました。" +
  "また長野に行きたいと思います。とても楽しい旅行でした。";

// Uses every Vocab Item, then repeats itself to reach the Minimum Length.
const TOKYO_ESSAY =
  "友達と東京へ旅行しました。すしを食べました。写真をとりました。" +
  "楽しかったです。楽しかったです。楽しかったです。楽しかったです。楽しかったです。" +
  "楽しかったです。楽しかったです。楽しかったです。楽しかったです。楽しかったです。楽しかったです。";

function annotations(page: Page) {
  return page.getByRole("region", { name: "Annotations" }).getByRole("article");
}

function annotation(page: Page, text: string) {
  return annotations(page).filter({ hasText: text });
}

function highlight(page: Page, text: string) {
  return page.getByRole("region", { name: "Your Essay" }).locator("mark").filter({ hasText: text });
}

function targetItem(page: Page, word: string) {
  return page.getByRole("region", { name: "Target Items" }).getByRole("listitem").filter({ hasText: word });
}

async function submit(page: Page, essay: string) {
  await page.getByRole("textbox", { name: "Essay" }).fill(essay);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
}

test("Errors and Suggestions are highlighted in the Essay and listed apart from the Target Items, with Overall Feedback", async ({
  page,
}) => {
  await scriptLlm(OKINAWA_ESSAY, allCorrect, {
    annotations: [
      {
        quote: "上手だ",
        category: "politeness_level",
        severity: "error",
        explanation: "The Prompt asks for polite style, but this sentence is plain.",
        alternatives: [{ text: "上手です" }],
      },
      {
        quote: "ゆっくりしました",
        category: "naturalness",
        severity: "suggestion",
        explanation: "Correct, but there are more vivid ways to say you relaxed.",
        alternatives: [{ text: "休みました" }, { text: "のんびり過ごしました", above_level: true }],
      },
    ],
    overallFeedback: "You described your trip clearly. Watch your sentence endings: keep every sentence in です/ます.",
  });
  await signInWithLevel(page, "N5");
  await submit(page, OKINAWA_ESSAY);

  // Target Item results stay in their own section; the Annotations don't change them.
  for (const word of ["旅行", "食べる", "写真", "友達"]) {
    await expect(targetItem(page, word)).toContainText("Satisfied");
  }
  await expect(annotations(page)).toHaveCount(2);

  const error = annotation(page, "上手だ");
  await expect(error).toContainText("Error");
  await expect(error).toContainText("Politeness level");
  await expect(error).toContainText("The Prompt asks for polite style, but this sentence is plain.");
  await expect(error).toContainText("上手です");

  const suggestion = annotation(page, "ゆっくりしました");
  await expect(suggestion).toContainText("Suggestion");
  await expect(suggestion).toContainText("Naturalness");
  await expect(suggestion).toContainText("Correct, but there are more vivid ways to say you relaxed.");
  await expect(suggestion.getByRole("listitem").filter({ hasText: "休みました" })).not.toContainText("Above your level");
  await expect(suggestion.getByRole("listitem").filter({ hasText: "のんびり過ごしました" })).toContainText(
    "Above your level",
  );

  // Both are highlighted in the Essay, and look different.
  await expect(highlight(page, "上手だ")).toHaveClass(/annotation-error/);
  await expect(highlight(page, "ゆっくりしました")).toHaveClass(/annotation-suggestion/);

  const feedback = page.getByRole("region", { name: "Overall Feedback" });
  await expect(feedback).toContainText("You described your trip clearly.");

  // The Grade is saved with its Annotations.
  await page.reload();
  await expect(annotations(page)).toHaveCount(2);
  await expect(highlight(page, "上手だ")).toBeVisible();
  await expect(feedback).toContainText("You described your trip clearly.");
});

test("a clearly attempted but undetected Target Item is Attempted, with an Error showing the correct form", async ({
  page,
}) => {
  await scriptLlm(
    NAGANO_ESSAY,
    [
      { id: RYOKOU, correct: true },
      { id: TABERU, correct: true },
      { id: TOMODACHI, correct: true },
      // The LLM may upgrade Missing to Attempted, never to Satisfied.
      { id: SHASHIN, clear_attempt: true, correct: true },
    ],
    {
      annotations: [
        {
          quote: "写心",
          category: "kanji_spelling",
          severity: "error",
          explanation: "写真 (photo) is written with 真, not 心.",
          alternatives: [{ text: "写真" }],
        },
      ],
    },
  );
  await signInWithLevel(page, "N5");
  await submit(page, NAGANO_ESSAY);

  await expect(targetItem(page, "写真")).toContainText("Attempted");
  const error = annotation(page, "写心");
  await expect(error).toContainText("Error");
  await expect(error).toContainText("Kanji/spelling");
  await expect(error.getByRole("listitem").filter({ hasText: "写真" })).toBeVisible();
  await expect(page.getByText("Not Complete")).toBeVisible();
});

test("an Essay flagged for padding is not Complete, even with every Target Item Satisfied", async ({ page }) => {
  await scriptLlm(TOKYO_ESSAY, allCorrect, {
    padding: { flagged: true, explanation: "楽しかったです is repeated eleven times to reach the Minimum Length." },
  });
  await signInWithLevel(page, "N5");
  await submit(page, TOKYO_ESSAY);

  for (const word of ["旅行", "食べる", "写真", "友達"]) {
    await expect(targetItem(page, word)).toContainText("Satisfied");
  }
  await expect(page.getByText("Not Complete")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Padding" })).toContainText(
    "楽しかったです is repeated eleven times to reach the Minimum Length.",
  );
});

test("an Essay without Annotations still gets Overall Feedback", async ({ page }) => {
  await signInWithLevel(page, "N5");
  // No script: the stub returns no Annotations and its default Overall Feedback.
  await submit(
    page,
    "先月、友達と大阪へ旅行しました。大阪はとてもにぎやかな町でした。毎日おいしいたこやきを食べました。" +
      "大阪城の前で、写真をたくさんとりました。友達は写真がとても上手です。" +
      "また大阪へ行きたいと思います。とても楽しい旅行でした。",
  );
  await expect(page.getByRole("region", { name: "Annotations" })).toContainText("No Annotations");
  await expect(page.getByRole("region", { name: "Overall Feedback" })).not.toBeEmpty();
});

// Uses every Vocab Item; the two Annotations below overlap on 上手.
const FUKUOKA_ESSAY =
  "先週、友達と福岡へ旅行しました。町はとてもにぎやかでした。毎日おいしいラーメンを食べました。" +
  "屋台で写真をたくさんとりました。友達は料理がとても上手だ。夜はホテルでゆっくり休みました。" +
  "また福岡に行きたいと思います。とても楽しい旅行でした。";

test("Annotations that overlap are each highlighted in the Essay", async ({ page }) => {
  await scriptLlm(FUKUOKA_ESSAY, allCorrect, {
    annotations: [
      {
        quote: "とても上手",
        category: "naturalness",
        severity: "suggestion",
        explanation: "Correct; すごく上手 sounds livelier.",
        alternatives: [{ text: "すごく上手" }],
      },
      {
        quote: "上手だ",
        category: "politeness_level",
        severity: "error",
        explanation: "The Prompt asks for polite style, but this sentence is plain.",
        alternatives: [{ text: "上手です" }],
      },
    ],
  });
  await signInWithLevel(page, "N5");
  await submit(page, FUKUOKA_ESSAY);

  await expect(annotations(page)).toHaveCount(2);
  const essay = page.getByRole("region", { name: "Your Essay" });
  // Every character of both spans is highlighted; where they overlap, the Error shows.
  await expect(highlight(page, "とても")).toHaveClass(/annotation-suggestion/);
  await expect(essay.locator("mark.annotation-error").filter({ hasText: "上手" })).toBeVisible();
  await expect(essay.locator("mark.annotation-error").filter({ hasText: /^だ/ })).toBeVisible();
  // Each is numbered, linking to its entry.
  await expect(essay.getByRole("link", { name: "1", exact: true })).toHaveAttribute("href", /#annotation-/);
  await expect(essay.getByRole("link", { name: "2", exact: true })).toHaveAttribute("href", /#annotation-/);
});
