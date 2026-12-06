import { expect, test, type Page } from "@playwright/test";
import { signInAsAdmin, signInWithLevel } from "../support/learner";
import { scriptLlm } from "../support/stub-llm";

// 広島 is unique to this file, since stub scripts are global.
const HIROSHIMA_ESSAY =
  "先週、友達と広島へ旅行しました。海がとてもきれいでした。毎日おいしいお好み焼きを食べました。" +
  "島で写真をたくさんとりました。友達は写真がとても上手です。夜はホテルでゆっくりしました。" +
  "また広島に行きたいと思います。とても楽しい旅行でした。";

async function expectNotFound(page: Page) {
  await page.goto("/admin");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Admin" })).toHaveCount(0);
}

test("only allow-listed admins can reach the admin page", async ({ page }) => {
  // Signed out.
  await expectNotFound(page);

  // A Learner who isn't on the allow-list.
  await signInWithLevel(page, "N4");
  await expectNotFound(page);

  // An allow-listed admin.
  await page.context().clearCookies();
  await signInAsAdmin(page, 1);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Reports" })).toBeVisible();
});

test("the admin page lists Reports newest first with their Essay context, and each can be marked reviewed", async ({
  browser,
}) => {
  const learner = await browser.newPage();
  await scriptLlm(HIROSHIMA_ESSAY, null, {
    annotations: [
      {
        quote: "お好み焼き",
        category: "word_choice",
        severity: "error",
        explanation: "お好み焼き is above N5.",
        alternatives: [{ text: "りょうり" }],
      },
      {
        quote: "ゆっくりしました",
        category: "naturalness",
        severity: "suggestion",
        explanation: "休みました sounds more natural here.",
        alternatives: [{ text: "休みました" }],
      },
    ],
  });
  await signInWithLevel(learner, "N5");
  await learner.getByRole("textbox", { name: "Essay" }).fill(HIROSHIMA_ESSAY);
  await learner.getByRole("button", { name: "Submit" }).click();
  await expect(learner.getByRole("heading", { name: "Your Grade" })).toBeVisible();

  const okonomiyaki = learner.getByRole("article").filter({ hasText: "お好み焼き is above N5." });
  await okonomiyaki.getByRole("button", { name: "Report" }).click();
  await okonomiyaki.getByRole("textbox", { name: "Comment (optional)" }).fill("お好み焼き is a dish name, so it's fine.");
  await okonomiyaki.getByRole("button", { name: "Send Report" }).click();
  await expect(okonomiyaki.getByText("Reported", { exact: true })).toBeVisible();

  const yukkuri = learner.getByRole("article").filter({ hasText: "休みました sounds more natural here." });
  await yukkuri.getByRole("button", { name: "Report" }).click();
  await yukkuri.getByRole("button", { name: "Send Report" }).click();
  await expect(yukkuri.getByText("Reported", { exact: true })).toBeVisible();
  await learner.close();

  const page = await browser.newPage();
  await signInAsAdmin(page, 2);
  await page.goto("/admin");
  const reports = page.getByRole("region", { name: "Reports" }).getByRole("article");

  // Newest first: the second Report comes before the first.
  const texts = await reports.allInnerTexts();
  const first = texts.findIndex((t) => t.includes("お好み焼き is above N5."));
  const second = texts.findIndex((t) => t.includes("休みました sounds more natural here."));
  expect(first).toBeGreaterThanOrEqual(0);
  expect(second).toBeGreaterThanOrEqual(0);
  expect(second).toBeLessThan(first);

  const withComment = reports.filter({ hasText: "お好み焼き is above N5." });
  await expect(withComment).toContainText("Error");
  await expect(withComment).toContainText("Word choice");
  await expect(withComment).toContainText("Learner Level N5");
  await expect(withComment).toContainText("お好み焼き is a dish name, so it's fine.");
  // The surrounding Essay text, with the Annotation's span marked.
  await expect(withComment).toContainText("毎日おいしいお好み焼きを食べました");
  await expect(withComment.locator("mark")).toHaveText("お好み焼き");
  await expect(withComment).toContainText("Not reviewed");

  const noComment = reports.filter({ hasText: "休みました sounds more natural here." });
  await expect(noComment).toContainText("Suggestion");
  await expect(noComment).toContainText("No comment");
  await expect(noComment.locator("mark")).toHaveText("ゆっくりしました");

  await noComment.getByRole("button", { name: "Mark reviewed" }).click();
  await expect(noComment.getByText("Reviewed", { exact: true })).toBeVisible();
  await expect(noComment.getByRole("button", { name: "Mark reviewed" })).toHaveCount(0);

  await page.reload();
  await expect(noComment.getByText("Reviewed", { exact: true })).toBeVisible();
  await expect(withComment).toContainText("Not reviewed");
  await expect(withComment.getByRole("button", { name: "Mark reviewed" })).toBeVisible();
});
