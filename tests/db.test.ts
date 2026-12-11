import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { startDb } from "./helpers/pg";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
let db: Awaited<ReturnType<typeof startDb>>;
const q = async (sql: string, params: unknown[] = []) => (await db.client.query(sql, params)).rows;

beforeAll(async () => {
  db = await startDb();
}, 120_000);
afterAll(async () => {
  await db?.stop();
});

describe("save_lead", () => {
  it("returns duplicate on the second save in the same session and keeps one row", async () => {
    const first = await q("select * from save_lead($1,'a@b.com','{}'::jsonb,'{}'::jsonb,'crm')", [A]);
    const second = await q("select * from save_lead($1,'a@b.com','{}'::jsonb,'{}'::jsonb,'crm')", [A]);
    expect(first[0].duplicate).toBe(false);
    expect(second[0].duplicate).toBe(true);
    expect(second[0].id).toBe(first[0].id);
    expect((await q("select count(*)::int n from leads where session_id=$1", [A]))[0].n).toBe(1);
  });
  it("treats the same email in another session as new", async () => {
    const other = await q("select * from save_lead($1,'a@b.com','{}'::jsonb,'{}'::jsonb,'crm')", [B]);
    expect(other[0].duplicate).toBe(false);
  });
});

describe("save_document", () => {
  it("dedupes by key within a session", async () => {
    await q("select * from save_document($1,'h1','{}'::jsonb,'{}'::jsonb,true,'filed',null)", [A]);
    const again = await q("select * from save_document($1,'h1','{}'::jsonb,'{}'::jsonb,true,'filed',null)", [A]);
    expect(again[0].duplicate).toBe(true);
  });
});

describe("review items", () => {
  it("lists seed items plus only your own", async () => {
    const seedLead = (await q("select * from save_lead(null,'seed@x.com','{\"name\":\"Seed\"}'::jsonb,'{}'::jsonb,'review')"))[0].id;
    await q("select add_review(null,'lead',$1,array['seed reason'])", [seedLead]);
    const mine = (await q("select * from save_lead($1,'mine@x.com','{\"name\":\"Mine\"}'::jsonb,'{}'::jsonb,'review')", [A]))[0].id;
    await q("select add_review($1,'lead',$2,array['low confidence'])", [A, mine]);
    const theirs = (await q("select * from save_lead($1,'theirs@x.com','{}'::jsonb,'{}'::jsonb,'review')", [B]))[0].id;
    await q("select add_review($1,'lead',$2,array['x'])", [B, theirs]);

    const list = await q("select * from list_review($1)", [A]);
    expect(list.map((r) => r.input.name ?? null).sort()).toEqual(["Mine", "Seed"]);
    expect(list.find((r) => r.input.name === "Seed").seed).toBe(true);
  });
  it("refuses to resolve another session's item or a seed item", async () => {
    const theirs = (await q("select id from review_items where session_id=$1", [B]))[0].id;
    await expect(q("select resolve_review($1,$2,'approved',null)", [A, theirs])).rejects.toThrow(/not your review item/);
    const seed = (await q("select id from review_items where session_id is null"))[0].id;
    await expect(q("select resolve_review($1,$2,'approved',null)", [A, seed])).rejects.toThrow(/not your review item/);
  });
  it("resolves your own item", async () => {
    const mine = (await q("select id from review_items where session_id=$1", [A]))[0].id;
    await q("select resolve_review($1,$2,'corrected','{\"label\":\"warm\"}'::jsonb)", [A, mine]);
    const row = (await q("select status, correction from review_items where id=$1", [mine]))[0];
    expect(row.status).toBe("corrected");
    expect(row.correction.label).toBe("warm");
  });
});

describe("usage and rate limits", () => {
  it("bump_usage counts up for the day", async () => {
    const a = (await q("select bump_usage() n"))[0].n;
    const b = (await q("select bump_usage() n"))[0].n;
    expect(b).toBe(a + 1);
  });
  it("rate_check allows up to the limit, then refuses", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await q("select rate_check($1,3,10) ok", [B]))[0].ok);
    expect(results).toEqual([true, true, true, false]);
  });
  it("rate_check holds the limit when many requests arrive at once", async () => {
    const C = "33333333-3333-3333-3333-333333333333";
    const clients = await Promise.all(
      Array.from({ length: 20 }, async () => {
        const c = new pg.Client({ host: "localhost", port: 54329, user: "postgres", password: "postgres", database: "postgres" });
        await c.connect();
        return c;
      }),
    );
    try {
      const oks = await Promise.all(
        clients.map(async (c) => (await c.query("select rate_check($1,10,10) ok", [C])).rows[0].ok as boolean),
      );
      expect(oks.filter(Boolean).length).toBe(10);
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
  });
});

describe("find_lead and find_document", () => {
  const D = "44444444-4444-4444-4444-444444444444";
  it("find_lead returns a stored lead with its result and route", async () => {
    await q(`select * from save_lead($1,'f@b.com','{}'::jsonb,'{"label":"warm"}'::jsonb,'review')`, [D]);
    const rows = await q("select * from find_lead($1,'f@b.com')", [D]);
    expect(rows).toHaveLength(1);
    expect(rows[0].result).toEqual({ label: "warm" });
    expect(rows[0].route).toBe("review");
  });
  it("find_lead ignores a lead whose AI step failed, so it can be tried again", async () => {
    await q("select * from save_lead($1,'g@b.com','{}'::jsonb,null,'review')", [D]);
    expect(await q("select * from find_lead($1,'g@b.com')", [D])).toHaveLength(0);
  });
  it("find_lead only sees this session's leads", async () => {
    expect(await q("select * from find_lead($1,'f@b.com')", [A])).toHaveLength(0);
  });
  it("find_document returns a stored document with its math check", async () => {
    await q(`select * from save_document($1,'k1','{}'::jsonb,'{"type":"invoice"}'::jsonb,false,'review',null)`, [D]);
    const rows = await q("select * from find_document($1,'k1')", [D]);
    expect(rows[0].math_ok).toBe(false);
    expect(rows[0].route).toBe("review");
  });
  it("a successful retry fills in a lead whose first try failed", async () => {
    const first = await q("select * from save_lead($1,'h@b.com','{}'::jsonb,null,'review')", [D]);
    const retry = await q(`select * from save_lead($1,'h@b.com','{}'::jsonb,'{"label":"hot"}'::jsonb,'crm')`, [D]);
    expect(retry[0].id).toBe(first[0].id);
    expect(retry[0].duplicate).toBe(false);
    expect((await q("select * from find_lead($1,'h@b.com')", [D]))[0].route).toBe("crm");
  });
});

describe("runs and purge", () => {
  it("lists seed runs plus your own", async () => {
    await q("select log_run(null,'lead','ok','crm',900,0.0003,null)");
    await q("select log_run($1,'lead','failed','review',1200,0,'timeout')", [A]);
    await q("select log_run($1,'lead','ok','crm',800,0.0002,null)", [B]);
    const rows = await q("select * from list_recent_runs($1,10)", [A]);
    expect(rows).toHaveLength(2);
    expect(rows.some((r) => r.error === "timeout")).toBe(true);
  });
  it("purge removes visitor rows and keeps seed rows", async () => {
    const removed = (await q("select purge_visitor_data() n"))[0].n;
    expect(removed).toBeGreaterThan(0);
    expect((await q("select count(*)::int n from leads where session_id is not null"))[0].n).toBe(0);
    expect((await q("select count(*)::int n from leads where session_id is null"))[0].n).toBe(1);
    expect((await q("select count(*)::int n from review_items where session_id is null"))[0].n).toBe(1);
    expect((await q("select count(*)::int n from runs where session_id is null"))[0].n).toBe(1);
  });
});

describe("lockdown", () => {
  it("has row-level security on every table", async () => {
    const rows = await q("select relname, relrowsecurity from pg_class where relnamespace='public'::regnamespace and relkind='r'");
    expect(rows.length).toBe(6);
    for (const r of rows) expect(r.relrowsecurity, r.relname).toBe(true);
  });
});
