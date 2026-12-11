import { describe, expect, it } from "vitest";
import { guard, DAILY_CAP } from "@/lib/guard";
import { makeLeadHandler } from "@/lib/handlers/lead";
import type { LeadRun } from "@/lib/pipelines/lead";

function fakeDb(over: Partial<Record<string, unknown>> = {}) {
  const calls: Record<string, unknown[][]> = {};
  const rec = (name: string, ret: unknown) => async (...args: unknown[]) => ((calls[name] ??= []).push(args), typeof ret === "function" ? (ret as (...a: unknown[]) => unknown)(...args) : ret);
  const db = {
    rateCheck: rec("rateCheck", over.rateOk ?? true),
    bumpUsage: rec("bumpUsage", over.usage ?? 1),
    saveLead: rec("saveLead", over.saved ?? { id: 7, duplicate: false }),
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

describe("POST /api/lead", () => {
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
