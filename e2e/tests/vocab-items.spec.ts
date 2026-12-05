import { expect, test, type Page } from "@playwright/test";
import { signInWithLevel } from "../support/learner";

// The seeded snapshot (e2e/fixtures/openjlpt) is a small subset of real
// OpenJLPT data: four N5 words, two N4 words and four N3 words.
const N5_WORDS = ["旅行", "食べる", "写真", "友達"];
const N3_WORDS = ["挨拶", "相手", "明かり", "合図"];

function promptVocab(page: Page) {
  return page.getByRole("complementary", { name: "Prompt" }).getByRole("listitem");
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

test("an N3 Learner gets N3 Vocab Items, not N5 ones", async ({ page }) => {
  await signInWithLevel(page, "N3");

  await expect(promptVocab(page)).toHaveCount(4);
  for (const word of N3_WORDS) {
    await expect(promptVocab(page).filter({ hasText: word })).toHaveCount(1);
  }
  await expect(promptVocab(page).filter({ hasText: "相手" })).toContainText("あいて");
  await expect(promptVocab(page).filter({ hasText: "相手" })).toContainText("companion");
  for (const word of N5_WORDS) {
    await expect(promptVocab(page).filter({ hasText: word })).toHaveCount(0);
  }
});
