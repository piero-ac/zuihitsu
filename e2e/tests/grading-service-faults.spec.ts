import { expect, test, type Page } from "@playwright/test";
import { clearGradingFault, setGradingFault } from "../support/grading-fault";
import { signInWithLevel } from "../support/learner";

// What the Learner sees when the grading service is down or has dropped a Grammar Point.
// The faults are faked per browser (support/grading-fault.ts), so other tests are unaffected.

// Over 200字 (an N4 Essay). 松本 is unique to this file.
const MATSUMOTO_ESSAY =
  "先週の土曜日、私は家族と松本に行きました。松本には古くて大きいお城があります。朝早く家を出て、電車で三時間ぐらいかかりました。" +
  "お城の中は少し暗かったですが、上から見た町と山はとてもきれいでした。昼ご飯にそばを食べました。店の人はとても親切でした。" +
  "午後は町の中を歩いて、古い店をたくさん見ました。夕方、駅の近くの喫茶店でコーヒーを飲みました。" +
  "夜は家に帰って、家族と写真を見ながら話しました。来年の春にまた松本に行きたいと思います。次は友達といっしょに行くつもりです。";

function grammarPoints(page: Page) {
  return page.getByRole("list", { name: "Grammar Points" }).getByRole("listitem");
}

function essayBox(page: Page) {
  return page.getByRole("textbox", { name: "Essay" });
}

test("when the grading service can't be reached, no Prompt is made and the Learner can try again", async ({
  page,
}) => {
  await setGradingFault(page, "unreachable");
  await signInWithLevel(page, "N5");

  await expect(page.getByText("We couldn't prepare your Prompt. Please try again in a moment.")).toBeVisible();
  await expect(essayBox(page)).toHaveCount(0);

  // Back up: trying again gives a whole Prompt, Grammar Points included.
  await clearGradingFault(page);
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(grammarPoints(page)).toHaveCount(3);
  await expect(essayBox(page)).toBeVisible();
});

test("a New Prompt that can't be made keeps the Draft", async ({ page }) => {
  await signInWithLevel(page, "N5");
  await essayBox(page).fill("昨日は友達と公園へ行きました。");
  await expect(page.getByText("Draft saved")).toBeVisible();

  await setGradingFault(page, "unreachable");
  await page.getByRole("button", { name: "New Prompt" }).click();
  await page.getByRole("button", { name: "Discard Draft" }).click();
  await expect(page.getByText("We couldn't prepare your Prompt. Please try again in a moment.")).toBeVisible();

  await clearGradingFault(page);
  await page.reload();
  await expect(essayBox(page)).toHaveValue("昨日は友達と公園へ行きました。");
  await expect(grammarPoints(page)).toHaveCount(3);
});

test("a Grammar Point dropped since the Prompt was made is named, and swapping it lets the Essay be graded", async ({
  page,
}) => {
  await signInWithLevel(page, "N4");
  await expect(grammarPoints(page).filter({ hasText: "〜てみる" })).toHaveCount(1);
  await essayBox(page).fill(MATSUMOTO_ESSAY);

  await setGradingFault(page, { notLive: "te-miru" });
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(
    page.getByText(
      "〜てみる is no longer available. Swap it for another Grammar Point, then submit again. Your Essay is still here.",
    ),
  ).toBeVisible();
  await expect(essayBox(page)).toHaveValue(MATSUMOTO_ESSAY);

  await page.getByRole("button", { name: "Swap 〜てみる" }).click();
  await expect(grammarPoints(page).filter({ hasText: "〜てみる" })).toHaveCount(0);
  await expect(grammarPoints(page)).toHaveCount(3);
  await expect(essayBox(page)).toHaveValue(MATSUMOTO_ESSAY);

  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
});
