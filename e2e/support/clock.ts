import type { Page } from "@playwright/test";
import { testEnv } from "./env";

/**
 * Sets the app's "now" for this test's browser only (the web app honours the
 * `zuihitsu_test_now` cookie because E2E runs it with ZUIHITSU_TEST_CLOCK=1).
 * Takes effect on the next request; parallel tests keep their own clocks.
 */
export async function setClock(page: Page, isoTime: string): Promise<void> {
  await page.context().addCookies([{ name: "zuihitsu_test_now", value: isoTime, url: testEnv.baseURL }]);
}
