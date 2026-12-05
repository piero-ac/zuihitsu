import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { findGradedEssay } from "@/lib/essays";
import type { TargetItemState } from "@/lib/grading";
import { ConfirmButton } from "../../confirm-button";
import { deleteEssayAction } from "./actions";

const STATE_LABEL: Record<TargetItemState, string> = {
  satisfied: "Satisfied",
  attempted: "Attempted",
  missing: "Missing",
};

export default async function EssayPage({ params }: PageProps<"/essays/[id]">) {
  const learner = await requireLearner();
  const { id } = await params;
  const essay = await findGradedEssay(learner.id, id);
  if (!essay) notFound();

  const states = new Map(essay.grade.targetItems.map((t) => [t.id, t.state]));
  return (
    <>
      <h1>Your Grade</h1>
      <p className={essay.grade.complete ? "complete" : "not-complete"}>
        {essay.grade.complete ? "Complete" : "Not Complete"}
      </p>
      <section aria-labelledby="target-items">
        <h2 id="target-items">Target Items</h2>
        <ul className="target-items">
          {essay.prompt.targetItems.map((item) => {
            const state = states.get(item.id) ?? "missing";
            return (
              <li key={item.id}>
                <span lang="ja">{item.word}</span>{" "}
                <span className={`state state-${state}`}>{STATE_LABEL[state]}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-labelledby="essay-text">
        <h2 id="essay-text">Your Essay</h2>
        <p lang="ja" className="essay-text">
          {essay.text}
        </p>
      </section>
      <ConfirmButton
        label="Delete this Essay"
        question="Delete this Essay and its Grade permanently?"
        confirmLabel="Yes, delete it"
        action={deleteEssayAction.bind(null, essay.id)}
      />
      <p>
        <Link href="/essays">Your Essays</Link> · <Link href="/prompt">Back to your Prompt</Link>
      </p>
    </>
  );
}

// Auth-gated and per-Learner: no static shell.
export const instant = false;
