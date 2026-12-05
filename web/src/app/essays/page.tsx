import Link from "next/link";
import { requireLearner } from "@/lib/auth";
import { listGradedEssays } from "@/lib/essays";
import { LocalDate } from "../local-date";

export default async function EssaysPage() {
  const learner = await requireLearner();
  const essays = await listGradedEssays(learner.id);
  return (
    <>
      <h1>Your Essays</h1>
      {essays.length === 0 ? (
        <p>You haven&apos;t submitted any Essays yet.</p>
      ) : (
        <ul className="history" aria-label="Past Essays">
          {essays.map((essay) => (
            <li key={essay.id}>
              <Link href={`/essays/${essay.id}`}>
                <span lang="ja">{essay.opening}…</span>
              </Link>{" "}
              <span className="muted">
                <LocalDate date={essay.submittedAt} />
              </span>{" "}
              <span className={essay.complete ? "complete" : "not-complete"}>
                {essay.complete ? "Complete" : "Not Complete"}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p>
        <Link href="/prompt">Back to your Prompt</Link>
      </p>
    </>
  );
}

// Auth-gated and per-Learner: no static shell.
export const instant = false;
