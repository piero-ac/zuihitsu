import { pool } from "./db";
import { liveGrammarPointIds } from "./grading";
import type { LearnerLevel } from "./learner-level";
import { levelBelow, proposeSwap, proposeTargetItems, type ProposalInput } from "./prompt-proposal";
import type { TargetItem, TargetItemState } from "./target-item";
import { suggestTopic } from "./topic";

export type { GrammarPoint, TargetItem, VocabItem } from "./target-item";

export type PolitenessLevel = "polite" | "plain";

export type Prompt = {
  targetItems: TargetItem[];
  minLength: number;
  maxLength: number;
  /** Optional suggestion; never sent to grading. Missing on Prompts made before Topics existed. */
  topic?: string;
  /** Missing on Prompts made before it was stored: those are polite. */
  politenessLevel?: PolitenessLevel;
};

/** Prompts made before the Politeness Level was stored are polite. */
const DEFAULT_POLITENESS_LEVEL: PolitenessLevel = "polite";

/** The Politeness Level an Essay for `prompt` must be written in. */
export function politenessLevelOf(prompt: Prompt): PolitenessLevel {
  return prompt.politenessLevel ?? DEFAULT_POLITENESS_LEVEL;
}

/** Minimum Length per Learner Level (to be tuned). Maximum Length is about 3x. */
const MIN_LENGTH: Record<LearnerLevel, number> = { N5: 100, N4: 200, N3: 300, N2: 400, N1: 500 };

/** N5 and N4 Prompts are polite. From N3 the Learner chooses (polite until they do). */
export function learnerChoosesPoliteness(level: LearnerLevel): boolean {
  return level !== "N5" && level !== "N4";
}

/** Vocab Items with these JMdict parts of speech aren't proposed (e.g. the N4 interjection あ). */
const UNPROMPTABLE_POS = ["int"];

/**
 * A new Prompt for the Learner: Target Items proposed from their Target Item History
 * (`proposeTargetItems`), at their Learner Level plus about one from the level below. Only live
 * Grammar Points (whose Detection Rule passes its test sentences) are offered. Candidates are
 * shuffled, so items that rank equally vary between Prompts.
 */
export async function promptFor(learnerId: string, level: LearnerLevel, now: Date): Promise<Prompt> {
  const input = await proposalInput(learnerId, level, now);
  const proposal = proposeTargetItems(input);
  const targetItems = await targetItemsById([...proposal.grammarPoints, ...proposal.vocabItems]);
  const minLength = MIN_LENGTH[level];
  return {
    targetItems,
    minLength,
    maxLength: minLength * 3,
    topic: suggestTopic(targetItems),
    politenessLevel: DEFAULT_POLITENESS_LEVEL,
  };
}

/**
 * `prompt` with Target Item `itemId` swapped for another of the same kind from the same pool,
 * the others unchanged, or null if there is no other. Items in `skip` were swapped out before.
 */
export async function promptWithSwap(
  learnerId: string,
  level: LearnerLevel,
  prompt: Prompt,
  itemId: string,
  skip: string[],
  now: Date,
): Promise<Prompt | null> {
  const input = await proposalInput(learnerId, level, now);
  const current = prompt.targetItems.map((i) => i.id);
  const swapOutKind = prompt.targetItems.find((i) => i.id === itemId)?.kind;
  const swapIn = proposeSwap({ ...input, current, swapOut: itemId, swapOutKind, skip });
  if (!swapIn) return null;
  const [item] = await targetItemsById([swapIn]);
  if (!item) return null;
  const targetItems = prompt.targetItems.map((i) => (i.id === itemId ? item : i));
  return { ...prompt, targetItems, topic: suggestTopic(targetItems) };
}

async function proposalInput(learnerId: string, level: LearnerLevel, now: Date): Promise<ProposalInput> {
  const levels = [level, levelBelow(level)].filter((l) => l !== null);
  const [live, candidates, history] = await Promise.all([
    liveGrammarPointIds(),
    pool.query<{ id: string; kind: TargetItem["kind"]; level: LearnerLevel }>(
      `SELECT id, kind, level FROM (
         SELECT id, 'grammar' AS kind, level FROM grammar_point WHERE level = ANY($1) AND NOT retired
         UNION ALL
         SELECT id, 'vocab' AS kind, level FROM vocab_item
          WHERE level = ANY($1) AND NOT retired AND NOT (pos && $2)
       ) c ORDER BY random()`,
      [levels, UNPROMPTABLE_POS],
    ),
    pool.query<{ item_id: string; state: TargetItemState; graded_at: Date }>(
      "SELECT item_id, state, graded_at FROM target_item_history WHERE learner_id = $1",
      [learnerId],
    ),
  ]);
  const liveIds = new Set(live);
  return {
    learnerLevel: level,
    candidates: candidates.rows.filter((c) => c.kind === "vocab" || liveIds.has(c.id)),
    history: history.rows.map((r) => ({ itemId: r.item_id, state: r.state, gradedAt: r.graded_at })),
    now,
  };
}

/** The Target Items with these ids, in the same order. */
async function targetItemsById(ids: string[]): Promise<TargetItem[]> {
  const [grammar, vocab] = await Promise.all([
    pool.query<{ id: string; pattern: string; meaning: string; formation: string }>(
      "SELECT id, pattern, meaning, formation FROM grammar_point WHERE id = ANY($1)",
      [ids],
    ),
    pool.query<{ id: string; word: string; reading: string; other_forms: string[]; meanings: string[] }>(
      "SELECT id, word, reading, other_forms, meanings FROM vocab_item WHERE id = ANY($1)",
      [ids],
    ),
  ]);
  const byId = new Map<string, TargetItem>();
  for (const r of grammar.rows) byId.set(r.id, { kind: "grammar", ...r });
  for (const r of vocab.rows) {
    byId.set(r.id, {
      kind: "vocab",
      id: r.id,
      word: r.word,
      reading: r.reading,
      otherForms: r.other_forms,
      meaning: r.meanings.join("; "),
    });
  }
  return ids.map((id) => byId.get(id)).filter((i) => i !== undefined);
}
