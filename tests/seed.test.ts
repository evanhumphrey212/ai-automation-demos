import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startDb } from "./helpers/pg";

let db: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { db = await startDb(54330); }, 120_000);
afterAll(async () => { await db?.stop(); });

describe("supabase/seed.sql", () => {
  it("adds 4 shared review items and 6 example runs, and running it twice adds nothing", async () => {
    const seed = readFileSync("supabase/seed.sql", "utf8");
    await db.client.query(seed);
    await db.client.query(seed);
    const n = async (sql: string) => (await db.client.query(sql)).rows[0].n;
    expect(await n("select count(*)::int n from review_items where session_id is null")).toBe(4);
    expect(await n("select count(*)::int n from runs where session_id is null")).toBe(6);
    const list = (await db.client.query("select * from list_review('11111111-1111-4111-8111-111111111111')")).rows;
    expect(list.every((r) => r.seed && r.input && r.result)).toBe(true);
  });
});
