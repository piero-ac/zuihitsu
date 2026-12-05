import { expect, test } from "@playwright/test";
import { testEnv } from "../support/env";

// E2E never calls Google. This checks our half of the hand-off: the button sends
// the Learner to Google's consent screen for our OAuth client, with a redirect
// back to our callback. The round trip is checked by hand (docs/agents/dev-notes.md).
test("Sign in with Google sends the Learner to Google's consent screen", async ({ page }) => {
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Google consent (stub)</h1>" }),
  );

  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Sign in with Google" }).click();

  await expect(page.getByRole("heading", { name: "Google consent (stub)" })).toBeVisible();
  const consent = new URL(page.url());
  expect(consent.origin + consent.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
  expect(consent.searchParams.get("client_id")).toBe(testEnv.webServerEnv.GOOGLE_CLIENT_ID);
  expect(consent.searchParams.get("redirect_uri")).toBe(`${testEnv.baseURL}/api/auth/callback/google`);
});
