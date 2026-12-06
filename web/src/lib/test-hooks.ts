import { cookies } from "next/headers";

/**
 * Grading service faults that E2E tests can't produce with the shared, running grading service.
 * A test sets the `zuihitsu_test_grading_fault` cookie, for its own browser only. Honoured only
 * when ZUIHITSU_TEST_HOOKS=1 (set under E2E, never in production):
 *
 * - `unreachable`: every call to the grading service fails as if it were down.
 * - `not_live:<Grammar Point id>`: the grading service no longer has that Grammar Point, as after
 *   a redeploy that dropped its Detection Rule: it isn't listed as live, and grading a Prompt
 *   with it answers `422 unknown_grammar_point`.
 */
export const TEST_GRADING_FAULT_COOKIE = "zuihitsu_test_grading_fault";

export type GradingFault = { kind: "unreachable" } | { kind: "not_live"; id: string } | null;

export async function testGradingFault(): Promise<GradingFault> {
  if (process.env.ZUIHITSU_TEST_HOOKS !== "1") return null;
  const value = (await cookies()).get(TEST_GRADING_FAULT_COOKIE)?.value;
  if (value === "unreachable") return { kind: "unreachable" };
  if (value?.startsWith("not_live:")) return { kind: "not_live", id: value.slice("not_live:".length) };
  return null;
}
