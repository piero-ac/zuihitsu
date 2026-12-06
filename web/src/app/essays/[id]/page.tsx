import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { findGradedEssay, type StoredAnnotation } from "@/lib/essays";
import type { TargetItemState } from "@/lib/target-item";
import { CATEGORY_LABEL, SEVERITY_LABEL } from "../../annotation-labels";
import { ConfirmButton } from "../../confirm-button";
import { deleteEssayAction } from "./actions";
import { ReportButton } from "./report-button";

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
                  {a.reported ? <p className="reported">Reported</p> : <ReportButton annotationId={a.id} />}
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
 * The Essay with every Annotation's span highlighted, numbered and linked to its entry.
 * Annotations may overlap, so the text is cut wherever any span starts or ends. Each piece is
 * highlighted if any Annotation covers it (as an Error if any of those is one) and links to the
 * innermost of them; an Annotation's number follows its last piece.
 */
function HighlightedEssay({ chars, annotations }: { chars: string[]; annotations: StoredAnnotation[] }) {
  const cuts = [...new Set([0, chars.length, ...annotations.flatMap((a) => [a.start, a.end])])].sort((x, y) => x - y);
  const parts: ReactNode[] = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const [from, to] = [cuts[k], cuts[k + 1]];
    const text = chars.slice(from, to).join("");
    const covering = annotations.filter((a) => a.start <= from && to <= a.end);
    if (covering.length === 0) {
      parts.push(text);
      continue;
    }
    // Annotations are in Essay order, so the last to start is the innermost.
    const innermost = covering[covering.length - 1];
    const severity = covering.some((a) => a.severity === "error") ? "error" : "suggestion";
    const ending = annotations.flatMap((a, i) => (a.end === to && covering.includes(a) ? [{ a, n: i + 1 }] : []));
    parts.push(
      <mark
        key={from}
        className={`annotation-${severity}`}
        title={covering.map((a) => `${SEVERITY_LABEL[a.severity]}: ${CATEGORY_LABEL[a.category]}`).join("; ")}
      >
        <a href={`#annotation-${innermost.id}`}>{text}</a>
        {ending.map(({ a, n }) => (
          <sup key={a.id}>
            <a href={`#annotation-${a.id}`}>{n}</a>
          </sup>
        ))}
      </mark>,
    );
  }
  return <>{parts}</>;
}

// Auth-gated and per-Learner: no static shell.
export const instant = false;
