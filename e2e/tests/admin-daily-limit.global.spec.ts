import { expect, test, type Page } from "@playwright/test";
import { setClock } from "../support/clock";
import { signInAsAdmin, signInWithLevel } from "../support/learner";

// The daily limit is app-wide, so this file runs in the "global-config" project,
// after every other test (see playwright.config.ts), and puts the limit back.

test.describe.configure({ mode: "serial" });

const DEFAULT_LIMIT = "5";

// Uses every Vocab Item of the N5 Prompt; the stub LLM judges it Complete. 福岡 is unique to this file.
const FUKUOKA_ESSAY =
  "週末、友達と福岡へ旅行しました。福岡の海はとてもきれいでした。おいしいラーメンを食べました。" +
  "夜の町で写真をたくさんとりました。友達は写真がとても上手です。" +
  "次の日は山にのぼって、町を見ました。とても楽しい旅行でした。また福岡へ行きたいです。";

async function setLimit(admin: Page, value: string) {
  await admin.goto("/admin");
  const section = admin.getByRole("region", { name: "Daily grading limit" });
  await section.getByRole("spinbutton", { name: "Gradings per Learner per day" }).fill(value);
  await section.getByRole("button", { name: "Save" }).click();
  await expect(section.getByText("Saved")).toBeVisible();
  await admin.reload();
  await expect(section.getByRole("spinbutton", { name: "Gradings per Learner per day" })).toHaveValue(value);
}

test("the admin can change the daily grading limit, and it applies straight away", async ({ browser }) => {
  const admin = await browser.newPage();
  await signInAsAdmin(admin, 3);
  await admin.goto("/admin");
  await expect(
    admin.getByRole("region", { name: "Daily grading limit" }).getByRole("spinbutton", {
      name: "Gradings per Learner per day",
    }),
  ).toHaveValue(DEFAULT_LIMIT);

  const learner = await browser.newPage();
  try {
    await setClock(learner, "2032-06-01T09:00:00Z");
    await signInWithLevel(learner, "N5");
    await expect(learner.getByText("Gradings left today: 5 of 5")).toBeVisible();

    await setLimit(admin, "1");
    await learner.reload();
    await expect(learner.getByText("Gradings left today: 1 of 1")).toBeVisible();

    await learner.getByRole("textbox", { name: "Essay" }).fill(FUKUOKA_ESSAY);
    await learner.getByRole("button", { name: "Submit" }).click();
    await expect(learner.getByRole("heading", { name: "Your Grade" })).toBeVisible();
    await learner.getByRole("link", { name: "Back to your Prompt" }).click();
    await expect(learner.getByText("Gradings left today: 0 of 1")).toBeVisible();
    await learner.getByRole("textbox", { name: "Essay" }).fill(FUKUOKA_ESSAY);
    await expect(learner.getByRole("button", { name: "Submit" })).toBeDisabled();
    await expect(learner.getByText("You've used all 1 gradings for today.")).toBeVisible();

    // Raising it lets the Learner submit again the same day.
    await setLimit(admin, "3");
    await learner.reload();
    await expect(learner.getByText("Gradings left today: 2 of 3")).toBeVisible();
  } finally {
    await setLimit(admin, DEFAULT_LIMIT);
  }
});

test("the daily grading limit must be a whole number of 0 or more", async ({ browser }) => {
  const admin = await browser.newPage();
  await signInAsAdmin(admin, 4);
  await admin.goto("/admin");
  const section = admin.getByRole("region", { name: "Daily grading limit" });
  const input = section.getByRole("spinbutton", { name: "Gradings per Learner per day" });
  await input.fill("-2");
  await section.getByRole("button", { name: "Save" }).click();
  await expect(section.getByRole("alert")).toContainText("whole number of 0 or more");
  await admin.reload();
  await expect(input).toHaveValue(DEFAULT_LIMIT);
});
