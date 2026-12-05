import { pool } from "./db";
import { liveGrammarPointIds } from "./grading";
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

/** A Grammar Point as a Target Item (GLOSSARY). Shape follows OpenJLPT grammar entries. */
export type GrammarPoint = {
  kind: "grammar";
  id: string;
  pattern: string;
  meaning: string;
  /** How it attaches, e.g. "Verb-te + いる". */
  formation: string;
};

export type TargetItem = GrammarPoint | VocabItem;

export type Prompt = {
  targetItems: TargetItem[];
  minLength: number;
  maxLength: number;
};

/** Minimum Length per Learner Level (to be tuned). Maximum Length is about 3x. */
const MIN_LENGTH: Record<LearnerLevel, number> = { N5: 100, N4: 200, N3: 300, N2: 400, N1: 500 };

/** How many Vocab Items a Prompt asks for (the spec allows 3 to 5). */
const VOCAB_ITEMS_PER_PROMPT = 4;

/** How many Grammar Points a Prompt asks for (the spec allows 2 to 3). */
const GRAMMAR_POINTS_PER_PROMPT = 3;

/**
 * The Learner's Prompt: Grammar Points and Vocab Items at their Learner Level,
 * from the imported OpenJLPT snapshot. Only live Grammar Points (whose
 * Detection Rule passes its test sentences) are offered. Until Prompt
 * proposal lands, the choice is a fixed per-Learner shuffle, so the Prompt
 * shown and the one graded on submit agree.
 */
export async function promptFor(learnerId: string, level: LearnerLevel): Promise<Prompt> {
  const [grammarPoints, vocabItems] = await Promise.all([
    grammarPointsFor(learnerId, level),
    vocabItemsFor(learnerId, level),
  ]);
  const minLength = MIN_LENGTH[level];
  return {
    targetItems: [...grammarPoints, ...vocabItems],
    minLength,
    maxLength: minLength * 3,
  };
}

async function grammarPointsFor(learnerId: string, level: LearnerLevel): Promise<GrammarPoint[]> {
  const live = await liveGrammarPointIds();
  const { rows } = await pool.query<{ id: string; pattern: string; meaning: string; formation: string }>(
    `SELECT id, pattern, meaning, formation
       FROM grammar_point
      WHERE level = $1 AND NOT retired AND id = ANY($2)
      ORDER BY md5($3 || id)
      LIMIT $4`,
    [level, live, learnerId, GRAMMAR_POINTS_PER_PROMPT],
  );
  return rows.map((r) => ({ kind: "grammar", ...r }));
}

async function vocabItemsFor(learnerId: string, level: LearnerLevel): Promise<VocabItem[]> {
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
  return rows.map((r) => ({
    kind: "vocab",
    id: r.id,
    word: r.word,
    reading: r.reading,
    otherForms: r.other_forms,
    meaning: r.meanings.join("; "),
  }));
}
