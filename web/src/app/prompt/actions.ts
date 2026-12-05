"use server";

import { redirect } from "next/navigation";
import { requireLearnerWithLevel } from "@/lib/auth";
import { now } from "@/lib/clock";
import { gradingAllowance, limitReachedMessage } from "@/lib/daily-limit";
import { saveGradedEssay } from "@/lib/essays";
import { gradeEssay } from "@/lib/grading";
import { promptFor } from "@/lib/prompt";

export type SubmitEssayResult = { error: string };

/** Grades the Essay and, once the Grade is fully produced, saves both and shows the Grade. */
export async function submitEssay(text: unknown): Promise<SubmitEssayResult> {
  const learner = await requireLearnerWithLevel();
  if (typeof text !== "string") return { error: "Your Essay couldn't be read. Please try again." };
  const prompt = await promptFor(learner.id, learner.learnerLevel);

  const submittedAt = await now();
  const allowance = await gradingAllowance(learner.id, submittedAt);
  if (allowance.left === 0) {
    return { error: limitReachedMessage(allowance, submittedAt) };
  }

  const outcome = await gradeEssay(text, learner.learnerLevel, prompt);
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
    learnerLevel: learner.learnerLevel,
    prompt,
    text,
    grade: outcome.grade,
    gradedAt: submittedAt,
  });
  redirect(`/essays/${essayId}`);
}
