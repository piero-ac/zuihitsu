import { expect, test, type Page } from "@playwright/test";
import { signInByMagicLink, signInWithLevel } from "../support/learner";

// Each test writes text unique to it, so a leaked Draft from another test can't make it pass.
function essayBox(page: Page) {
  return page.getByRole("textbox", { name: "Essay" });
}

async function writeAndWaitForSave(page: Page, text: string) {
  await essayBox(page).fill(text);
  await expect(page.getByText("Draft saved")).toBeVisible();
}

test("a Draft is saved while writing and comes back with its Prompt after closing the tab", async ({ context, page }) => {
  await signInWithLevel(page, "N5");
  const draft = "今日は友達と公園へ行きました。タブを閉じても消えません。";
  await writeAndWaitForSave(page, draft);
  await page.close();

  const again = await context.newPage();
  await again.goto("/prompt");

  await expect(essayBox(again)).toHaveValue(draft);
  const prompt = again.getByRole("complementary", { name: "Prompt" });
  await expect(prompt.getByText("旅行", { exact: true })).toBeVisible();
  await expect(prompt.getByText("Minimum Length: 100字")).toBeVisible();
  await expect(again.getByTestId("length-counter")).toHaveText("26 / 100字");
});

test("a Draft survives signing out and back in", async ({ page }) => {
  const email = await signInWithLevel(page, "N4");
  const draft = "サインアウトしても下書きは残ります。";
  await writeAndWaitForSave(page, draft);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await signInByMagicLink(page, email);

  await expect(page.getByRole("heading", { name: "Your Prompt" })).toBeVisible();
  await expect(essayBox(page)).toHaveValue(draft);
});

test("starting a new Prompt asks first: cancelling keeps the Draft", async ({ page }) => {
  await signInWithLevel(page, "N5");
  const draft = "新しいプロンプトはやめて、この下書きを続けます。";
  await writeAndWaitForSave(page, draft);

  await page.getByRole("button", { name: "New Prompt" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Discard your Draft?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Keep Draft" }).click();

  await expect(confirm).toBeHidden();
  await expect(essayBox(page)).toHaveValue(draft);
  await page.reload();
  await expect(essayBox(page)).toHaveValue(draft);
});

test("starting a new Prompt asks first: confirming discards the Draft", async ({ page }) => {
  await signInWithLevel(page, "N5");
  await writeAndWaitForSave(page, "この下書きは捨てて、新しいプロンプトで書きます。");

  await page.getByRole("button", { name: "New Prompt" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Discard your Draft?" });
  await confirm.getByRole("button", { name: "Discard Draft" }).click();

  await expect(confirm).toBeHidden();
  await expect(essayBox(page)).toHaveValue("");
  await expect(page.getByTestId("length-counter")).toHaveText("0 / 100字");
  await expect(page.getByRole("complementary", { name: "Prompt" })).toBeVisible();
  await page.reload();
  await expect(essayBox(page)).toHaveValue("");
});

test("submitting the Essay ends the Draft", async ({ page }) => {
  await signInWithLevel(page, "N5");
  // Over 100字, unique to this test.
  const essay =
    "先週の日曜日、友達と海へ旅行しました。朝早く電車に乗って、二時間ぐらいかかりました。" +
    "海はとても青くて、きれいでした。昼にカレーを食べました。たくさん写真もとりました。" +
    "夜はホテルでゆっくり休みました。また来年も友達と行きたいです。下書きはもう残りません。";
  await writeAndWaitForSave(page, essay);

  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();

  await page.goto("/prompt");
  await expect(essayBox(page)).toHaveValue("");
  await expect(page.getByTestId("length-counter")).toHaveText("0 / 100字");
});
