import { testEnv } from "./env";

/** One Target Item as the LLM reports it (see grading/zuihitsu_grading/llm.py). */
export type ScriptedItem = { id: string; correct?: boolean; clear_attempt?: boolean };

/**
 * Scripts the stub LLM's answer for any Essay containing `essayContains`.
 * Without a script, the stub judges every detected Target Item correct.
 * Use text unique to the test so parallel tests don't collide.
 */
export async function scriptLlm(
  essayContains: string,
  items: ScriptedItem[],
  { delayMs = 0 }: { delayMs?: number } = {},
): Promise<void> {
  const res = await fetch(`${testEnv.stubLlmURL}/scripts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ essayContains, items, delayMs }),
  });
  if (!res.ok) throw new Error(`stub LLM rejected the script: ${res.status}`);
}
