import { describe, expect, it } from "vitest";
import { makeReviewHandler, makeCronHandler } from "@/lib/handlers/review";

const req = (body: unknown) => new Request("http://x/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("POST /api/review", () => {
  it("approves your own item", async () => {
    const calls: unknown[][] = [];
    const db = { resolveReview: async (...a: unknown[]) => void calls.push(a) };
    const res = await makeReviewHandler({ db: () => db as never, session: async () => "s" })(req({ id: 5, action: "approved" }));
    expect(res.status).toBe(200);
    expect(calls[0]).toEqual(["s", 5, "approved", undefined]);
  });
  it("refuses a seed or someone else's item with 403", async () => {
    const db = { resolveReview: async () => { throw new Error("not your review item"); } };
    const res = await makeReviewHandler({ db: () => db as never, session: async () => "s" })(req({ id: 1, action: "approved" }));
    expect(res.status).toBe(403);
  });
  it("rejects an unknown action with 400", async () => {
    const db = { resolveReview: async () => undefined };
    const res = await makeReviewHandler({ db: () => db as never, session: async () => "s" })(req({ id: 1, action: "delete" }));
    expect(res.status).toBe(400);
  });
  it("passes a corrected label through", async () => {
    const calls: unknown[][] = [];
    const db = { resolveReview: async (...a: unknown[]) => void calls.push(a) };
    await makeReviewHandler({ db: () => db as never, session: async () => "s" })(req({ id: 5, action: "corrected", correction: { label: "warm" } }));
    expect(calls[0][3]).toEqual({ label: "warm" });
  });
});

describe("GET /api/cron/purge", () => {
  const db = { purgeVisitorData: async () => 12 };
  it("returns 401 without the secret", async () => {
    const res = await makeCronHandler({ db: () => db as never, secret: "abc" })(new Request("http://x/api/cron/purge"));
    expect(res.status).toBe(401);
  });
  it("returns 401 when no secret is configured", async () => {
    const res = await makeCronHandler({ db: () => db as never, secret: undefined })(new Request("http://x/api/cron/purge", { headers: { authorization: "Bearer undefined" } }));
    expect(res.status).toBe(401);
  });
  it("purges with the right secret", async () => {
    const res = await makeCronHandler({ db: () => db as never, secret: "abc" })(new Request("http://x/api/cron/purge", { headers: { authorization: "Bearer abc" } }));
    expect(res.status).toBe(200);
    expect((await res.json()).removed).toBe(12);
  });
});
