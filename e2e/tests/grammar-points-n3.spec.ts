import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";

// The seeded snapshot (e2e/fixtures/openjlpt) has three N3 Grammar Points, all
// with live Detection Rules, so an N3 Prompt shows exactly these:
// 〜にとって, 〜ずに, 〜たびに.
const GRAMMAR_POINTS = ["〜にとって", "〜ずに", "〜たびに"];

// 337字. Uses each Grammar Point (and every N3 Vocab Item): にとって twice,
// ずに three times (眠らずに, 休まずに, 急がずに), たびに three times.
// The Prompt's one Vocab Item from N4 (the level below) is picked at random, so a sentence
// using it is appended (see N4_SENTENCES).
const LIGHTHOUSE_ESSAY =
  "私の祖父は、海の近くの小さな村で灯台守をしていた。祖父にとって、灯台の明かりは村の人たちの命を守る大切なものだった。" +
  "嵐の夜も、祖父は眠らずに明かりを見ていたそうだ。船が港に戻ってくるたびに、祖父は大きく手を振って合図を送った。" +
  "船の人たちも、汽笛を鳴らして挨拶を返した。子供のころ、私は夏休みのたびに祖父の家に泊まった。" +
  "祖父は口数が少なかったが、私が話すと、いつも最後まで黙って聞いてくれた。どんな相手にも、祖父は丁寧な言葉で話した。" +
  "ある晩、私は祖父に「どうして毎晩休まずに働くの」と聞いた。祖父は笑って、「海で働く人にとって、この光は家の窓と同じなんだよ」と答えた。" +
  "今、灯台は機械で動いていて、祖父のような仕事はもうない。それでも、私は海の近くを通るたびに、あの温かい光を思い出す。" +
  "そして、迷ったときには、急がずにゆっくり考えようと決めている。";

// A plain-form sentence for each N4 word in the seeded snapshot, none using a Grammar Point.
const N4_SENTENCES: Record<string, string> = {
  間: "祖父と過ごした夏の間のことは、今もよく覚えている。",
  あいさつする: "祖父は会う人みんなにあいさつするのが好きだった。",
  会議: "村の会議でも、祖父の意見は大切にされた。",
  科学: "祖父は科学の本を読むのも好きだった。",
  季節: "季節が変わっても、祖父の仕事は同じだった。",
  教会: "灯台の近くには小さな教会もあった。",
  空港: "今は空港から村までバスで行ける。",
  趣味: "祖父の趣味は、船の絵をかくことだった。",
  小説: "私はいつか祖父の話を小説に書きたい。",
  歴史: "灯台の歴史について、祖父はよく話してくれた。",
};

function gradedItem(page: Page, text: string) {
  return page.getByRole("region", { name: "Target Items" }).getByRole("listitem").filter({ hasText: text });
}

test("an N3 Essay using the N3 Grammar Points has them detected and Satisfied", async ({ page }) => {
  await signInWithLevel(page, "N3");
  const prompt = page.getByRole("list", { name: "Grammar Points" }).getByRole("listitem");
  await expect(prompt).toHaveCount(3);
  for (const pattern of GRAMMAR_POINTS) {
    await expect(prompt.filter({ hasText: pattern })).toHaveCount(1);
  }

  // The fourth Vocab Item is from N4 (the level below); use it too, so the Essay can be Complete.
  const vocab = await page.getByRole("list", { name: "Vocab Items" }).locator('span[lang="ja"]').allInnerTexts();
  const n4Word = vocab.find((w) => w in N4_SENTENCES);
  expect(n4Word, `an N4 word in ${vocab.join(", ")}`).toBeDefined();

  await page.getByRole("textbox", { name: "Essay" }).fill(LIGHTHOUSE_ESSAY + N4_SENTENCES[n4Word!]);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();

  for (const pattern of GRAMMAR_POINTS) {
    await expect(gradedItem(page, pattern)).toContainText("Satisfied");
  }
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();
});
