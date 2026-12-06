"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireLearnerWithLevel } from "@/lib/auth";
import { now } from "@/lib/clock";
import { gradingAllowance, limitReachedMessage } from "@/lib/daily-limit";
import {
  deleteDraft,
  findDraft,
  saveDraftText,
  setDraftPolitenessLevel,
  startNewDraft,
  swapDraftTargetItem,
} from "@/lib/drafts";
import { saveGradedEssay } from "@/lib/essays";
import { gradeEssay } from "@/lib/grading";

export type SubmitEssayResult = { error: string };

/**
 * Grades the Essay against its Draft's Prompt and, once the Grade is fully produced, saves both,
 * ends the Draft and shows the Grade.
 */
export async function submitEssay(draftId: unknown, text: unknown): Promise<SubmitEssayResult> {
  const learner = await requireLearnerWithLevel();
  if (typeof text !== "string") return { error: "Your Essay couldn't be read. Please try again." };
  const draft = await findDraft(learner.id);
  if (!draft || draft.id !== draftId) {
    return { error: "This Prompt was replaced or already submitted. Reload the page to continue." };
  }
  const { prompt, learnerLevel } = draft;

  const submittedAt = await now();
  const allowance = await gradingAllowance(learner.id, submittedAt);
  if (allowance.left === 0) {
    return { error: limitReachedMessage(allowance, submittedAt) };
  }

  const outcome = await gradeEssay(text, learnerLevel, prompt);
  if (!outcome.ok) {
    if (outcome.error === "length_out_of_range") {
      return {
        error:
          outcome.reason === "too_short"
            ? `Your Essay needs at least ${prompt.minLength}字.`
            : `Your Essay must be ${prompt.maxLength}字 or fewer.`,
      };
    }
    // Nothing is saved and the attempt doesn't count toward the daily limit.
    return { error: "Grading failed, try again. Your Essay is still here." };
  }

  const essayId = await saveGradedEssay({
    learnerId: learner.id,
    learnerLevel,
    prompt,
    text,
    grade: outcome.grade,
    gradedAt: submittedAt,
  });
  await deleteDraft(learner.id, draft.id);
  redirect(`/essays/${essayId}`);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Autosave: stores the text of the Learner's Draft. Returns false if that Draft is no longer current. */
export async function saveDraft(draftId: unknown, text: unknown): Promise<boolean> {
  const learner = await requireLearnerWithLevel();
  if (typeof draftId !== "string" || !UUID.test(draftId) || typeof text !== "string") return false;
  return saveDraftText(learner.id, draftId, text);
}

/** Discards the Learner's Draft and starts a new Prompt. The editor confirms first when there is text to lose. */
export async function startNewPrompt(): Promise<void> {
  const learner = await requireLearnerWithLevel();
  await startNewDraft(learner.id, learner.learnerLevel, await now());
  refresh();
}

/**
 * Swaps one Target Item of the Draft's Prompt for another of the same kind from the same pool.
 * Returns a message when nothing was swapped.
 */
export async function swapTargetItem(draftId: unknown, itemId: unknown): Promise<string | null> {
  const learner = await requireLearnerWithLevel();
  if (typeof draftId !== "string" || !UUID.test(draftId) || typeof itemId !== "string") {
    return "This Prompt was replaced or already submitted. Reload the page to continue.";
  }
  const result = await swapDraftTargetItem(learner.id, draftId, itemId, await now());
  if (result === "gone") return "This Prompt was replaced or already submitted. Reload the page to continue.";
  if (result === "none") return "There is nothing else to swap in for this one.";
  refresh();
  return null;
}

/** An N3 (or higher) Learner's choice of polite or plain form for their Draft's Prompt. */
export async function choosePolitenessLevel(draftId: unknown, politenessLevel: unknown): Promise<boolean> {
  const learner = await requireLearnerWithLevel();
  if (typeof draftId !== "string" || !UUID.test(draftId)) return false;
  if (politenessLevel !== "polite" && politenessLevel !== "plain") return false;
  const saved = await setDraftPolitenessLevel(learner.id, draftId, politenessLevel);
  if (saved) refresh();
  return saved;
}
