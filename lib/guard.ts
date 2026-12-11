import { createHash } from "node:crypto";
import type { Db } from "@/lib/db";

/** Total AI requests the live site allows per day (UTC), across all visitors. */
export const DAILY_CAP = 100;
/** Runs per visitor session in a rolling 10-minute window. */
export const SESSION_LIMIT = 10;
/** Runs per IP address in a rolling 10-minute window; catches scripts that drop the cookie. */
export const IP_LIMIT = 20;

export type GuardResult = { ok: true } | { ok: false; reason: "rate" | "daily_cap" };

/** A stable id for an IP address. Only this hash is stored, never the address. */
export function ipKey(ip: string): string {
  const h = createHash("sha256").update(`demo-ip:${ip}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** The caller's IP as Vercel reports it, or null when there is none (local runs, tests). */
export function callerIp(req: Request): string | null {
  const raw = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0];
  return raw?.trim() || null;
}

export async function guard(db: Pick<Db, "rateCheck" | "bumpUsage">, sessionId: string, ipId?: string | null): Promise<GuardResult> {
  if (!(await db.rateCheck(sessionId, SESSION_LIMIT, 10))) return { ok: false, reason: "rate" };
  if (ipId && !(await db.rateCheck(ipId, IP_LIMIT, 10))) return { ok: false, reason: "rate" };
  if ((await db.bumpUsage()) > DAILY_CAP) return { ok: false, reason: "daily_cap" };
  return { ok: true };
}
