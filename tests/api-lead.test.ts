import { describe, expect, it } from "vitest";
import { guard, ipKey, DAILY_CAP, IP_LIMIT } from "@/lib/guard";
import { makeLeadHandler } from "@/lib/handlers/lead";
import type { LeadRun } from "@/lib/pipelines/lead";

function fakeDb(over: Partial<Record<string, unknown>> = {}) {
  const calls: Record<string, unknown[][]> = {};
  const rec = (name: string, ret: unknown) => async (...args: unknown[]) => ((calls[name] ??= []).push(args), typeof ret === "function" ? (ret as (...a: unknown[]) => unknown)(...args) : ret);
  const db = {
    rateCheck: rec("rateCheck", over.rateOk ?? true),
    bumpUsage: rec("bumpUsage", over.usage ?? 1),
    saveLead: rec("saveLead", over.saved ?? { id: 7, duplicate: false }),
    findLead: rec("findLead", over.found ?? null),
    addReview: rec("addReview", 1),
    logRun: rec("logRun", undefined),
  };
  return { db, calls };
}

const okRun: LeadRun = {
  status: "ok", route: "crm", reviewReasons: [],
  meta: { ms: 900, inputTokens: 1000, outputTokens: 200, costUsd: 0.0002, attempts: 1, model: "m" },
  result: { fields: { name: "A", email: "a@b.example", company: null, need: "n", budgetUsd: null, timeline: null }, score: 60, scoreReasons: ["r"], label: "warm", confidence: 0.9, followUpDraft: { subject: "s", body: "b" } },
};
const lead = { name: "A", email: "a@b.example", message: "Need help with reminders" };
const req = (body: unknown) => new Request("http://x/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("guard", () => {
  it("refuses when the session is over its rate limit", async () => {
    const { db } = fakeDb({ rateOk: false });
    expect(await guard(db as never, "s")).toEqual({ ok: false, reason: "rate" });
  });
  it("refuses once the day's AI calls pass the cap", async () => {
    const { db } = fakeDb({ usage: DAILY_CAP + 1 });
    expect(await guard(db as never, "s")).toEqual({ ok: false, reason: "daily_cap" });
  });
  it("allows the call at exactly the cap", async () => {
    const { db } = fakeDb({ usage: DAILY_CAP });
    expect(await guard(db as never, "s")).toEqual({ ok: true });
  });
});

describe("cost limits", () => {
  it("allows 100 AI requests a day across the whole site", () => {
    expect(DAILY_CAP).toBe(100);
  });
  it("turns an IP address into a stable id without storing the address", () => {
    expect(ipKey("203.0.113.9")).toBe(ipKey("203.0.113.9"));
    expect(ipKey("203.0.113.9")).not.toBe(ipKey("203.0.113.10"));
    expect(ipKey("203.0.113.9")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(ipKey("203.0.113.9")).not.toContain("203");
  });
  it("refuses when the visitor's IP address is over its limit, even with a fresh session", async () => {
    const ip = ipKey("203.0.113.9");
    const { db, calls } = fakeDb({ rateOk: (id: string) => id !== ip });
    expect(await guard(db as never, "s", ip)).toEqual({ ok: false, reason: "rate" });
    expect(calls.rateCheck[1]).toEqual([ip, IP_LIMIT, 10]);
  });
  it("the lead API checks the caller's IP address", async () => {
    const { db, calls } = fakeDb();
    const r = new Request("http://x/api/lead", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9, 10.0.0.1" }, body: JSON.stringify(lead) });
    await makeLeadHandler({ db: () => db as never, run: async () => okRun, session: async () => "s" })(r);
    expect(calls.rateCheck.map((c) => c[0])).toEqual(["s", ipKey("203.0.113.9")]);
  });
});

describe("POST /api/lead", () => {
  it("returns the stored record for a lead already in this session, without calling the AI", async () => {
    const stored = { id: 7, result: okRun.result, route: "review" };
    const { db, calls } = fakeDb({ found: stored });
    let ran = false;
    const res = await makeLeadHandler({ db: () => db as never, run: async () => ((ran = true), okRun), session: async () => "s" })(req(lead));
    const body = await res.json();
    expect(ran).toBe(false);
    expect(body.duplicate).toBe(true);
    expect(body.route).toBe("review");
    expect(body.result).toEqual(okRun.result);
    expect(body.meta.costUsd).toBe(0);
    expect(calls.findLead[0]).toEqual(["s", "a@b.example"]);
    expect(calls.rateCheck).toBeUndefined();
    expect(calls.saveLead).toBeUndefined();
  });
  it("saves a failed run and puts it in the review queue", async () => {
    const { db, calls } = fakeDb();
    const failed: LeadRun = { ...okRun, status: "failed", result: undefined, route: "review", reviewReasons: ["The AI step failed; a person should handle this lead"], error: "timeout" };
    await makeLeadHandler({ db: () => db as never, run: async () => failed, session: async () => "s" })(req(lead));
    expect(calls.saveLead[0]).toEqual(["s", "a@b.example", lead, null, "review"]);
    expect(calls.addReview[0]).toEqual(["s", "lead", 7, failed.reviewReasons]);
  });
  it("runs, saves and logs a valid lead", async () => {
    const { db, calls } = fakeDb();
    const res = await makeLeadHandler({ db: () => db as never, run: async () => okRun, session: async () => "s" })(req(lead));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.result.label).toBe("warm");
    expect(body.duplicate).toBe(false);
    expect(calls.saveLead[0][0]).toBe("s");
    expect(calls.logRun).toHaveLength(1);
  });
  it("adds review items to the queue", async () => {
    const { db, calls } = fakeDb();
    await makeLeadHandler({ db: () => db as never, run: async () => ({ ...okRun, route: "review", reviewReasons: ["Low confidence (0.60)"] }), session: async () => "s" })(req(lead));
    expect(calls.addReview[0]).toEqual(["s", "lead", 7, ["Low confidence (0.60)"]]);
  });
  it("marks a duplicate and does not queue it again", async () => {
    const { db, calls } = fakeDb({ saved: { id: 7, duplicate: true } });
    const res = await makeLeadHandler({ db: () => db as never, run: async () => ({ ...okRun, route: "review", reviewReasons: ["x"] }), session: async () => "s" })(req(lead));
    expect((await res.json()).duplicate).toBe(true);
    expect(calls.addReview).toBeUndefined();
  });
  it("rejects a message over 3,000 characters with 400", async () => {
    const { db } = fakeDb();
    const res = await makeLeadHandler({ db: () => db as never, run: async () => okRun, session: async () => "s" })(req({ ...lead, message: "x".repeat(3001) }));
    expect(res.status).toBe(400);
  });
  it("rejects a missing email with 400 and never calls the AI", async () => {
    const { db } = fakeDb();
    let ran = false;
    const res = await makeLeadHandler({ db: () => db as never, run: async () => ((ran = true), okRun), session: async () => "s" })(req({ name: "A", message: "m" }));
    expect(res.status).toBe(400);
    expect(ran).toBe(false);
  });
  it("returns 429 daily_cap when the cap is reached, without calling the AI", async () => {
    const { db } = fakeDb({ usage: DAILY_CAP + 1 });
    let ran = false;
    const res = await makeLeadHandler({ db: () => db as never, run: async () => ((ran = true), okRun), session: async () => "s" })(req(lead));
    expect(res.status).toBe(429);
    expect((await res.json()).reason).toBe("daily_cap");
    expect(ran).toBe(false);
  });
  it("maps an out-of-credit AI failure to 429 credit", async () => {
    const { db } = fakeDb();
    const res = await makeLeadHandler({ db: () => db as never, run: async () => ({ ...okRun, status: "failed", result: undefined, route: "review", errorKind: "quota", error: "Insufficient funds" }), session: async () => "s" })(req(lead));
    expect(res.status).toBe(429);
    expect((await res.json()).reason).toBe("credit");
  });
  it("returns a failed run as 200 with status failed, and logs it", async () => {
    const { db, calls } = fakeDb();
    const res = await makeLeadHandler({ db: () => db as never, run: async () => ({ ...okRun, status: "failed", result: undefined, route: "review", error: "timeout" }), session: async () => "s" })(req(lead));
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("failed");
    expect(calls.logRun[0][2]).toBe("failed");
  });
});
