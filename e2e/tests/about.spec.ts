import { expect, test } from "@playwright/test";

const CC_BY_SA = "https://creativecommons.org/licenses/by-sa/4.0/";

test("the About page credits the data sources, with links to the licence", async ({ page }) => {
  // Reachable without signing in, from the home page.
  await page.goto("/");
  await page.getByRole("link", { name: "About" }).click();

  await expect(page.getByRole("heading", { name: "About Zuihitsu" })).toBeVisible();
  await expect(page.getByRole("link", { name: "OpenJLPT" })).toHaveAttribute(
    "href",
    "https://github.com/evanclan/OpenJLPT",
  );
  await expect(page.getByRole("link", { name: "Jonathan Waller's JLPT lists" })).toBeVisible();
  await expect(page.getByRole("link", { name: "JMdict" })).toBeVisible();
  await expect(page.getByRole("link", { name: "EDRDG" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tatoeba" })).toBeVisible();

  await expect(page.getByRole("link", { name: "jplens" })).toHaveAttribute(
    "href",
    "https://github.com/charlie-1206/jplens",
  );
  await expect(page.getByRole("link", { name: "Apache License 2.0" })).toHaveAttribute(
    "href",
    "https://www.apache.org/licenses/LICENSE-2.0",
  );

  const licenceLinks = page.getByRole("link", { name: "CC BY-SA 4.0" });
  await expect(licenceLinks.first()).toHaveAttribute("href", CC_BY_SA);
});
