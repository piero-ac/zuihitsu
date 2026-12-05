import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";
import { scriptLlm } from "../support/stub-llm";

// The N5 Prompt from the seeded snapshot (e2e/fixtures/openjlpt): Vocab Items 旅行, 食べる, 写真, 友達;
// Grammar Points 〜ている, 〜てから, 〜たことがある; 100字 to 300字.

// 120字. 旅行 written in kana (りょこう), 食べる conjugated, no 写真.
const KYOTO_ESSAY =
  "きょねんの夏、友達と京都へりょこうしました。京都はとてもきれいな町でした。古いお寺や神社をたくさん見ました。" +
  "昼ごはんに、おいしいそばを食べました。夜は旅館にとまって、おふろに入りました。" +
  "また友達といっしょに京都へ行きたいです。来年は大阪にも行きたいと思います。";

// 123字. Uses every Vocab Item and every Grammar Point (〜ている, 〜てから, 〜たことがある).
const HOKKAIDO_ESSAY =
  "先月、友達と北海道へ旅行しました。北海道は初めてでしたが、友達は前に行ったことがありました。" +
  "ホテルに着いてから、おいしい魚やラーメンを食べました。有名な時計台の前で、写真をたくさんとりました。" +
  "友達は今もその写真を大切にしています。また冬に北海道へ行きたいと思います。";

function essayBox(page: Page) {
  return page.getByRole("textbox", { name: "Essay" });
}

function submitButton(page: Page) {
  return page.getByRole("button", { name: "Submit" });
}

function targetItem(page: Page, word: string) {
  return page.getByRole("region", { name: "Target Items" }).getByRole("listitem").filter({ hasText: word });
}

test("the Prompt shows its Vocab Items and length range, and they stay visible while writing", async ({ page }) => {
  await signInWithLevel(page, "N5");

  const prompt = page.getByRole("complementary", { name: "Prompt" });
  for (const word of ["旅行", "食べる", "写真", "友達"]) {
    await expect(prompt.getByText(word, { exact: true })).toBeVisible();
  }
  await expect(prompt.getByText("Minimum Length: 100字")).toBeVisible();
  await expect(prompt.getByText("Maximum Length: 300字")).toBeVisible();

  await essayBox(page).fill(HOKKAIDO_ESSAY.repeat(2));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(prompt.getByText("旅行", { exact: true })).toBeInViewport();
});

test("the counter counts only kana and kanji and gates Submit", async ({ page }) => {
  await signInWithLevel(page, "N5");
  const counter = page.getByTestId("length-counter");

  await expect(counter).toHaveText("0 / 100字");
  await expect(submitButton(page)).toBeDisabled();

  // Spaces, punctuation, Latin letters and digits don't count.
  await essayBox(page).fill("私は 2026年に、Tokyoへ行きました。");
  await expect(counter).toHaveText("10 / 100字");
  await expect(submitButton(page)).toBeDisabled();

  await essayBox(page).fill(KYOTO_ESSAY);
  await expect(counter).toHaveText("120 / 100字");
  await expect(submitButton(page)).toBeEnabled();

  await essayBox(page).fill(KYOTO_ESSAY.repeat(3));
  await expect(counter).toHaveText("360 / 100字");
  await expect(submitButton(page)).toBeDisabled();
  await expect(page.getByText("Too long: trim your Essay to 300字 or fewer.")).toBeVisible();

  await essayBox(page).fill(KYOTO_ESSAY.repeat(2));
  await expect(submitButton(page)).toBeEnabled();
  await expect(page.getByText("Too long")).toHaveCount(0);
});

test("a submitted Essay shows Satisfied, Attempted and Missing Target Items, and is saved", async ({ page }) => {
  // The LLM judges 食べる used wrongly; the rest of what was detected is correct.
  await scriptLlm(KYOTO_ESSAY, [
    { id: "2ba96bef9a", correct: true },
    { id: "86f67e2dc3", correct: false },
    { id: "72c525f37a", correct: true },
    { id: "5101640e7e", clear_attempt: false },
  ], { delayMs: 1500 }); // long enough to see the progress indicator
  await signInWithLevel(page, "N5");

  await essayBox(page).fill(KYOTO_ESSAY);
  await submitButton(page).click();
  // Filtered: `next dev` adds its own role="status" indicator ("Rendering...") at times.
  await expect(page.getByRole("status").filter({ hasText: "Grading your Essay…" })).toBeVisible();

  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await expect(targetItem(page, "旅行")).toContainText("Satisfied"); // written as りょこう
  await expect(targetItem(page, "友達")).toContainText("Satisfied");
  await expect(targetItem(page, "食べる")).toContainText("Attempted");
  await expect(targetItem(page, "写真")).toContainText("Missing");
  await expect(page.getByText("Not Complete")).toBeVisible();

  await page.reload();
  await expect(targetItem(page, "食べる")).toContainText("Attempted");
  await expect(page.getByText(KYOTO_ESSAY)).toBeVisible();
});

test("an Essay with every Target Item used correctly is Complete", async ({ page }) => {
  await signInWithLevel(page, "N5");

  await essayBox(page).fill(HOKKAIDO_ESSAY);
  await submitButton(page).click();

  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  for (const item of ["旅行", "食べる", "写真", "友達", "〜ている", "〜てから", "〜たことがある"]) {
    await expect(targetItem(page, item)).toContainText("Satisfied");
  }
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();
});
