import type { PoolClient } from "pg";
import { pool } from "./db";

/**
 * The daily grading limit: each Learner can have this many Essays graded per
 * UTC day. The value is stored configuration (`app_config.daily_grading_limit`,
 * default 5). Only successful gradings count (`grading_usage`).
 */

const DEFAULT_DAILY_LIMIT = 5;

export type GradingAllowance = {
  limit: number;
  left: number;
  /** When today's gradings reset (next midnight UTC). */
  resetsAt: Date;
};

export async function dailyGradingLimit(): Promise<number> {
  const { rows } = await pool.query<{ value: unknown }>(
    "SELECT value FROM app_config WHERE key = 'daily_grading_limit'",
  );
  const value = rows[0]?.value;
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : DEFAULT_DAILY_LIMIT;
}

/** Changes the stored limit (admin page). It applies from the next request; no deploy needed. */
export async function setDailyGradingLimit(limit: number): Promise<void> {
  if (!Number.isInteger(limit) || limit < 0) throw new RangeError(`invalid daily grading limit: ${limit}`);
  await pool.query(
    `INSERT INTO app_config (key, value, updated_at) VALUES ('daily_grading_limit', $1, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify(limit)],
  );
}

function utcDayStart(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
}

export async function gradingAllowance(learnerId: string, now: Date): Promise<GradingAllowance> {
  const dayStart = utcDayStart(now);
  const resetsAt = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const [limit, used] = await Promise.all([
    dailyGradingLimit(),
    pool
      .query<{ used: number }>(
        "SELECT count(*)::int AS used FROM grading_usage WHERE learner_id = $1 AND graded_at >= $2 AND graded_at < $3",
        [learnerId, dayStart, resetsAt],
      )
      .then((r) => r.rows[0].used),
  ]);
  return { limit, left: Math.max(0, limit - used), resetsAt };
}

/** Counts one successful grading. Call inside the transaction that saves the Grade. */
export async function recordGrading(client: PoolClient, learnerId: string, gradedAt: Date): Promise<void> {
  await client.query("INSERT INTO grading_usage (learner_id, graded_at) VALUES ($1, $2)", [learnerId, gradedAt]);
}

/** "You've used all 5 gradings for today. Grading is available again at 00:00 UTC, in 3 hours." */
export function limitReachedMessage({ limit, resetsAt }: GradingAllowance, now: Date): string {
  const minutes = Math.max(1, Math.ceil((resetsAt.getTime() - now.getTime()) / 60_000));
  const wait =
    minutes < 60
      ? `${minutes} minute${minutes === 1 ? "" : "s"}`
      : `${Math.ceil(minutes / 60)} hour${Math.ceil(minutes / 60) === 1 ? "" : "s"}`;
  return `You've used all ${limit} gradings for today. Grading is available again at 00:00 UTC, in ${wait}.`;
}
