import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeTriageHandler } from "@/lib/handlers/triage";
import type { TriageRun } from "@/lib/pipelines/triage";

const meta = { ms: 500, inputTokens: 900, outputTokens: 150, costUsd: 0.0002, attempts: 1, model: "m" };
const okRun: TriageRun = {
  status: "ok", route: "review", reviewReasons: ["Numbers don't add up"], mathCheck: { ok: false, detail: "x" }, meta,
  result: { type: "invoice", confidence: 0.95, summary: "s", replyDraft: null, fields: { vendor: "V", amount: 575.7, currency: "USD", dueDate: "2026-12-18", invoiceNumber: "RC-3302", subtotal: 540, tax: 35.7, lineItemsTotal: 510 } },
};
function deps(over: { run?: (i: unknown) => Promise<TriageRun>; rate?: boolean; found?: unknown } = {}) {
  const calls: Record<string, unknown[][]> = {};
  const rec = (n: string, r: unknown) => async (...a: unknown[]) => ((calls[n] ??= []).push(a), r);
  const db = { rateCheck: rec("rateCheck", over.rate ?? true), bumpUsage: rec("bumpUsage", 1), saveDocument: rec("saveDocument", { id: 3, duplicate: false }), findDocument: rec("findDocument", over.found ?? null), addReview: rec("addReview", 1), logRun: rec("logRun", undefined) };
  const seen: unknown[] = [];
  return { calls, seen, d: { db: () => db as never, session: async () => "s", run: over.run ?? (async (i: unknown) => (seen.push(i), okRun)) } };
}
function form(fields: Record<string, string>, file?: { bytes: Uint8Array; name: string; type?: string }) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  if (file) fd.set("file", new File([file.bytes as BlobPart], file.name, { type: file.type ?? "application/pdf" }));
  return new Request("http://x/api/triage", { method: "POST", body: fd });
}
const email = { from: "billing@riverside.example", subject: "Invoice RC-3302", body: "Attached." };
const pdf = new Uint8Array(readFileSync(path.join(process.cwd(), "evals/data/pdfs/inv-07.pdf")));

describe("POST /api/triage", () => {
  it("rejects a file that isn't a PDF", async () => {
    const { d } = deps();
    const res = await makeTriageHandler(d)(form(email, { bytes: new TextEncoder().encode("hello"), name: "a.pdf" }));
    expect(res.status).toBe(400);
    expect((await res.json()).errors.join(" ")).toMatch(/PDF/);
  });
  it("rejects a file over 2 MB", async () => {
    const { d } = deps();
    const big = new Uint8Array(3 * 1024 * 1024);
    big.set(new TextEncoder().encode("%PDF-1.4"));
    const res = await makeTriageHandler(d)(form(email, { bytes: big, name: "big.pdf" }));
    expect(res.status).toBe(400);
    expect((await res.json()).errors.join(" ")).toMatch(/2 MB/);
  });
  it("explains scanned PDFs that have no text", async () => {
    const { d } = deps();
    const blank = new Uint8Array(readFileSync(path.join(process.cwd(), "tests/fixtures/blank.pdf")));
    const res = await makeTriageHandler(d)(form(email, { bytes: blank, name: "scan.pdf" }));
    expect(res.status).toBe(400);
    expect((await res.json()).errors.join(" ")).toMatch(/scanned PDF/);
  });
  it("reads a real invoice PDF, runs triage and returns the math check", async () => {
    const { d, seen, calls } = deps();
    const res = await makeTriageHandler(d)(form(email, { bytes: pdf, name: "inv-07.pdf" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mathCheck.ok).toBe(false);
    expect((seen[0] as { attachmentText: string }).attachmentText).toContain("RC-3302");
    expect(calls.addReview[0][1]).toBe("triage");
  });
  it("checks the visitor's limits before opening a PDF", async () => {
    const { d } = deps({ rate: false });
    const junk = new TextEncoder().encode("%PDF-1.4 not really a pdf");
    const res = await makeTriageHandler(d)(form(email, { bytes: junk, name: "junk.pdf" }));
    expect(res.status).toBe(429);
  });
  it("rejects a PDF over the page limit", async () => {
    const { d } = deps();
    const six = new Uint8Array(readFileSync(path.join(process.cwd(), "tests/fixtures/six-pages.pdf")));
    const res = await makeTriageHandler(d)(form(email, { bytes: six, name: "six.pdf" }));
    expect(res.status).toBe(400);
    expect((await res.json()).errors.join(" ")).toMatch(/at most 5 pages/);
  });
  it("returns the stored record for an email already in this session, without calling the AI", async () => {
    const stored = { id: 3, result: okRun.result, route: "review", mathOk: false };
    const { d, seen, calls } = deps({ found: stored });
    const res = await makeTriageHandler(d)(form(email));
    const body = await res.json();
    expect(seen).toHaveLength(0);
    expect(body.duplicate).toBe(true);
    expect(body.route).toBe("review");
    expect(body.result).toEqual(okRun.result);
    expect(body.meta.costUsd).toBe(0);
    expect(calls.rateCheck).toBeUndefined();
  });
  it("saves a failed run and puts it in the review queue", async () => {
    const failed: TriageRun = { status: "failed", route: "review", reviewReasons: ["The AI step failed; a person should handle this email"], mathCheck: null, meta, error: "timeout", errorKind: "other" };
    const { d, calls } = deps({ run: async () => failed });
    await makeTriageHandler(d)(form(email));
    expect(calls.saveDocument[0][3]).toBeNull();
    expect(calls.saveDocument[0][5]).toBe("review");
    expect(calls.addReview[0]).toEqual(["s", "triage", 3, failed.reviewReasons]);
  });
  it("requires a sender", async () => {
    const { d } = deps();
    const res = await makeTriageHandler(d)(form({ subject: "x", body: "y" }));
    expect(res.status).toBe(400);
  });
});
