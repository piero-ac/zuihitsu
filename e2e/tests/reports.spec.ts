import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";
import { scriptLlm } from "../support/stub-llm";

// Each Essay has a city unique to its test (札幌, 京都), since stub scripts are global.
// Both use every Target Item of the N5 Prompt (旅行, 食べる, 写真, 友達; 〜ている, 〜てから, 〜たことがある).

const SAPPORO_ESSAY =
  "先週、友達と札幌へ旅行しました。札幌へは行ったことがありませんでした。雪がとてもきれいでした。" +
  "毎日おいしいラーメンを食べました。雪の町で写真をたくさんとりました。友達は今もその写真を大切にしています。" +
  "ホテルに着いてから、夜はゆっくりしました。また札幌に行きたいと思います。";

const KYOTO_ESSAY =
  "先月、友達と京都へ旅行しました。京都へ行ったことがなかったので、楽しみにしていました。" +
  "お寺がとてもきれいでした。毎日おいしいとうふを食べました。古いお寺で写真をたくさんとりました。" +
  "旅館に着いてから、夜はゆっくりしました。また京都に行きたいと思います。";

function annotation(page: Page, text: string) {
  return page.getByRole("region", { name: "Annotations" }).getByRole("article").filter({ hasText: text });
}

async function submit(page: Page, essay: string) {
  await page.getByRole("textbox", { name: "Essay" }).fill(essay);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
}

async function report(page: Page, annotationText: string, comment?: string) {
  const a = annotation(page, annotationText);
  await a.getByRole("button", { name: "Report" }).click();
  if (comment) await a.getByRole("textbox", { name: "Comment (optional)" }).fill(comment);
  await a.getByRole("button", { name: "Send Report" }).click();
  await expect(a.getByText("Reported", { exact: true })).toBeVisible();
}

test("a Learner can Report an Annotation with a comment; it shows as reported, also from history", async ({ page }) => {
  await scriptLlm(SAPPORO_ESSAY, null, {
    annotations: [
      {
        quote: "ゆっくりしました",
        category: "naturalness",
        severity: "suggestion",
        explanation: "Correct, but 休みました is more common here.",
        alternatives: [{ text: "休みました" }],
      },
      {
        quote: "ラーメン",
        category: "word_choice",
        severity: "error",
        explanation: "ラーメン is not a word at N5.",
        alternatives: [{ text: "めん" }],
      },
    ],
  });
  await signInWithLevel(page, "N5");
  await submit(page, SAPPORO_ESSAY);

  await expect(annotation(page, "ラーメン").getByText("Reported", { exact: true })).toHaveCount(0);
  await report(page, "ラーメン", "ラーメン is a normal word, this isn't wrong.");

  // Only that Annotation is reported.
  await expect(annotation(page, "ゆっくりしました").getByText("Reported", { exact: true })).toHaveCount(0);
  await expect(annotation(page, "ゆっくりしました").getByRole("button", { name: "Report" })).toBeVisible();

  // Reporting never changes the Grade.
  await page.reload();
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();
  for (const word of ["旅行", "食べる", "写真", "友達"]) {
    await expect(
      page.getByRole("region", { name: "Target Items" }).getByRole("listitem").filter({ hasText: word }),
    ).toContainText("Satisfied");
  }
  await expect(page.getByRole("region", { name: "Annotations" }).getByRole("article")).toHaveCount(2);
  const reported = annotation(page, "ラーメン");
  await expect(reported).toContainText("Error");
  await expect(reported).toContainText("ラーメン is not a word at N5.");
  await expect(reported.getByText("Reported", { exact: true })).toBeVisible();
  await expect(reported.getByRole("button", { name: "Report" })).toHaveCount(0);

  // The marker stays when the Essay is opened from history.
  await page.goto("/essays");
  await page.getByRole("link", { name: /札幌/ }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await expect(annotation(page, "ラーメン").getByText("Reported", { exact: true })).toBeVisible();
  await expect(annotation(page, "ゆっくりしました").getByText("Reported", { exact: true })).toHaveCount(0);
});

test("a Learner can Report an Annotation without a comment", async ({ page }) => {
  await scriptLlm(KYOTO_ESSAY, null, {
    annotations: [
      {
        quote: "とうふ",
        category: "kanji_spelling",
        severity: "error",
        explanation: "Write 豆腐 in kanji.",
        alternatives: [{ text: "豆腐", above_level: true }],
      },
    ],
  });
  await signInWithLevel(page, "N5");
  await submit(page, KYOTO_ESSAY);

  await report(page, "とうふ");
  await page.reload();
  await expect(annotation(page, "とうふ").getByText("Reported", { exact: true })).toBeVisible();
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();
});
