import type { PoolClient } from "pg";
import { pool } from "./db";
import { DAY_MS } from "./time";

/**
 * The daily grading limit: each Learner can have this many Essays graded per
 * UTC day. The value is stored configuration (`app_config.daily_grading_limit`,
 * default 5). Only successful gradings count (`grading_usage`); a Submit
 * reserves one while its grading runs.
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

function utcDay(at: Date): { dayStart: Date; resetsAt: Date } {
  const dayStart = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
  return { dayStart, resetsAt: new Date(dayStart.getTime() + DAY_MS) };
}

/**
 * How long a reservation counts while its grading runs. A grading takes at most about 5 minutes
 * (two LLM calls), so only a reservation left behind by a crash outlives this.
 */
const RESERVATION_MS = 15 * 60_000;

/** Gradings used today: successful ones, plus reservations of gradings still running. */
async function usedToday(db: Pick<PoolClient, "query">, learnerId: string, now: Date): Promise<number> {
  const { dayStart, resetsAt } = utcDay(now);
  const { rows } = await db.query<{ used: number }>(
    `SELECT count(*)::int AS used FROM grading_usage
      WHERE learner_id = $1 AND graded_at >= $2 AND graded_at < $3
        AND (reserved_until IS NULL OR reserved_until > $4)`,
    [learnerId, dayStart, resetsAt, now],
  );
  return rows[0].used;
}

export async function gradingAllowance(learnerId: string, now: Date): Promise<GradingAllowance> {
  const [limit, used] = await Promise.all([dailyGradingLimit(), usedToday(pool, learnerId, now)]);
  return { limit, left: Math.max(0, limit - used), resetsAt: utcDay(now).resetsAt };
}

export type GradingReservation = { ok: true; id: string } | { ok: false; allowance: GradingAllowance };

/**
 * Takes one of today's gradings for a Submit before the grading service is called, or reports
 * that the limit is reached. Atomic per Learner (an advisory lock), so racing Submits can't both
 * take the last one. Follow it with `recordGrading` (Grade saved) or `releaseGrading` (failed).
 */
export async function reserveGrading(learnerId: string, now: Date): Promise<GradingReservation> {
  const limit = await dailyGradingLimit();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('grading_usage:' || $1, 0))", [learnerId]);
    const used = await usedToday(client, learnerId, now);
    if (used >= limit) {
      await client.query("ROLLBACK");
      return { ok: false, allowance: { limit, left: 0, resetsAt: utcDay(now).resetsAt } };
    }
    const { rows } = await client.query<{ id: string }>(
      "INSERT INTO grading_usage (learner_id, graded_at, reserved_until) VALUES ($1, $2, $3) RETURNING id::text",
      [learnerId, now, new Date(now.getTime() + RESERVATION_MS)],
    );
    await client.query("COMMIT");
    return { ok: true, id: rows[0].id };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/** A failed grading gives its reservation back: only successful gradings count. */
export async function releaseGrading(reservationId: string): Promise<void> {
  await pool.query("DELETE FROM grading_usage WHERE id = $1 AND reserved_until IS NOT NULL", [reservationId]);
}

/** Counts the reserved grading as used. Call inside the transaction that saves the Grade. */
export async function recordGrading(client: PoolClient, reservationId: string, gradedAt: Date): Promise<void> {
  await client.query("UPDATE grading_usage SET graded_at = $2, reserved_until = NULL WHERE id = $1", [
    reservationId,
    gradedAt,
  ]);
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
