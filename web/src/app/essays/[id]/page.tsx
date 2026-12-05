import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { findGradedEssay, type StoredAnnotation } from "@/lib/essays";
import type { AnnotationCategory, TargetItemState } from "@/lib/grading";
import { ConfirmButton } from "../../confirm-button";
import { deleteEssayAction } from "./actions";

const STATE_LABEL: Record<TargetItemState, string> = {
  satisfied: "Satisfied",
  attempted: "Attempted",
  missing: "Missing",
};

const CATEGORY_LABEL: Record<AnnotationCategory, string> = {
  particle: "Particle",
  conjugation: "Conjugation",
  word_choice: "Word choice",
  kanji_spelling: "Kanji/spelling",
  politeness_level: "Politeness level",
  naturalness: "Naturalness",
};

const SEVERITY_LABEL = { error: "Error", suggestion: "Suggestion" } as const;

export default async function EssayPage({ params }: PageProps<"/essays/[id]">) {
  const learner = await requireLearner();
  const { id } = await params;
  const essay = await findGradedEssay(learner.id, id);
  if (!essay) notFound();

  const { grade } = essay;
  const states = new Map(grade.targetItems.map((t) => [t.id, t.state]));
  // Offsets are in code points, so slice the Essay by code point too.
  const chars = Array.from(essay.text);
  const spanText = (a: StoredAnnotation) => chars.slice(a.start, a.end).join("");

  return (
    <>
      <h1>Your Grade</h1>
      <p className={grade.complete ? "complete" : "not-complete"}>{grade.complete ? "Complete" : "Not Complete"}</p>
      {grade.padding.flagged && (
        <p role="alert" className="warning">
          Padding flagged: {grade.padding.explanation ?? "parts of this Essay repeat themselves or add filler to reach the length."}{" "}
          A padded Essay isn&apos;t Complete.
        </p>
      )}
      <section aria-labelledby="target-items">
        <h2 id="target-items">Target Items</h2>
        <ul className="target-items">
          {essay.prompt.targetItems.map((item) => {
            const state = states.get(item.id) ?? "missing";
            return (
              <li key={item.id}>
                <span lang="ja">{item.kind === "grammar" ? item.pattern : item.word}</span>{" "}
                <span className={`state state-${state}`}>{STATE_LABEL[state]}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-labelledby="essay-text">
        <h2 id="essay-text">Your Essay</h2>
        <p lang="ja" className="essay-text">
          <HighlightedEssay chars={chars} annotations={grade.annotations} />
        </p>
      </section>
      <section aria-labelledby="annotations">
        <h2 id="annotations">Annotations</h2>
        {grade.annotations.length === 0 ? (
          <p className="muted">No Annotations: nothing to correct or suggest.</p>
        ) : (
          <ol className="annotations">
            {grade.annotations.map((a) => (
              <li key={a.id}>
                <article id={`annotation-${a.id}`} className={`annotation annotation-${a.severity}`}>
                  <p>
                    <span className={`severity severity-${a.severity}`}>{SEVERITY_LABEL[a.severity]}</span>{" "}
                    <span className="category">{CATEGORY_LABEL[a.category]}</span>{" "}
                    <q lang="ja">{spanText(a)}</q>
                  </p>
                  <p>{a.explanation}</p>
                  <p className="muted">Alternatives:</p>
                  <ul className="alternatives">
                    {a.alternatives.map((alt, i) => (
                      <li key={i}>
                        <span lang="ja">{alt.text}</span>
                        {alt.aboveLevel && <span className="above-level"> Above your level</span>}
                      </li>
                    ))}
                  </ul>
                </article>
              </li>
            ))}
          </ol>
        )}
      </section>
      {grade.overallFeedback && (
        <section aria-labelledby="overall-feedback">
          <h2 id="overall-feedback">Overall Feedback</h2>
          <p className="overall-feedback">{grade.overallFeedback}</p>
        </section>
      )}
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

/**
 * The Essay with each Annotation's span highlighted and linked to its entry.
 * Annotations are in Essay order; one that overlaps an earlier one is listed but not highlighted.
 */
function HighlightedEssay({ chars, annotations }: { chars: string[]; annotations: StoredAnnotation[] }) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  annotations.forEach((a, i) => {
    if (a.start < cursor) return;
    if (a.start > cursor) parts.push(chars.slice(cursor, a.start).join(""));
    parts.push(
      <mark key={a.id} className={`annotation-${a.severity}`} title={`${SEVERITY_LABEL[a.severity]}: ${CATEGORY_LABEL[a.category]}`}>
        <a href={`#annotation-${a.id}`}>{chars.slice(a.start, a.end).join("")}</a>
        <sup aria-hidden="true">{i + 1}</sup>
      </mark>,
    );
    cursor = a.end;
  });
  parts.push(chars.slice(cursor).join(""));
  return <>{parts}</>;
}

// Auth-gated and per-Learner: no static shell.
export const instant = false;
