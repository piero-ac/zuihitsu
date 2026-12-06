import { expect, test, type Page } from "@playwright/test";
import { setClock } from "../support/clock";
import { signInByMagicLink, signInWithLevel } from "../support/learner";

// The N5 Prompt from the seeded snapshot: 旅行, 食べる, 写真, 友達 and 〜ている, 〜てから, 〜たことがある; 100字 to 300字.
// Under the unscripted stub LLM, every detected Target Item is judged correct.

// 120字. No 写真, so Not Complete.
const KYOTO_ESSAY =
  "きょねんの夏、友達と京都へりょこうしました。京都はとてもきれいな町でした。古いお寺や神社をたくさん見ました。" +
  "昼ごはんに、おいしいそばを食べました。夜は旅館にとまって、おふろに入りました。" +
  "また友達といっしょに京都へ行きたいです。来年は大阪にも行きたいと思います。";

// 123字. Uses every Target Item (Vocab Items and 〜ている, 〜てから, 〜たことがある), so Complete.
const HOKKAIDO_ESSAY =
  "先月、友達と北海道へ旅行しました。北海道は初めてでしたが、友達は前に行ったことがありました。" +
  "ホテルに着いてから、おいしい魚やラーメンを食べました。有名な時計台の前で、写真をたくさんとりました。" +
  "友達は今もその写真を大切にしています。また冬に北海道へ行きたいと思います。";

async function submitEssay(page: Page, text: string) {
  await page.goto("/prompt");
  await page.getByRole("textbox", { name: "Essay" }).fill(text);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
}

async function openHistory(page: Page) {
  await page.goto("/prompt");
  await page.getByRole("link", { name: "Your Essays" }).click();
  await expect(page.getByRole("heading", { name: "Your Essays" })).toBeVisible();
}

function historyEntries(page: Page) {
  return page.getByRole("list", { name: "Past Essays" }).getByRole("listitem");
}

const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

test("the history lists past Essays newest first, with date and Complete status", async ({ page }) => {
  await signInWithLevel(page, "N5");
  await openHistory(page);
  await expect(page.getByText("You haven't submitted any Essays yet.")).toBeVisible();

  await submitEssay(page, KYOTO_ESSAY);
  await submitEssay(page, HOKKAIDO_ESSAY);
  await openHistory(page);

  const entries = historyEntries(page);
  await expect(entries).toHaveCount(2);
  await expect(entries.nth(0)).toContainText("先月、友達と北海道へ");
  await expect(entries.nth(0)).toContainText(today());
  await expect(entries.nth(0).getByText("Complete", { exact: true })).toBeVisible();
  await expect(entries.nth(1)).toContainText("きょねんの夏、友達と");
  await expect(entries.nth(1)).toContainText(today());
  await expect(entries.nth(1).getByText("Not Complete", { exact: true })).toBeVisible();
});

test("an Essay is dated by the app's clock", async ({ page }) => {
  await setClock(page, "2031-03-10T12:00:00Z");
  await signInWithLevel(page, "N5");
  await submitEssay(page, KYOTO_ESSAY);
  await openHistory(page);
  await expect(historyEntries(page).first()).toContainText("10 March 2031");
});

test("opening a past Essay shows its text and Grade, read-only", async ({ page }) => {
  await signInWithLevel(page, "N5");
  await submitEssay(page, KYOTO_ESSAY);
  await openHistory(page);

  await historyEntries(page).first().getByRole("link").click();

  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await expect(page.getByText(KYOTO_ESSAY)).toBeVisible();
  // The history page stays mounted (hidden) after navigating away, so look only at what's visible.
  await expect(page.getByText("Not Complete").filter({ visible: true })).toBeVisible();
  const targetItems = page.getByRole("region", { name: "Target Items" });
  await expect(targetItems.getByRole("listitem").filter({ hasText: "写真" })).toContainText("Missing");
  await expect(targetItems.getByRole("listitem").filter({ hasText: "旅行" })).toContainText("Satisfied");
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /submit|revise|edit/i })).toHaveCount(0);
});

test("deleting an Essay asks for confirmation, then removes it for good", async ({ page }) => {
  await signInWithLevel(page, "N5");
  await submitEssay(page, KYOTO_ESSAY);
  await submitEssay(page, HOKKAIDO_ESSAY);
  const hokkaidoUrl = page.url();

  await page.getByRole("button", { name: "Delete this Essay" }).click();
  await expect(page.getByText("Delete this Essay and its Grade permanently?")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();

  await page.getByRole("button", { name: "Delete this Essay" }).click();
  await page.getByRole("button", { name: "Yes, delete it" }).click();

  await expect(page.getByRole("heading", { name: "Your Essays" })).toBeVisible();
  await expect(historyEntries(page)).toHaveCount(1);
  await expect(historyEntries(page).first()).toContainText("きょねんの夏、友達と");

  await page.goto(hokkaidoUrl);
  await expect(page.getByText(HOKKAIDO_ESSAY)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your Grade" })).toHaveCount(0);
});

test("deleting the account asks for confirmation, signs out, and a later sign-in starts fresh", async ({ page }) => {
  const email = await signInWithLevel(page, "N5");
  await submitEssay(page, HOKKAIDO_ESSAY);

  await page.goto("/prompt");
  await page.getByRole("link", { name: "Account" }).click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText(/permanently deletes your account and all your Essays/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();

  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Yes, delete my account" }).click();

  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await page.goto("/prompt");
  await expect(page).toHaveURL(/\/sign-in$/);

  await signInByMagicLink(page, email);
  await expect(page.getByRole("heading", { name: "Choose your Learner Level" })).toBeVisible();
  await page.getByRole("radio", { name: "N5" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  // Wait for the level to be saved: navigating away sooner can abort it.
  await expect(page.getByRole("heading", { name: "Your Prompt" })).toBeVisible();
  await openHistory(page);
  await expect(historyEntries(page)).toHaveCount(0);
  await expect(page.getByText("You haven't submitted any Essays yet.")).toBeVisible();
});
