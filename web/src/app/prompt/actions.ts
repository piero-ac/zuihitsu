"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireLearnerWithLevel } from "@/lib/auth";
import { now } from "@/lib/clock";
import { limitReachedMessage, releaseGrading, reserveGrading } from "@/lib/daily-limit";
import {
  deleteDraft,
  findDraft,
  saveDraftText,
  setDraftPolitenessLevel,
  startNewDraft,
  swapDraftTargetItem,
} from "@/lib/drafts";
import { saveGradedEssay } from "@/lib/essays";
import { gradeEssay, GradingServiceUnavailable, type GradingOutcome } from "@/lib/grading";
import type { Prompt } from "@/lib/prompt";
import { isUuid } from "@/lib/uuid";

export type SubmitEssayResult = { error: string };

const DRAFT_GONE = "This Prompt was replaced or already submitted. Reload the page to continue.";

/** Shown when a new Prompt can't be made because the grading service can't be reached. */
const PROMPT_UNAVAILABLE = "We couldn't prepare your Prompt. Please try again in a moment.";

/**
 * Grades the Essay against its Draft's Prompt and, once the Grade is fully produced, saves both,
 * ends the Draft and shows the Grade.
 */
export async function submitEssay(draftId: unknown, text: unknown): Promise<SubmitEssayResult> {
  const learner = await requireLearnerWithLevel();
  if (typeof text !== "string") return { error: "Your Essay couldn't be read. Please try again." };
  const draft = await findDraft(learner.id);
  if (!draft || draft.id !== draftId) return { error: DRAFT_GONE };
  const { prompt, learnerLevel } = draft;

  const submittedAt = await now();
  // Taken before grading, so two Submits can't both get the last grading of the day.
  const reservation = await reserveGrading(learner.id, submittedAt);
  if (!reservation.ok) return { error: limitReachedMessage(reservation.allowance, submittedAt) };

  let essayId: string;
  try {
    const outcome = await gradeEssay(text, learnerLevel, prompt);
    if (!outcome.ok) {
      // Nothing is saved and the attempt doesn't count toward the daily limit.
      await releaseGrading(reservation.id);
      return { error: gradingErrorMessage(outcome, prompt) };
    }
    essayId = await saveGradedEssay({
      learnerId: learner.id,
      learnerLevel,
      prompt,
      text,
      grade: outcome.grade,
      submittedAt,
      gradedAt: await now(),
      reservationId: reservation.id,
    });
  } catch (err) {
    await releaseGrading(reservation.id);
    throw err;
  }
  await deleteDraft(learner.id, draft.id);
  redirect(`/essays/${essayId}`);
}

function gradingErrorMessage(outcome: Exclude<GradingOutcome, { ok: true }>, prompt: Prompt): string {
  switch (outcome.error) {
    case "length_out_of_range":
      return outcome.reason === "too_short"
        ? `Your Essay needs at least ${prompt.minLength}字.`
        : `Your Essay must be ${prompt.maxLength}字 or fewer.`;
    case "unknown_grammar_point": {
      const item = prompt.targetItems.find((i) => i.id === outcome.id);
      const name = item?.kind === "grammar" ? item.pattern : "One of your Grammar Points";
      return `${name} is no longer available. Swap it for another Grammar Point, then submit again. Your Essay is still here.`;
    }
    case "grading_failed":
      return "Grading failed, try again. Your Essay is still here.";
  }
}

/** Autosave: stores the text of the Learner's Draft. Returns false if that Draft is no longer current. */
export async function saveDraft(draftId: unknown, text: unknown): Promise<boolean> {
  const learner = await requireLearnerWithLevel();
  if (!isUuid(draftId) || typeof text !== "string") return false;
  return saveDraftText(learner.id, draftId, text);
}

/**
 * Discards the Learner's Draft and starts a new Prompt. The editor confirms first when there is
 * text to lose. Returns a message if no Prompt could be made (the Draft is then kept).
 */
export async function startNewPrompt(): Promise<string | null> {
  const learner = await requireLearnerWithLevel();
  try {
    await startNewDraft(learner.id, learner.learnerLevel, await now());
  } catch (err) {
    if (err instanceof GradingServiceUnavailable) return PROMPT_UNAVAILABLE;
    throw err;
  }
  refresh();
  return null;
}

/**
 * Swaps one Target Item of the Draft's Prompt for another of the same kind from the same pool.
 * Returns a message when nothing was swapped.
 */
export async function swapTargetItem(draftId: unknown, itemId: unknown): Promise<string | null> {
  const learner = await requireLearnerWithLevel();
  if (!isUuid(draftId) || typeof itemId !== "string") return DRAFT_GONE;
  let result: Awaited<ReturnType<typeof swapDraftTargetItem>>;
  try {
    result = await swapDraftTargetItem(learner.id, draftId, itemId, await now());
  } catch (err) {
    if (err instanceof GradingServiceUnavailable) return "Swapping isn't available right now. Please try again.";
    throw err;
  }
  if (result === "gone") return DRAFT_GONE;
  if (result === "none") return "There is nothing else to swap in for this one.";
  refresh();
  return null;
}

/** An N3 (or higher) Learner's choice of polite or plain form for their Draft's Prompt. */
export async function choosePolitenessLevel(draftId: unknown, politenessLevel: unknown): Promise<boolean> {
  const learner = await requireLearnerWithLevel();
  if (!isUuid(draftId)) return false;
  if (politenessLevel !== "polite" && politenessLevel !== "plain") return false;
  const saved = await setDraftPolitenessLevel(learner.id, draftId, politenessLevel);
  if (saved) refresh();
  return saved;
}
