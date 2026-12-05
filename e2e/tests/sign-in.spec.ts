import { expect, test } from "@playwright/test";
import { magicLinkSentTo, uniqueEmail } from "../support/inbox";

test("a Learner signs in with a magic link and must choose a Learner Level first", async ({ page }) => {
  const email = uniqueEmail();

  await page.goto("/");
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill(email);
  const requestedAt = new Date();
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  await page.goto(await magicLinkSentTo(email, requestedAt));

  await expect(page.getByRole("heading", { name: "Choose your Learner Level" })).toBeVisible();
  await page.getByRole("radio", { name: "N4" }).check();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Your Prompt" })).toBeVisible();
  await expect(page.getByText("Learner Level: N4")).toBeVisible();
});
