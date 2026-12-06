"use server";

import { refresh } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { now } from "@/lib/clock";
import { setDailyGradingLimit } from "@/lib/daily-limit";
import { markReportReviewed } from "@/lib/reports";

export async function markReportReviewedAction(reportId: unknown): Promise<void> {
  await requireAdmin();
  if (typeof reportId === "string") await markReportReviewed(reportId, await now());
  refresh();
}

export type LimitFormState = { status: "idle" } | { status: "saved"; limit: number } | { status: "error"; message: string };

export async function saveDailyLimitAction(_prev: LimitFormState, form: FormData): Promise<LimitFormState> {
  await requireAdmin();
  const raw = String(form.get("limit") ?? "").trim();
  const limit = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(limit)) {
    return { status: "error", message: "The daily grading limit must be a whole number of 0 or more." };
  }
  await setDailyGradingLimit(limit);
  return { status: "saved", limit };
}
