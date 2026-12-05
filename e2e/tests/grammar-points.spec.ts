import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";

// The seeded snapshot (e2e/fixtures/openjlpt) has three N5 Grammar Points, all
// with live Detection Rules, so an N5 Prompt shows exactly these:
// 〜ている, 〜てから, 〜たことがある.

// 122字. Uses each Grammar Point (and every Vocab Item).
const STUDY_ESSAY =
  "私は毎日、日本語を勉強しています。朝ご飯を食べてから、三十分ぐらい本を読みます。去年の夏、友達と奈良へ旅行しました。" +
  "奈良で古いお寺の写真をたくさんとりました。でも、北海道へは行ったことがありません。来年は友達と北海道へ行きたいです。" +
  "日本語がもっと上手になりたいです。";

// 110字. Only near misses: いる "be (somewhere)" without 〜て, から "because",
// and the dictionary form + ことがある "sometimes".
const CAT_ESSAY =
  "私の家には小さい猫がいます。名前はタマです。タマは毎日よく寝ます。日曜日は、私も昼まで寝ることがあります。" +
  "今日は雨だから、どこにも行きません。家で友達に手紙を書きます。タマはいつも私のそばにいます。とてもかわいい猫です。" +
  "私はタマが大好きです。";

const GRAMMAR_POINTS = ["〜ている", "〜てから", "〜たことがある"];

function promptGrammarPoint(page: Page, pattern: string) {
  return page.getByRole("list", { name: "Grammar Points" }).getByRole("listitem").filter({ hasText: pattern });
}

function gradedItem(page: Page, text: string) {
  return page.getByRole("region", { name: "Target Items" }).getByRole("listitem").filter({ hasText: text });
}

async function submit(page: Page, essay: string) {
  await page.getByRole("textbox", { name: "Essay" }).fill(essay);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
}

test("the Prompt shows Grammar Points at the Learner Level, with meaning and how each attaches", async ({ page }) => {
  await signInWithLevel(page, "N5");

  await expect(page.getByRole("list", { name: "Grammar Points" }).getByRole("listitem")).toHaveCount(3);
  for (const pattern of GRAMMAR_POINTS) {
    await expect(promptGrammarPoint(page, pattern)).toHaveCount(1);
  }
  await expect(promptGrammarPoint(page, "〜ている")).toContainText("Verb-te + いる");
  await expect(promptGrammarPoint(page, "〜ている")).toContainText("be doing (ongoing action)");
  await expect(promptGrammarPoint(page, "〜たことがある")).toContainText("Verb-ta + ことがある");
});

test("an N3 Learner gets no N5 Grammar Points", async ({ page }) => {
  await signInWithLevel(page, "N3");
  for (const pattern of GRAMMAR_POINTS) {
    await expect(page.getByText(pattern)).toHaveCount(0);
  }
});

test("Grammar Points used in the Essay are Satisfied", async ({ page }) => {
  await signInWithLevel(page, "N5");
  await submit(page, STUDY_ESSAY);

  for (const pattern of GRAMMAR_POINTS) {
    await expect(gradedItem(page, pattern)).toContainText("Satisfied");
  }
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();
});

test("a near miss leaves a Grammar Point Missing", async ({ page }) => {
  await signInWithLevel(page, "N5");
  await submit(page, CAT_ESSAY);

  for (const pattern of GRAMMAR_POINTS) {
    await expect(gradedItem(page, pattern)).toContainText("Missing");
  }
  await expect(gradedItem(page, "友達")).toContainText("Satisfied");
  await expect(page.getByText("Not Complete")).toBeVisible();
});
