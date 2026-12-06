import { recordGrading } from "./daily-limit";
import { pool } from "./db";
import type { Annotation, GradeResult } from "./grading";
import type { LearnerLevel } from "./learner-level";
import type { Prompt } from "./prompt";
import { isUuid } from "./uuid";

/** A saved Annotation, with the stable id Reports point at, and whether the Learner Reported it. */
export type StoredAnnotation = Annotation & { id: string; reported: boolean };

export type StoredGrade = Omit<GradeResult, "annotations"> & { annotations: StoredAnnotation[] };

export type GradedEssay = {
  id: string;
  text: string;
  learnerLevel: LearnerLevel;
  prompt: Prompt;
  submittedAt: Date;
  grade: StoredGrade;
};

/**
 * Saves an Essay with its Grade, together: a Grade is saved only once fully
 * produced. The same transaction updates the Target Item History and counts the grading
 * toward the daily limit.
 */
export async function saveGradedEssay(input: {
  learnerId: string;
  learnerLevel: LearnerLevel;
  prompt: Prompt;
  text: string;
  grade: GradeResult;
  /** Both from the app clock (`now()`), so a controlled clock under E2E applies. */
  submittedAt: Date;
  gradedAt: Date;
  /** The grading reserved by `reserveGrading`, counted as used once the Grade is saved. */
  reservationId: string;
}): Promise<string> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO essay (learner_id, learner_level, prompt, text, submitted_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [input.learnerId, input.learnerLevel, JSON.stringify(input.prompt), input.text, input.submittedAt],
    );
    const essayId = rows[0].id;
    const { grade } = input;
    await client.query(
      `INSERT INTO grade
         (essay_id, target_items, complete, overall_feedback, padding_flagged, padding_explanation, graded_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        essayId,
        JSON.stringify(grade.targetItems),
        grade.complete,
        grade.overallFeedback,
        grade.padding.flagged,
        grade.padding.explanation,
        input.gradedAt,
      ],
    );
    for (const [position, a] of grade.annotations.entries()) {
      await client.query(
        `INSERT INTO annotation
           (essay_id, position, start_offset, end_offset, category, severity, explanation, alternatives)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [essayId, position, a.start, a.end, a.category, a.severity, a.explanation, JSON.stringify(a.alternatives)],
      );
    }
    // The Learner's Target Item History, which proposes their next Prompts.
    for (const item of grade.targetItems) {
      await client.query(
        `INSERT INTO target_item_history (essay_id, learner_id, item_id, state, graded_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [essayId, input.learnerId, item.id, item.state, input.gradedAt],
      );
    }
    await recordGrading(client, input.reservationId, input.gradedAt);
    await client.query("COMMIT");
    return essayId;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export type EssaySummary = {
  id: string;
  /** The start of the Essay's text, to tell Essays apart in the history. */
  opening: string;
  submittedAt: Date;
  complete: boolean;
};

/** A Learner's graded Essays, newest first. */
export async function listGradedEssays(learnerId: string): Promise<EssaySummary[]> {
  const { rows } = await pool.query(
    `SELECT e.id, left(e.text, 30) AS opening, e.submitted_at, g.complete
       FROM essay e JOIN grade g ON g.essay_id = e.id
      WHERE e.learner_id = $1
      ORDER BY e.submitted_at DESC, e.id`,
    [learnerId],
  );
  return rows.map((row) => ({
    id: row.id,
    opening: row.opening,
    submittedAt: row.submitted_at,
    complete: row.complete,
  }));
}

/**
 * Permanently deletes a Learner's own Essay. Its Grade and anything else derived
 * from it go with it through `ON DELETE CASCADE` on `essay(id)`.
 */
export async function deleteEssay(learnerId: string, essayId: string): Promise<void> {
  if (!isUuid(essayId)) return;
  await pool.query("DELETE FROM essay WHERE id = $1 AND learner_id = $2", [essayId, learnerId]);
}

/** A Learner's own graded Essay, or null if it doesn't exist or isn't theirs. */
export async function findGradedEssay(learnerId: string, essayId: string): Promise<GradedEssay | null> {
  if (!isUuid(essayId)) return null;
  const { rows } = await pool.query(
    `SELECT e.id, e.text, e.learner_level, e.prompt, e.submitted_at, g.target_items, g.complete,
            g.overall_feedback, g.padding_flagged, g.padding_explanation
       FROM essay e JOIN grade g ON g.essay_id = e.id
      WHERE e.id = $1 AND e.learner_id = $2`,
    [essayId, learnerId],
  );
  const row = rows[0];
  if (!row) return null;
  const { rows: annotations } = await pool.query(
    `SELECT a.id, a.start_offset, a.end_offset, a.category, a.severity, a.explanation, a.alternatives,
            (r.id IS NOT NULL) AS reported
       FROM annotation a LEFT JOIN report r ON r.annotation_id = a.id
      WHERE a.essay_id = $1 ORDER BY a.position`,
    [essayId],
  );
  return {
    id: row.id,
    text: row.text,
    learnerLevel: row.learner_level,
    prompt: row.prompt,
    submittedAt: row.submitted_at,
    grade: {
      targetItems: row.target_items,
      complete: row.complete,
      overallFeedback: row.overall_feedback,
      padding: { flagged: row.padding_flagged, explanation: row.padding_explanation },
      annotations: annotations.map((a) => ({
        id: a.id,
        start: a.start_offset,
        end: a.end_offset,
        category: a.category,
        severity: a.severity,
        explanation: a.explanation,
        alternatives: a.alternatives,
        reported: a.reported,
      })),
    },
  };
}
