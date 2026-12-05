import { expect, test } from "@playwright/test";
import { signInByMagicLink, signInWithLevel } from "../support/learner";

for (const path of ["/prompt", "/level"]) {
  test(`a signed-out visitor can't reach ${path}`, async ({ page }) => {
    await page.goto(path);

    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });
}

test("a Learner can sign out, after which Learner pages are closed to them", async ({ page }) => {
  await signInWithLevel(page, "N4");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

  await page.goto("/prompt");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("a returning Learner keeps their Learner Level on the next sign-in", async ({ page }) => {
  const email = await signInWithLevel(page, "N3");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

  await signInByMagicLink(page, email);

  await expect(page.getByText("Learner Level: N3")).toBeVisible();
});
