import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";

// The seeded snapshot (e2e/fixtures/openjlpt) has three N4 Grammar Points, all
// with live Detection Rules, so an N4 Prompt shows exactly these:
// 〜てしまう / 〜ちゃう, 〜てみる, 〜かもしれない.

// Uses each Grammar Point, in several forms (てしまいました, 飲んじゃいました,
// 作ってみたら), and both N4 Vocab Items.
const POTTERY_ESSAY =
  "先月から、週末に陶芸教室に通っています。初めての日、先生と他の生徒にあいさつしました。みんな優しくて、すぐに仲良くなりました。" +
  "最初は小さいお皿を作ってみました。でも、力を入れすぎて、形が変になってしまいました。二回目は湯のみを作ってみたら、少し上手にできました。" +
  "焼いている間に、先生がお茶をいれてくれました。おいしくて、そのお茶を全部飲んじゃいました。来月はもっと大きい花びんを作るつもりです。" +
  "難しいかもしれませんが、がんばります。教室の窓から見える山もきれいで、ここに来ると心が落ち着きます。";

// Only near misses: しまう "put away" without 〜て, 見る "see" without 〜て,
// and no かもしれない.
const DRAWER_ESSAY =
  "毎晩、寝る前に机の上を片付けます。使ったペンやノートを、全部引き出しにしまいます。昨日は古い手紙を一枚ずつ読んで、木の箱にしまいました。" +
  "箱の中には、子供のころの絵もありました。祖母と一緒に海の絵を見たことを思い出しました。その絵は今、私の部屋のかべにかけてあります。" +
  "片付けが終わると、部屋が広く見えます。明日は本だなをきれいにします。片付けをすると、気持ちもすっきりします。" +
  "引き出しの中も、とてもきれいになりました。それから、祖母に手紙を書こうと思います。きっと喜んでくれるでしょう。";

const GRAMMAR_POINTS = ["〜てしまう / 〜ちゃう", "〜てみる", "〜かもしれない"];

function gradedItem(page: Page, text: string) {
  return page.getByRole("region", { name: "Target Items" }).getByRole("listitem").filter({ hasText: text });
}

async function submit(page: Page, essay: string) {
  await page.getByRole("textbox", { name: "Essay" }).fill(essay);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
}

test("an N4 Learner gets N4 Grammar Points, and the ones used in the Essay are Satisfied", async ({ page }) => {
  await signInWithLevel(page, "N4");
  const promptGrammarPoints = page.getByRole("list", { name: "Grammar Points" }).getByRole("listitem");
  await expect(promptGrammarPoints).toHaveCount(3);
  for (const pattern of GRAMMAR_POINTS) {
    await expect(promptGrammarPoints.filter({ hasText: pattern })).toHaveCount(1);
  }

  await submit(page, POTTERY_ESSAY);

  for (const pattern of GRAMMAR_POINTS) {
    await expect(gradedItem(page, pattern)).toContainText("Satisfied");
  }
});

test("near misses, like putting something away (しまう without 〜て), leave the N4 Grammar Points Missing",async ({ page }) => {
  await signInWithLevel(page, "N4");
  await submit(page, DRAWER_ESSAY);

  for (const pattern of GRAMMAR_POINTS) {
    await expect(gradedItem(page, pattern)).toContainText("Missing");
  }
  await expect(page.getByText("Not Complete")).toBeVisible();
});
