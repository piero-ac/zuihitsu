import type { LearnerLevel } from "./learner-level";
import type { Prompt } from "./prompt";

/** HTTP client for the grading service (ADR 0003). Contract: grading/zuihitsu_grading/app.py. */

export type TargetItemState = "satisfied" | "attempted" | "missing";

export type GradeResult = {
  targetItems: { id: string; state: TargetItemState }[];
  complete: boolean;
};

export type GradingOutcome =
  | { ok: true; grade: GradeResult }
  | { ok: false; error: "length_out_of_range"; reason: "too_short" | "too_long" }
  | { ok: false; error: "grading_failed" };

const GRADING_SERVICE_URL = process.env.GRADING_SERVICE_URL ?? "http://127.0.0.1:8100";
/** Proves to the grading service that the caller is this web app. */
const GRADING_SHARED_SECRET = process.env.GRADING_SHARED_SECRET ?? "";

export async function gradeEssay(essay: string, learnerLevel: LearnerLevel, prompt: Prompt): Promise<GradingOutcome> {
  let res: Response;
  try {
    res = await fetch(`${GRADING_SERVICE_URL}/grade`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${GRADING_SHARED_SECRET}` },
      body: JSON.stringify({
        essay,
        learnerLevel,
        prompt: {
          minLength: prompt.minLength,
          maxLength: prompt.maxLength,
          targetItems: prompt.targetItems.map(({ kind, id, word, reading, otherForms }) => ({
            kind,
            id,
            word,
            reading,
            otherForms,
          })),
        },
      }),
      // Two LLM calls (one retry) of up to 120 s each, plus analysis.
      signal: AbortSignal.timeout(300_000),
    });
  } catch {
    return { ok: false, error: "grading_failed" };
  }
  if (res.ok) return { ok: true, grade: (await res.json()) as GradeResult };
  const body = await res.json().catch(() => null);
  if (res.status === 422 && body?.error === "length_out_of_range") {
    return { ok: false, error: "length_out_of_range", reason: body.reason };
  }
  return { ok: false, error: "grading_failed" };
}
