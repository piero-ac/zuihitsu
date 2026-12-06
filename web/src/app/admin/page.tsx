import { requireAdmin } from "@/lib/admin";
import { dailyGradingLimit } from "@/lib/daily-limit";
import { listReports } from "@/lib/reports";
import { CATEGORY_LABEL, SEVERITY_LABEL } from "../annotation-labels";
import { LocalDate } from "../local-date";
import { markReportReviewedAction } from "./actions";
import { DailyLimitForm } from "./daily-limit-form";

/** Admin only (ADMIN_EMAILS): Reports to review, and the daily grading limit. */
export default async function AdminPage() {
  await requireAdmin();
  const [reports, limit] = await Promise.all([listReports(), dailyGradingLimit()]);

  return (
    <>
      <h1>Admin</h1>
      <section aria-labelledby="daily-limit">
        <h2 id="daily-limit">Daily grading limit</h2>
        <p className="muted">How many Essays each Learner can have graded per UTC day. Changes apply straight away.</p>
        <DailyLimitForm key={limit} limit={limit} />
      </section>
      <section aria-labelledby="reports">
        <h2 id="reports">Reports</h2>
        {reports.length === 0 ? (
          <p className="muted">No Reports yet.</p>
        ) : (
          <ol className="reports">
            {reports.map((r) => (
              <li key={r.id}>
                <article className="report" aria-label={`Report from ${r.reportedAt.toISOString()}`}>
                  <p className="muted">
                    Reported <LocalDate date={r.reportedAt} /> · Learner Level {r.learnerLevel} ·{" "}
                    {r.reviewed ? <strong>Reviewed</strong> : <span>Not reviewed</span>}
                  </p>
                  <p lang="ja" className="report-context">
                    {r.context.before}
                    <mark className={`annotation-${r.annotation.severity}`}>{r.context.span}</mark>
                    {r.context.after}
                  </p>
                  <p>
                    <span className={`severity severity-${r.annotation.severity}`}>
                      {SEVERITY_LABEL[r.annotation.severity]}
                    </span>{" "}
                    <span className="category">{CATEGORY_LABEL[r.annotation.category]}</span> {r.annotation.explanation}
                  </p>
                  <p>
                    Alternatives:{" "}
                    {r.annotation.alternatives.map((alt, i) => (
                      <span key={i} lang="ja">
                        {i > 0 && "、"}
                        {alt.text}
                        {alt.aboveLevel && <span className="above-level"> (above level)</span>}
                      </span>
                    ))}
                  </p>
                  <p>
                    {r.comment ? (
                      <>
                        Comment: <q>{r.comment}</q>
                      </>
                    ) : (
                      <span className="muted">No comment</span>
                    )}
                  </p>
                  {!r.reviewed && (
                    <form action={markReportReviewedAction.bind(null, r.id)}>
                      <button type="submit">Mark reviewed</button>
                    </form>
                  )}
                </article>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

// Admin-gated and always fresh: no static shell.
export const instant = false;
