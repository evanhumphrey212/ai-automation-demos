import { describe, expect, it } from "vitest";
import { makeDb } from "@/lib/db";

function fakeClient(reply: { data: unknown; error: unknown }) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  return {
    calls,
    client: { rpc: async (fn: string, args: Record<string, unknown>) => (calls.push({ fn, args }), reply) },
  };
}

describe("db wrapper", () => {
  it("saveLead maps arguments and returns id and duplicate", async () => {
    const f = fakeClient({ data: [{ id: 7, duplicate: true }], error: null });
    const db = makeDb(f.client as never);
    const r = await db.saveLead("s1", "a@b.com", { name: "A" }, { label: "hot" }, "crm");
    expect(r).toEqual({ id: 7, duplicate: true });
    expect(f.calls[0]).toEqual({
      fn: "save_lead",
      args: { p_session: "s1", p_key: "a@b.com", p_input: { name: "A" }, p_result: { label: "hot" }, p_route: "crm" },
    });
  });
  it("throws when the database returns an error", async () => {
    const db = makeDb(fakeClient({ data: null, error: { message: "not your review item" } }).client as never);
    await expect(db.resolveReview("s1", 3, "approved")).rejects.toThrow(/not your review item/);
  });
  it("rateCheck returns the boolean", async () => {
    const db = makeDb(fakeClient({ data: false, error: null }).client as never);
    expect(await db.rateCheck("s1")).toBe(false);
  });
});
