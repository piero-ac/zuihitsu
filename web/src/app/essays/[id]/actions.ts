"use server";

import { redirect } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { deleteEssay } from "@/lib/essays";

/** Permanently deletes one of the Learner's Essays, with its Grade, then shows the history. */
export async function deleteEssayAction(essayId: unknown): Promise<void> {
  const learner = await requireLearner();
  if (typeof essayId === "string") await deleteEssay(learner.id, essayId);
  redirect("/essays");
}
