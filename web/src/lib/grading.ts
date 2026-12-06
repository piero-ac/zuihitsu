import type { LearnerLevel } from "./learner-level";
import { politenessLevelOf, type Prompt } from "./prompt";
import type { TargetItem, TargetItemState } from "./target-item";
import { testGradingFault } from "./test-hooks";

/** HTTP client for the grading service (ADR 0003). Contract: grading/zuihitsu_grading/app.py. */

export type AnnotationCategory =
  | "particle"
  | "conjugation"
  | "word_choice"
  | "kanji_spelling"
  | "politeness_level"
  | "naturalness";

export type Annotation = {
  /** Code-point offsets into the Essay, end exclusive. */
  start: number;
  end: number;
  category: AnnotationCategory;
  severity: "error" | "suggestion";
  explanation: string;
  alternatives: { text: string; aboveLevel: boolean }[];
};

export type GradeResult = {
  targetItems: { id: string; state: TargetItemState }[];
  complete: boolean;
  /** In Essay order. */
  annotations: Annotation[];
  overallFeedback: string;
  /** Padding, repetition or filler; a flagged Essay is not Complete. */
  padding: { flagged: boolean; explanation: string | null };
};

export type GradingOutcome =
  | { ok: true; grade: GradeResult }
  | { ok: false; error: "length_out_of_range"; reason: "too_short" | "too_long" }
  /** The Prompt has a Grammar Point the grading service no longer has (e.g. its rule was dropped). */
  | { ok: false; error: "unknown_grammar_point"; id: string }
  | { ok: false; error: "grading_failed" };

/** The grading service couldn't be reached, or answered with an error. */
export class GradingServiceUnavailable extends Error {}

const GRADING_SERVICE_URL = process.env.GRADING_SERVICE_URL ?? "http://127.0.0.1:8100";
/** Proves to the grading service that the caller is this web app. */
const GRADING_SHARED_SECRET = process.env.GRADING_SHARED_SECRET ?? "";

function authHeaders() {
  return { authorization: `Bearer ${GRADING_SHARED_SECRET}` };
}

function toContract(item: TargetItem) {
  if (item.kind === "grammar") {
    const { kind, id, pattern, meaning, formation } = item;
    return { kind, id, pattern, meaning, formation };
  }
  const { kind, id, word, reading, otherForms } = item;
  return { kind, id, word, reading, otherForms };
}

export async function gradeEssay(essay: string, learnerLevel: LearnerLevel, prompt: Prompt): Promise<GradingOutcome> {
  const fault = await testGradingFault();
  if (fault?.kind === "unreachable") return { ok: false, error: "grading_failed" };
  if (fault?.kind === "not_live" && prompt.targetItems.some((i) => i.id === fault.id)) {
    return { ok: false, error: "unknown_grammar_point", id: fault.id };
  }
  let res: Response;
  try {
    res = await fetch(`${GRADING_SERVICE_URL}/grade`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({
        essay,
        learnerLevel,
        prompt: {
          minLength: prompt.minLength,
          maxLength: prompt.maxLength,
          politenessLevel: politenessLevelOf(prompt),
          targetItems: prompt.targetItems.map(toContract),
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
  if (res.status === 422 && body?.error === "unknown_grammar_point" && typeof body.id === "string") {
    return { ok: false, error: "unknown_grammar_point", id: body.id };
  }
  return { ok: false, error: "grading_failed" };
}

/** How long the live Grammar Point list is reused. It changes only when the grading service is redeployed. */
const LIVE_GRAMMAR_POINTS_TTL_MS = 5 * 60_000;
let liveGrammarPointsCache: { ids: string[]; fetchedAt: number } | null = null;

/**
 * Ids of the Grammar Points the grading service can detect: those whose
 * Detection Rule passed all its test sentences (ADR 0002). Only these may be
 * offered in Prompts. Throws `GradingServiceUnavailable` if the service can't be
 * reached, so that no Prompt is made without its Grammar Points.
 */
export async function liveGrammarPointIds(): Promise<string[]> {
  const fault = await testGradingFault();
  if (fault?.kind === "unreachable") throw new GradingServiceUnavailable("test fault: unreachable");
  const ids = await fetchLiveGrammarPointIds();
  return fault?.kind === "not_live" ? ids.filter((id) => id !== fault.id) : ids;
}

async function fetchLiveGrammarPointIds(): Promise<string[]> {
  if (liveGrammarPointsCache && Date.now() - liveGrammarPointsCache.fetchedAt < LIVE_GRAMMAR_POINTS_TTL_MS) {
    return liveGrammarPointsCache.ids;
  }
  try {
    const res = await fetch(`${GRADING_SERVICE_URL}/grammar-points`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { grammarPoints: { id: string }[] };
    liveGrammarPointsCache = { ids: body.grammarPoints.map((g) => g.id), fetchedAt: Date.now() };
    return liveGrammarPointsCache.ids;
  } catch (err) {
    console.error("couldn't fetch the live Grammar Points from the grading service:", err);
    throw new GradingServiceUnavailable("couldn't fetch the live Grammar Points", { cause: err });
  }
}
