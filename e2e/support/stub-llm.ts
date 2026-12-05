import { testEnv } from "./env";

/** One Target Item as the LLM reports it (see grading/zuihitsu_grading/llm.py). */
export type ScriptedItem = { id: string; correct?: boolean; clear_attempt?: boolean };

/** One Annotation as the LLM reports it (see grading/zuihitsu_grading/llm.py). */
export type ScriptedAnnotation = {
  /** Exact text of the Essay to highlight. */
  quote: string;
  /** Which occurrence of `quote`, from 1 (default 1). */
  occurrence?: number;
  category: "particle" | "conjugation" | "word_choice" | "kanji_spelling" | "politeness_level" | "naturalness";
  severity: "error" | "suggestion";
  explanation: string;
  alternatives: { text: string; above_level?: boolean }[];
};

/** What the LLM says about the whole Essay, besides the Target Items. */
export type ScriptedFeedback = {
  /** Default: none. */
  annotations?: ScriptedAnnotation[];
  /** Default: a stock sentence. */
  overallFeedback?: string;
  /** Default: not flagged. */
  padding?: { flagged: boolean; explanation?: string };
};

/**
 * Scripts the stub LLM's answer for any Essay containing `essayContains`.
 * Without a script, the stub judges every detected Target Item correct.
 * Use text unique to the test so parallel tests don't collide.
 */
export async function scriptLlm(
  essayContains: string,
  items: ScriptedItem[],
  { delayMs = 0, ...feedback }: { delayMs?: number } & ScriptedFeedback = {},
): Promise<void> {
  const res = await fetch(`${testEnv.stubLlmURL}/scripts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ essayContains, items, delayMs, ...feedback }),
  });
  if (!res.ok) throw new Error(`stub LLM rejected the script: ${res.status}`);
}
