import { expect, type Page } from "@playwright/test";
import { adminEmail } from "./env";
import { magicLinkSentTo, uniqueEmail } from "./inbox";

/**
 * Signs in as allow-listed admin number `n` (`ADMIN_EMAILS` in support/env.ts).
 * Use a different `n` per test so parallel tests never share a magic link.
 */
export async function signInAsAdmin(page: Page, n: number): Promise<void> {
  await signInByMagicLink(page, adminEmail(n));
}

/** Requests a magic link for `email` through the UI and follows it from the test inbox. */
export async function signInByMagicLink(page: Page, email: string): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  const requestedAt = new Date();
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(await magicLinkSentTo(email, requestedAt));
}

/** Signs a brand-new Learner in. Returns their email. */
export async function signInAsNewLearner(page: Page, email = uniqueEmail()): Promise<string> {
  await signInByMagicLink(page, email);
  return email;
}

/** Signs a new Learner in and gets them past the first-time Learner Level choice. */
export async function signInWithLevel(page: Page, level: "N5" | "N4" | "N3"): Promise<string> {
  const email = await signInAsNewLearner(page);
  await page.getByRole("radio", { name: level }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your Prompt" })).toBeVisible();
  return email;
}
