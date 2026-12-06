import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";

// The seeded snapshot (e2e/fixtures/openjlpt) is a small subset of real
// OpenJLPT data: four N5 words, ten N4 words and four N3 words. An N5 Prompt takes all four
// N5 words; an N3 Prompt takes three N3 words and one from N4 (the level below).
const N5_WORDS = ["旅行", "食べる", "写真", "友達"];
const N3_WORDS = ["挨拶", "相手", "明かり", "合図"];

function promptVocab(page: Page) {
  return page.getByRole("list", { name: "Vocab Items" }).getByRole("listitem");
}

test("an N5 Learner gets N5 Vocab Items, each with its reading and meaning", async ({ page }) => {
  await signInWithLevel(page, "N5");

  await expect(promptVocab(page)).toHaveCount(4);
  for (const word of N5_WORDS) {
    await expect(promptVocab(page).filter({ hasText: word })).toHaveCount(1);
  }
  await expect(promptVocab(page).filter({ hasText: "旅行" })).toContainText("りょこう");
  await expect(promptVocab(page).filter({ hasText: "旅行" })).toContainText("travel");
});

test("an N3 Learner gets N3 Vocab Items and one N4 one, not N5 ones", async ({ page }) => {
  await signInWithLevel(page, "N3");

  await expect(promptVocab(page)).toHaveCount(4);
  const words = await promptVocab(page).locator('span[lang="ja"]').allInnerTexts();
  expect(words.filter((w) => N3_WORDS.includes(w))).toHaveLength(3);
  // The item from the level below comes last.
  expect(N3_WORDS).not.toContain(words[3]);
  const aite = promptVocab(page).filter({ hasText: "相手" });
  if (words.includes("相手")) {
    await expect(aite).toContainText("あいて");
    await expect(aite).toContainText("companion");
  }
  for (const word of N5_WORDS) {
    await expect(promptVocab(page).filter({ hasText: word })).toHaveCount(0);
  }
});
