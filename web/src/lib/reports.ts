import { pool } from "./db";
import type { Annotation } from "./grading";
import type { LearnerLevel } from "./learner-level";
import { isUuid } from "./uuid";

/**
 * Reports: a Learner's flag that an Annotation may be wrong, with an optional
 * comment. A Report never touches the Grade or the Target Item History; it is
 * only read back by the admin page.
 */

const MAX_COMMENT_LENGTH = 2000;

/**
 * Reports one of the Learner's own Annotations. Reporting it again does nothing.
 * Returns false if the Annotation doesn't exist or isn't on the Learner's Essay.
 */
export async function reportAnnotation(
  learnerId: string,
  annotationId: string,
  comment: string,
  /** From the app clock (`now()`). */
  reportedAt: Date,
): Promise<boolean> {
  if (!isUuid(annotationId)) return false;
  const trimmed = comment.trim().slice(0, MAX_COMMENT_LENGTH);
  const { rowCount } = await pool.query(
    `INSERT INTO report (annotation_id, comment, reported_at)
     SELECT a.id, $3, $4 FROM annotation a JOIN essay e ON e.id = a.essay_id
      WHERE a.id = $1 AND e.learner_id = $2
     ON CONFLICT (annotation_id) DO NOTHING`,
    [annotationId, learnerId, trimmed === "" ? null : trimmed, reportedAt],
  );
  if (rowCount) return true;
  const { rows } = await pool.query(
    "SELECT 1 FROM annotation a JOIN essay e ON e.id = a.essay_id WHERE a.id = $1 AND e.learner_id = $2",
    [annotationId, learnerId],
  );
  return rows.length > 0;
}

export type ReportForAdmin = {
  id: string;
  reportedAt: Date;
  reviewed: boolean;
  comment: string | null;
  learnerLevel: LearnerLevel;
  annotation: Pick<Annotation, "category" | "severity" | "explanation" | "alternatives">;
  /** The Essay text around the Annotation, split so the span can be marked. */
  context: { before: string; span: string; after: string };
};

/** Code points of Essay text shown on each side of the reported span. */
const CONTEXT_CHARS = 60;

/** Every Report, newest first, with its Annotation and Essay context. */
export async function listReports(): Promise<ReportForAdmin[]> {
  const { rows } = await pool.query(
    `SELECT r.id, r.reported_at, r.reviewed_at, r.comment, e.learner_level, e.text,
            a.start_offset, a.end_offset, a.category, a.severity, a.explanation, a.alternatives
       FROM report r
       JOIN annotation a ON a.id = r.annotation_id
       JOIN essay e ON e.id = a.essay_id
      ORDER BY r.reported_at DESC, r.id`,
  );
  return rows.map((row) => {
    // Offsets are code points.
    const chars = Array.from(row.text as string);
    const from = Math.max(0, row.start_offset - CONTEXT_CHARS);
    const to = Math.min(chars.length, row.end_offset + CONTEXT_CHARS);
    return {
      id: row.id,
      reportedAt: row.reported_at,
      reviewed: row.reviewed_at !== null,
      comment: row.comment,
      learnerLevel: row.learner_level,
      annotation: {
        category: row.category,
        severity: row.severity,
        explanation: row.explanation,
        alternatives: row.alternatives,
      },
      context: {
        before: (from > 0 ? "…" : "") + chars.slice(from, row.start_offset).join(""),
        span: chars.slice(row.start_offset, row.end_offset).join(""),
        after: chars.slice(row.end_offset, to).join("") + (to < chars.length ? "…" : ""),
      },
    };
  });
}

/** `reviewedAt` comes from the app clock (`now()`). */
export async function markReportReviewed(reportId: string, reviewedAt: Date): Promise<void> {
  if (!isUuid(reportId)) return;
  await pool.query("UPDATE report SET reviewed_at = $2 WHERE id = $1 AND reviewed_at IS NULL", [reportId, reviewedAt]);
}
