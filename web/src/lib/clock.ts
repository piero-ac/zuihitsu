import { cookies } from "next/headers";
import { connection } from "next/server";

/**
 * Under E2E (ZUIHITSU_TEST_CLOCK=1), a test sets this cookie to an ISO time
 * and the app treats it as "now" for that browser only, so parallel tests
 * don't share a clock. Ignored everywhere else.
 */
export const TEST_CLOCK_COOKIE = "zuihitsu_test_now";

/** The app's idea of the current time. Use this, not `new Date()`, for anything time-dependent. */
export async function now(): Promise<Date> {
  // Request-time only: keeps the current time out of any prerender.
  await connection();
  if (process.env.ZUIHITSU_TEST_CLOCK === "1") {
    const value = (await cookies()).get(TEST_CLOCK_COOKIE)?.value;
    const testNow = value ? new Date(value) : null;
    if (testNow && !Number.isNaN(testNow.getTime())) return testNow;
  }
  return new Date();
}
