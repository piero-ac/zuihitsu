import { expect, test } from "@playwright/test";
import { signInAsNewLearner, signInWithLevel } from "../support/learner";

test("a new Learner can't skip choosing a Learner Level", async ({ page }) => {
  await signInAsNewLearner(page);

  await page.goto("/prompt");

  await expect(page.getByRole("heading", { name: "Choose your Learner Level" })).toBeVisible();
});

test("N2 and N1 are shown as not yet supported and can't be chosen", async ({ page }) => {
  await signInAsNewLearner(page);

  for (const level of ["N5", "N4", "N3"]) {
    await expect(page.getByRole("radio", { name: level })).toBeEnabled();
  }
  for (const level of ["N2", "N1"]) {
    const option = page.getByRole("radio", { name: level });
    await expect(option).toBeVisible();
    await expect(option).toBeDisabled();
  }
  await expect(page.getByText("not yet supported")).toHaveCount(2);
});

test("a Learner can change their Learner Level and the change persists", async ({ page }) => {
  await signInWithLevel(page, "N5");
  await expect(page.getByText("Learner Level: N5")).toBeVisible();

  await page.getByRole("link", { name: "Change Learner Level" }).click();
  await expect(page.getByRole("radio", { name: "N5" })).toBeChecked();
  await page.getByRole("radio", { name: "N3" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Learner Level: N3")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Learner Level: N3")).toBeVisible();
});
