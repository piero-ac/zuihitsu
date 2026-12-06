import { expect, test, type Page } from "@playwright/test";
import { setClock } from "../support/clock";
import { signInWithLevel } from "../support/learner";
import { scriptLlm } from "../support/stub-llm";

// Default daily grading limit: 5 (stored configuration, resets at 00:00 UTC).

// Uses every Vocab Item of the hard-coded N5 Prompt; the stub LLM judges it Complete.
const KOBE_ESSAY =
  "週末、友達と神戸へ旅行しました。神戸の港はとてもきれいでした。おいしい肉を食べました。" +
  "夜の港で写真をたくさんとりました。友達は写真がとても上手です。" +
  "次の日は山にのぼって、町を見ました。とても楽しい旅行でした。また神戸へ行きたいです。";

function essayBox(page: Page) {
  return page.getByRole("textbox", { name: "Essay" });
}

function submitButton(page: Page) {
  return page.getByRole("button", { name: "Submit" });
}

async function submitAndGetGraded(page: Page) {
  await essayBox(page).fill(KOBE_ESSAY);
  await submitButton(page).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await page.getByRole("link", { name: "Back to your Prompt" }).click();
  await expect(page.getByRole("heading", { name: "Your Prompt" })).toBeVisible();
}

test("two Submits racing for the last grading of the day get only one Grade", async ({ page, context }) => {
  // Its own Essay, so the slow stub script below doesn't touch other tests.
  const RACE_ESSAY = KOBE_ESSAY.replace("神戸の港", "神戸の古い港");
  await scriptLlm(RACE_ESSAY, null, { delayMs: 3_000 });
  await setClock(page, "2031-04-20T09:00:00Z");
  await signInWithLevel(page, "N5");
  for (const left of [4, 3, 2, 1]) {
    await submitAndGetGraded(page);
    await expect(page.getByText(`Gradings left today: ${left} of 5`)).toBeVisible();
  }

  // A second tab on the same Prompt, also showing one grading left.
  const other = await context.newPage();
  await other.goto("/prompt");
  await expect(other.getByText("Gradings left today: 1 of 5")).toBeVisible();

  await essayBox(page).fill(RACE_ESSAY);
  await essayBox(other).fill(RACE_ESSAY);
  await submitButton(page).click();
  await expect(page.getByText("Grading your Essay…")).toBeVisible();
  await submitButton(other).click();

  await expect(
    other.getByText("You've used all 5 gradings for today. Grading is available again at 00:00 UTC"),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await page.goto("/essays");
  await expect(page.getByRole("list", { name: "Past Essays" }).getByRole("listitem")).toHaveCount(5);
});

test("at the daily limit Submit is blocked until the next day", async ({ page }) => {
  await setClock(page, "2031-03-10T21:30:00Z");
  await signInWithLevel(page, "N5");
  await expect(page.getByText("Gradings left today: 5 of 5")).toBeVisible();

  for (const left of [4, 3, 2, 1, 0]) {
    await submitAndGetGraded(page);
    await expect(page.getByText(`Gradings left today: ${left} of 5`)).toBeVisible();
  }

  await essayBox(page).fill(KOBE_ESSAY);
  await expect(submitButton(page)).toBeDisabled();
  await expect(
    page.getByText("You've used all 5 gradings for today. Grading is available again at 00:00 UTC, in 3 hours."),
  ).toBeVisible();

  // Still the same day, just before midnight.
  await setClock(page, "2031-03-10T23:59:00Z");
  await page.reload();
  await expect(page.getByText("Gradings left today: 0 of 5")).toBeVisible();
  await expect(page.getByText("Grading is available again at 00:00 UTC, in 1 minute.")).toBeVisible();

  // The next day the limit has reset.
  await setClock(page, "2031-03-11T00:05:00Z");
  await page.reload();
  await expect(page.getByText("Gradings left today: 5 of 5")).toBeVisible();
  await essayBox(page).fill(KOBE_ESSAY);
  await expect(submitButton(page)).toBeEnabled();
  await submitAndGetGraded(page);
  await expect(page.getByText("Gradings left today: 4 of 5")).toBeVisible();
});
