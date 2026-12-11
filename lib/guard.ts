import type { Db } from "@/lib/db";

/** Total AI calls the live site allows per day (UTC), across all visitors. */
export const DAILY_CAP = 300;
/** Runs per visitor session in a rolling 10-minute window. */
export const SESSION_LIMIT = 10;

export type GuardResult = { ok: true } | { ok: false; reason: "rate" | "daily_cap" };

export async function guard(db: Pick<Db, "rateCheck" | "bumpUsage">, sessionId: string): Promise<GuardResult> {
  if (!(await db.rateCheck(sessionId, SESSION_LIMIT, 10))) return { ok: false, reason: "rate" };
  if ((await db.bumpUsage()) > DAILY_CAP) return { ok: false, reason: "daily_cap" };
  return { ok: true };
}
