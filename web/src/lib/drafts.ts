import { pool } from "./db";
import type { LearnerLevel } from "./learner-level";
import { promptFor, type Prompt } from "./prompt";

/**
 * A Learner's Draft (GLOSSARY): their current Prompt and the unsubmitted Essay text written against it.
 * A Learner has at most one. Its Prompt is kept as it was when started, even if the Learner Level changes.
 */
export type Draft = {
  id: string;
  learnerLevel: LearnerLevel;
  prompt: Prompt;
  text: string;
};

type DraftRow = { id: string; learner_level: LearnerLevel; prompt: Prompt; text: string };

function toDraft(row: DraftRow): Draft {
  return { id: row.id, learnerLevel: row.learner_level, prompt: row.prompt, text: row.text };
}

export async function findDraft(learnerId: string): Promise<Draft | null> {
  const { rows } = await pool.query<DraftRow>(
    "SELECT id, learner_level, prompt, text FROM draft WHERE learner_id = $1",
    [learnerId],
  );
  return rows[0] ? toDraft(rows[0]) : null;
}

/** Replaces any Draft with a fresh Prompt at `level` and no text. */
export async function startNewDraft(learnerId: string, level: LearnerLevel): Promise<Draft> {
  const prompt = await promptFor(learnerId, level);
  const { rows } = await pool.query<DraftRow>(
    `INSERT INTO draft (learner_id, learner_level, prompt) VALUES ($1, $2, $3)
     ON CONFLICT (learner_id) DO UPDATE
       SET id = gen_random_uuid(), learner_level = EXCLUDED.learner_level, prompt = EXCLUDED.prompt,
           text = '', updated_at = now()
     RETURNING id, learner_level, prompt, text`,
    [learnerId, level, JSON.stringify(prompt)],
  );
  return toDraft(rows[0]);
}

/**
 * The Draft to show the Learner. Starts one if they have none. An untouched Draft (no text) from
 * another Learner Level is replaced, so changing level gives a Prompt at the new level unless
 * the Learner has already started writing.
 */
export async function currentDraft(learnerId: string, level: LearnerLevel): Promise<Draft> {
  const draft = await findDraft(learnerId);
  if (draft && (draft.text !== "" || draft.learnerLevel === level)) return draft;
  return startNewDraft(learnerId, level);
}

/**
 * Saves the text of the Learner's Draft `draftId`. A no-op if that Draft has since been
 * submitted or replaced (e.g. by a new Prompt in another tab), so a late save can't revive it.
 */
export async function saveDraftText(learnerId: string, draftId: string, text: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    "UPDATE draft SET text = $3, updated_at = now() WHERE learner_id = $1 AND id = $2",
    [learnerId, draftId, text],
  );
  return rowCount === 1;
}

/** Ends the Draft once its Essay has been submitted. */
export async function deleteDraft(learnerId: string, draftId: string): Promise<void> {
  await pool.query("DELETE FROM draft WHERE learner_id = $1 AND id = $2", [learnerId, draftId]);
}
