import { recordGrading } from "./daily-limit";
import { pool } from "./db";
import type { GradeResult } from "./grading";
import type { LearnerLevel } from "./learner-level";
import type { Prompt } from "./prompt";

export type GradedEssay = {
  id: string;
  text: string;
  learnerLevel: LearnerLevel;
  prompt: Prompt;
  submittedAt: Date;
  grade: GradeResult;
};

/**
 * Saves an Essay with its Grade, together: a Grade is saved only once fully
 * produced. The same transaction counts the grading toward the daily limit.
 */
export async function saveGradedEssay(input: {
  learnerId: string;
  learnerLevel: LearnerLevel;
  prompt: Prompt;
  text: string;
  grade: GradeResult;
  /** From the app clock (`now()`), so a controlled clock under E2E applies. */
  gradedAt: Date;
}): Promise<string> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ id: string }>(
      "INSERT INTO essay (learner_id, learner_level, prompt, text) VALUES ($1, $2, $3, $4) RETURNING id",
      [input.learnerId, input.learnerLevel, JSON.stringify(input.prompt), input.text],
    );
    const essayId = rows[0].id;
    await client.query("INSERT INTO grade (essay_id, target_items, complete) VALUES ($1, $2, $3)", [
      essayId,
      JSON.stringify(input.grade.targetItems),
      input.grade.complete,
    ]);
    await recordGrading(client, input.learnerId, input.gradedAt);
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
  if (!/^[0-9a-f-]{36}$/i.test(essayId)) return;
  await pool.query("DELETE FROM essay WHERE id = $1 AND learner_id = $2", [essayId, learnerId]);
}

/** A Learner's own graded Essay, or null if it doesn't exist or isn't theirs. */
export async function findGradedEssay(learnerId: string, essayId: string): Promise<GradedEssay | null> {
  if (!/^[0-9a-f-]{36}$/i.test(essayId)) return null;
  const { rows } = await pool.query(
    `SELECT e.id, e.text, e.learner_level, e.prompt, e.submitted_at, g.target_items, g.complete
       FROM essay e JOIN grade g ON g.essay_id = e.id
      WHERE e.id = $1 AND e.learner_id = $2`,
    [essayId, learnerId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    text: row.text,
    learnerLevel: row.learner_level,
    prompt: row.prompt,
    submittedAt: row.submitted_at,
    grade: { targetItems: row.target_items, complete: row.complete },
  };
}
