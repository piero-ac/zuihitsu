import { pool } from "./db";
import type { LearnerLevel } from "./learner-level";

/** A Vocab Item as a Target Item (GLOSSARY). Shape follows OpenJLPT vocab entries. */
export type VocabItem = {
  kind: "vocab";
  id: string;
  word: string;
  reading: string;
  otherForms: string[];
  meaning: string;
};

export type TargetItem = VocabItem;

export type Prompt = {
  targetItems: TargetItem[];
  minLength: number;
  maxLength: number;
};

/** Minimum Length per Learner Level (to be tuned). Maximum Length is about 3x. */
const MIN_LENGTH: Record<LearnerLevel, number> = { N5: 100, N4: 200, N3: 300, N2: 400, N1: 500 };

/** How many Vocab Items a Prompt asks for (the spec allows 3 to 5). */
const VOCAB_ITEMS_PER_PROMPT = 4;

/**
 * The Learner's Prompt: Vocab Items at their Learner Level, from the imported
 * OpenJLPT snapshot. Until Prompt proposal lands, the choice is a fixed
 * per-Learner shuffle, so the Prompt shown and the one graded on submit agree.
 */
export async function promptFor(learnerId: string, level: LearnerLevel): Promise<Prompt> {
  const { rows } = await pool.query<{
    id: string;
    word: string;
    reading: string;
    other_forms: string[];
    meanings: string[];
  }>(
    `SELECT id, word, reading, other_forms, meanings
       FROM vocab_item
      WHERE level = $1 AND NOT retired
      ORDER BY md5($2 || id)
      LIMIT $3`,
    [level, learnerId, VOCAB_ITEMS_PER_PROMPT],
  );
  const minLength = MIN_LENGTH[level];
  return {
    targetItems: rows.map((r) => ({
      kind: "vocab",
      id: r.id,
      word: r.word,
      reading: r.reading,
      otherForms: r.other_forms,
      meaning: r.meanings.join("; "),
    })),
    minLength,
    maxLength: minLength * 3,
  };
}
