import { LEARNER_LEVELS, type LearnerLevel } from "./learner-level";
import type { TargetItem, TargetItemState } from "./target-item";
import { DAY_MS } from "./time";

/**
 * Prompt proposal (spec, "Prompt proposal"): which Target Items a new Prompt asks for, and
 * what a swap draws. Pure, so it's unit-tested with a given history and date.
 *
 * Ranking within a pool:
 *   1. items Attempted recently (their latest recent result is Attempted), most recent first;
 *   2. items never used (not in the history), in candidate order;
 *   3. the rest, least recently seen first.
 * Items Satisfied several times recently are left out, unless needed to reach the minimum count.
 * Ties keep candidate order, so the caller shuffles candidates for variety.
 */

/** A Target Item that may be proposed. */
export type Candidate = { id: string; kind: TargetItem["kind"]; level: LearnerLevel };

/** One Target Item's state in one graded Essay. */
export type HistoryEntry = { itemId: string; state: TargetItemState; gradedAt: Date };

export type ProposalInput = {
  learnerLevel: LearnerLevel;
  /** Live, non-retired items at the Learner Level and the level below. Order breaks ties. */
  candidates: Candidate[];
  /** The Learner's Target Item History. */
  history: HistoryEntry[];
  now: Date;
};

export type Proposal = {
  /** Ids in priority order; the item from the level below (if any) comes last. */
  grammarPoints: string[];
  vocabItems: string[];
};

/** How far back "recent" reaches. */
export const RECENT_DAYS = 14;
/** Satisfied this many times recently, an item is left out. */
export const SATISFIED_TIMES_TO_LEAVE_OUT = 3;

const COUNT = { grammar: 3, vocab: 4 } as const;
/** The spec allows 2–3 Grammar Points and 3–5 Vocab Items. */
const MINIMUM = { grammar: 2, vocab: 3 } as const;

type Ranked = Candidate & { tier: 0 | 1 | 2; key: number };

/** The level below `level`, or null for N5. */
export function levelBelow(level: LearnerLevel): LearnerLevel | null {
  const i = LEARNER_LEVELS.indexOf(level);
  return i > 0 ? LEARNER_LEVELS[i - 1] : null;
}

function rank(input: ProposalInput): { ranked: Ranked[]; leftOut: Ranked[] } {
  const recentFrom = input.now.getTime() - RECENT_DAYS * DAY_MS;
  const byItem = new Map<string, HistoryEntry[]>();
  for (const entry of input.history) {
    const list = byItem.get(entry.itemId) ?? [];
    list.push(entry);
    byItem.set(entry.itemId, list);
  }
  const ranked: Ranked[] = [];
  const leftOut: Ranked[] = [];
  input.candidates.forEach((candidate, order) => {
    const entries = [...(byItem.get(candidate.id) ?? [])].sort((a, b) => b.gradedAt.getTime() - a.gradedAt.getTime());
    if (entries.length === 0) {
      ranked.push({ ...candidate, tier: 1, key: order });
      return;
    }
    const lastSeen = entries[0].gradedAt.getTime();
    const recent = entries.filter((e) => e.gradedAt.getTime() > recentFrom);
    const item: Ranked =
      recent[0]?.state === "attempted"
        ? { ...candidate, tier: 0, key: -recent[0].gradedAt.getTime() }
        : { ...candidate, tier: 2, key: lastSeen };
    const satisfied = recent.filter((e) => e.state === "satisfied").length;
    (satisfied >= SATISFIED_TIMES_TO_LEAVE_OUT ? leftOut : ranked).push(item);
  });
  const byRank = (a: Ranked, b: Ranked) => a.tier - b.tier || a.key - b.key;
  ranked.sort(byRank);
  // Least recently seen first, should any be needed.
  leftOut.sort((a, b) => a.key - b.key);
  return { ranked, leftOut };
}

/** Proposes the Target Items of a new Prompt. */
export function proposeTargetItems(input: ProposalInput): Proposal {
  const { ranked, leftOut } = rank(input);
  const below = levelBelow(input.learnerLevel);
  const atLevel = ranked.filter((c) => c.level === input.learnerLevel);
  const lower = ranked.filter((c) => c.level === below);

  // About one item from the level below: the best-ranked of either kind (a Vocab Item on a tie).
  const lowerItem = lower.reduce<Ranked | null>((best, c) => {
    if (!best) return c;
    if (c.tier !== best.tier) return c.tier < best.tier ? c : best;
    if (c.tier === 1 || c.key === best.key) return best.kind === "vocab" ? best : c.kind === "vocab" ? c : best;
    return c.key < best.key ? c : best;
  }, null);

  function pick(kind: Candidate["kind"]): string[] {
    const reserved = lowerItem?.kind === kind ? 1 : 0;
    const chosen = atLevel.filter((c) => c.kind === kind).slice(0, COUNT[kind] - reserved);
    // Short at the Learner Level: the level below fills in.
    const fill = lower.filter((c) => c.kind === kind && c !== lowerItem);
    chosen.push(...fill.slice(0, COUNT[kind] - reserved - chosen.length));
    if (lowerItem?.kind === kind) chosen.push(lowerItem);
    // Still short of the minimum: bring back recently Satisfied items.
    const back = leftOut.filter((c) => c.kind === kind);
    chosen.push(...back.slice(0, MINIMUM[kind] - chosen.length));
    return chosen.map((c) => c.id);
  }

  return { grammarPoints: pick("grammar"), vocabItems: pick("vocab") };
}

/**
 * The item to swap in for `swapOut`: the best-ranked item of the same kind and level that isn't
 * in the Prompt (`current`) and wasn't Satisfied several times recently. Items in `skip` (already
 * swapped out of this Prompt) come only once nothing else is left. Null if the pool has nothing else.
 * An item that is no longer a candidate (retired, or a Grammar Point no longer live) is swapped
 * for one of `swapOutKind` at the Learner Level, or the level below if none is left.
 */
export function proposeSwap(
  input: ProposalInput & { current: string[]; swapOut: string; swapOutKind?: Candidate["kind"]; skip: string[] },
): string | null {
  const ranked = rank(input).ranked.filter((c) => !input.current.includes(c.id));
  const out = input.candidates.find((c) => c.id === input.swapOut);
  let pool: Ranked[];
  if (out) {
    pool = ranked.filter((c) => c.kind === out.kind && c.level === out.level);
  } else if (input.swapOutKind) {
    const ofKind = ranked.filter((c) => c.kind === input.swapOutKind);
    const atLevel = ofKind.filter((c) => c.level === input.learnerLevel);
    pool = atLevel.length > 0 ? atLevel : ofKind;
  } else {
    return null;
  }
  const next = pool.find((c) => !input.skip.includes(c.id)) ?? pool[0];
  return next?.id ?? null;
}
