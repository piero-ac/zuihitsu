import type { Page } from "@playwright/test";
import { testEnv } from "./env";

/**
 * A grading service fault, for this test's browser only (the web app honours the
 * `zuihitsu_test_grading_fault` cookie because E2E runs it with ZUIHITSU_TEST_HOOKS=1;
 * see web/src/lib/test-hooks.ts):
 *
 * - "unreachable": the grading service seems down.
 * - { notLive: id }: the grading service no longer has that Grammar Point (as after a redeploy).
 *
 * Takes effect on the next request. `clearGradingFault` puts things back.
 */
export async function setGradingFault(page: Page, fault: "unreachable" | { notLive: string }): Promise<void> {
  const value = fault === "unreachable" ? "unreachable" : `not_live:${fault.notLive}`;
  await page.context().addCookies([{ name: "zuihitsu_test_grading_fault", value, url: testEnv.baseURL }]);
}

export async function clearGradingFault(page: Page): Promise<void> {
  await page.context().clearCookies({ name: "zuihitsu_test_grading_fault" });
}
