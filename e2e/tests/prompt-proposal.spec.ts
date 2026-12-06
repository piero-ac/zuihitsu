import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";
import { scriptLlm } from "../support/stub-llm";

// The seeded snapshot (e2e/fixtures/openjlpt) has 4 N5 words, 10 N4 words and 4 N3 words.
// A Prompt asks for 4 Vocab Items: at N4 and N3, 3 at the Learner Level and 1 from the level below.
const N5_WORDS = ["旅行", "食べる", "写真", "友達"];
// N4 nouns easy to drop into an Essay, with their OpenJLPT ids (for scripting the stub LLM).
const N4_NOUNS: Record<string, string> = {
  会議: "83af91b7eb",
  科学: "ea150f3d48",
  季節: "a1afb31e7b",
  教会: "7a7b79370f",
  空港: "0f74a8f3a4",
  趣味: "7c6d792073",
  小説: "689dc7a66e",
  歴史: "bcb7922671",
};

function promptList(page: Page, name: "Vocab Items" | "Grammar Points") {
  return page.getByRole("list", { name }).getByRole("listitem");
}

/** The words of the Prompt's Vocab Items, in order. */
async function vocabWords(page: Page): Promise<string[]> {
  return promptList(page, "Vocab Items")
    .locator('span[lang="ja"]')
    .allInnerTexts();
}

function essayBox(page: Page) {
  return page.getByRole("textbox", { name: "Essay" });
}

/** Starts a new Prompt and reloads, so the page shows it. */
async function newPrompt(page: Page) {
  const done = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/prompt"));
  await page.getByRole("button", { name: "New Prompt" }).click();
  await done;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your Prompt" })).toBeVisible();
}

test("after an Essay where a Vocab Item was Attempted, the next Prompts include it", async ({ page }) => {
  await signInWithLevel(page, "N4");
  const words = await vocabWords(page);
  const word = words.find((w) => w in N4_NOUNS);
  expect(word, `an N4 noun in ${words.join(", ")}`).toBeDefined();
  const attempted = word!;

  // 宇都宮 is unique to this test, since stub scripts are global. Over 200字, uses only `attempted`.
  const essay =
    `今日は${attempted}について書きます。` +
    "先週の土曜日、私は宇都宮に行きました。宇都宮はぎょうざが有名な町です。駅の前の店で、ぎょうざをたくさん買いました。" +
    "店の人はとても親切で、町の古い話を教えてくれました。昼から雨がふりましたが、かさを持っていたので大丈夫でした。" +
    "夕方、町の中を歩きました。小さい公園や川があって、静かでいい所でした。夜は家に帰って、家族と晩ご飯にしました。" +
    "母はぎょうざがとても好きなので、喜んでくれました。来月もまた宇都宮に行きたいと思います。次は兄といっしょに行くつもりです。";
  await scriptLlm("宇都宮", [{ id: N4_NOUNS[attempted], correct: false }]);
  await essayBox(page).fill(essay);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Target Items" }).getByRole("listitem").filter({ hasText: attempted }),
  ).toContainText("Attempted");

  await page.getByRole("link", { name: "Back to your Prompt" }).click();
  await expect(page.getByRole("heading", { name: "Your Prompt" })).toBeVisible();
  expect(await vocabWords(page)).toContain(attempted);
  // Not by chance: it stays first in line for every new Prompt.
  for (let i = 0; i < 3; i++) {
    await newPrompt(page);
    expect(await vocabWords(page)).toContain(attempted);
  }
});

test("an N4 Prompt has Vocab Items at N4 and one from N5", async ({ page }) => {
  await signInWithLevel(page, "N4");
  const words = await vocabWords(page);
  expect(words).toHaveLength(4);
  expect(words.filter((w) => N5_WORDS.includes(w))).toHaveLength(1);
});

test("swapping a Target Item changes exactly that one and keeps the Draft", async ({ page }) => {
  await signInWithLevel(page, "N4");
  const draft = "交換しても下書きはそのままです。";
  await essayBox(page).fill(draft);
  await expect(page.getByText("Draft saved")).toBeVisible();

  const before = await vocabWords(page);
  const swapped = before[1];
  await page.getByRole("button", { name: `Swap ${swapped}` }).click();

  await expect.poll(() => vocabWords(page)).not.toContain(swapped);
  const after = await vocabWords(page);
  expect(after).toHaveLength(4);
  expect(after.filter((w, i) => w !== before[i])).toHaveLength(1);
  expect(after[1]).not.toBe(swapped);
  // The swap-in comes from the same pool: an N4 word for an N4 word.
  expect(N5_WORDS.includes(after[1])).toBe(N5_WORDS.includes(swapped));
  await expect(essayBox(page)).toHaveValue(draft);

  await page.reload();
  expect(await vocabWords(page)).toEqual(after);
  await expect(essayBox(page)).toHaveValue(draft);
});

test("swapping says so when the pool has nothing else", async ({ page }) => {
  // An N5 Prompt already holds all four N5 words in the seeded snapshot.
  await signInWithLevel(page, "N5");
  await page.getByRole("button", { name: "Swap 写真" }).click();
  await expect(page.getByRole("status").filter({ hasText: "There is nothing else to swap in for this one." })).toBeVisible();
  expect(await vocabWords(page)).toHaveLength(4);
});

test("the Topic is an optional suggestion: an Essay off the Topic can still be Complete", async ({ page }) => {
  await signInWithLevel(page, "N5");
  const prompt = page.getByRole("complementary", { name: "Prompt" });
  await expect(prompt.getByText("Topic (optional): A trip you remember")).toBeVisible();
  await expect(prompt.getByText("the Topic doesn't affect your Grade")).toBeVisible();

  // About a cat, not a trip. Uses every Target Item; 三毛 is unique to this test.
  await essayBox(page).fill(
    "私の家には猫がいます。名前は三毛です。三毛は毎日よく寝ています。朝ご飯を食べてから、いつも窓のそばで寝ます。" +
      "友達は三毛の写真をたくさんとりました。三毛は一度だけ車で旅行に行ったことがあります。" +
      "でも、家がいちばん好きです。夜は私といっしょに寝ます。三毛はとてもかわいい猫です。",
  );
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();
});

test("N5 and N4 Prompts are polite", async ({ page }) => {
  await signInWithLevel(page, "N4");
  const prompt = page.getByRole("complementary", { name: "Prompt" });
  await expect(prompt.getByText("Politeness Level: polite")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Plain/ })).toHaveCount(0);
});

test("an N3 Learner can choose plain form, and grading uses it", async ({ page }) => {
  await signInWithLevel(page, "N3");
  const polite = page.getByRole("radio", { name: /Polite/ });
  const plain = page.getByRole("radio", { name: /Plain/ });
  await expect(polite).toBeChecked();

  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/prompt"));
  await plain.check();
  await saved;
  await page.reload();
  await expect(page.getByRole("radio", { name: /Plain/ })).toBeChecked();

  // Over 300字, plain form. 松江 is unique to this test, since stub scripts are global.
  const essay =
    "去年の秋、私は一人で松江に行った。松江は島根県にある静かな町で、大きな湖と古い城が有名だ。" +
    "朝早く駅に着いて、まず城まで歩いた。城の上から見た町と湖の景色は、本当に美しかった。" +
    "昼は駅の近くの小さな店で、そばを食べた。店の人はとても親切で、町の歴史について色々教えてくれた。" +
    "午後は湖のそばをゆっくり散歩した。風は少し冷たかったが、空は青くて気持ちがよかった。" +
    "夕方になると、湖に沈む夕日を見るために、たくさんの人が集まってきた。私もその中の一人だった。" +
    "空と湖が赤くなって、まるで絵のようだった。あの景色は今でもよく覚えている。" +
    "夜は旅館に泊まって、温泉に入った。疲れていたので、すぐに眠ってしまった。" +
    "次の日は雨だったが、美術館に行ったり、古い町並みを歩いたりして、一日楽しく過ごした。" +
    "松江はにぎやかな町ではないが、落ち着いた雰囲気があって、私はとても好きになった。" +
    "いつかまた、今度は家族といっしょに行きたいと思っている。";
  await scriptLlm("松江", null, { overallFeedback: "Graded in {politenessLevel} form." });
  await essayBox(page).fill(essay);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("heading", { name: "Your Grade" })).toBeVisible();
  await expect(page.getByText("Graded in plain form.")).toBeVisible();
});
