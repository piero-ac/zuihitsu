import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";
import { scriptLlm } from "../support/stub-llm";

// The N5 Prompt from the seeded snapshot (100字 to 300字): 4 Vocab Items and 〜ている, 〜てから, 〜たことがある. Each test uses its own Essay so
// stub scripts from parallel tests don't collide.

// 118字. Uses every Target Item, so Complete.
const NARA_ESSAY =
  "先週、友達と奈良へ旅行しました。奈良へ行ったことがなかったので、とても楽しみにしていました。" +
  "奈良公園に着いてから、しかにせんべいをあげました。お寺の前で写真をたくさんとりました。" +
  "昼ごはんにうどんを食べました。とても楽しい一日でした。また奈良へ行きたいです。";

// Just over 100字.
const OKINAWA_ESSAY =
  "夏休みに、友達と沖縄へ旅行しました。沖縄の海はとても青くて、きれいでした。毎日海でおよぎました。" +
  "夜はおいしい沖縄料理を食べました。きれいな夕日の写真もとりました。とても楽しかったです。" +
  "天気もとてもよかったです。また沖縄へ行きたいです。";

function essayBox(page: Page) {
  return page.getByRole("textbox", { name: "Essay" });
}

function submitButton(page: Page) {
  return page.getByRole("button", { name: "Submit" });
}

test("a malformed LLM response is retried once, and the retry's Grade is shown", async ({ page }) => {
  await scriptLlm(NARA_ESSAY, null, { fail: ["malformed"] });
  await signInWithLevel(page, "N5");

  await essayBox(page).fill(NARA_ESSAY);
  await submitButton(page).click();

  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Back to your Prompt" }).click();
  await expect(page.getByText("Gradings left today: 4 of 5")).toBeVisible();
});

test("if the retry also fails, the Essay is kept and the attempt doesn't count", async ({ page }) => {
  await scriptLlm(OKINAWA_ESSAY, null, { fail: ["malformed", "error"] });
  await signInWithLevel(page, "N5");
  await expect(page.getByText("Gradings left today: 5 of 5")).toBeVisible();

  await essayBox(page).fill(OKINAWA_ESSAY);
  await submitButton(page).click();

  await expect(page.getByText("Grading failed, try again.")).toBeVisible();
  await expect(essayBox(page)).toHaveValue(OKINAWA_ESSAY);
  await expect(page.getByText("Gradings left today: 5 of 5")).toBeVisible();

  // The stub has used up its failures, so trying again now succeeds.
  await submitButton(page).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await page.getByRole("link", { name: "Back to your Prompt" }).click();
  await expect(page.getByText("Gradings left today: 4 of 5")).toBeVisible();
});
