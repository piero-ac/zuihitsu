import { testEnv } from "./env";

/** One Target Item as the LLM reports it (see grading/zuihitsu_grading/llm.py). */
export type ScriptedItem = { id: string; correct?: boolean; clear_attempt?: boolean };

/**
 * How one LLM call fails: "malformed" answers 200 without the expected tool
 * call, "error" answers HTTP 500.
 */
export type StubFailure = "malformed" | "error";

/**
 * Scripts the stub LLM's answer for any Essay containing `essayContains`.
 * `items` is the verdict; null (or no script) judges every detected Target Item correct.
 * `fail` lists failures returned, in order, by the next calls for this Essay
 * before it answers normally. The grading service retries once, so one
 * failure tests the retry and two make grading fail.
 * Use text unique to the test so parallel tests don't collide.
 */
export async function scriptLlm(
  essayContains: string,
  items: ScriptedItem[] | null,
  { delayMs = 0, fail = [] }: { delayMs?: number; fail?: StubFailure[] } = {},
): Promise<void> {
  const res = await fetch(`${testEnv.stubLlmURL}/scripts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ essayContains, items, delayMs, fail }),
  });
  if (!res.ok) throw new Error(`stub LLM rejected the script: ${res.status}`);
}
