"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { now } from "@/lib/clock";
import { deleteEssay } from "@/lib/essays";
import { reportAnnotation } from "@/lib/reports";

/** Permanently deletes one of the Learner's Essays, with its Grade, then shows the history. */
export async function deleteEssayAction(essayId: unknown): Promise<void> {
  const learner = await requireLearner();
  if (typeof essayId === "string") await deleteEssay(learner.id, essayId);
  redirect("/essays");
}

/**
 * Reports one of the Learner's own Annotations, with an optional comment.
 * The Grade is left as it is; the page only gains the "Reported" marker.
 */
export async function reportAnnotationAction(annotationId: unknown, comment: unknown): Promise<void> {
  const learner = await requireLearner();
  if (typeof annotationId !== "string") return;
  await reportAnnotation(learner.id, annotationId, typeof comment === "string" ? comment : "", await now());
  refresh();
}
