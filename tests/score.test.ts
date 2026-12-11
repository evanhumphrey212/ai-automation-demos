import { describe, expect, it } from "vitest";
import { scoreLead, scoreTriage, sameValue } from "@/evals/score";
import type { LeadItem, TriageItem } from "@/evals/validate-data";
import type { LeadRun } from "@/lib/pipelines/lead";
import type { TriageRun } from "@/lib/pipelines/triage";

const meta = { ms: 100, inputTokens: 1000, outputTokens: 200, costUsd: 0.0002, attempts: 1, model: "m" };

const leadItem = (id: string, label: LeadItem["expected"]["label"], band: LeadItem["expected"]["scoreBand"], shouldReview = false): LeadItem => ({
  id,
  tags: [],
  input: { name: "A", email: `${id}@x.example`, message: "m" },
  expected: { label, scoreBand: band, fields: { email: `${id}@x.example`, company: "Acme (fictional)", budgetUsd: 5000 }, shouldReview },
});

const leadRun = (id: string, label: string, score: number, route: "crm" | "review", company: string | null = "acme", budget: number | null = 5000): LeadRun => ({
  status: "ok",
  route,
  reviewReasons: [],
  meta,
  result: {
    fields: { name: "A", email: `${id}@X.example `, company, need: "n", budgetUsd: budget, timeline: null },
    score,
    scoreReasons: ["r"],
    label: label as never,
    confidence: 0.9,
    followUpDraft: { subject: "s", body: "b" },
  },
});

describe("scoreLead", () => {
  const items = [leadItem("a", "hot", "high", true), leadItem("b", "warm", "mid"), leadItem("c", "cold", "low", true)];
  const outputs: LeadRun[] = [
    leadRun("a", "hot", 90, "review"),
    leadRun("b", "hot", 39, "crm", null, 4000), // wrong label, wrong band (39 = low), company and budget wrong
    { status: "failed", route: "review", reviewReasons: [], meta: { ...meta, costUsd: 0 }, error: "x" },
  ];
  const s = scoreLead(items, outputs);

  it("counts a failed run as wrong", () => {
    expect(s.n).toBe(3);
    expect(s.failures).toBe(1);
    expect(s.labelAcc).toBeCloseTo(1 / 3);
    expect(s.bandAcc).toBeCloseTo(1 / 3);
  });
  it("scores field matches across email, company and budget", () => {
    // a: 3/3, b: 1/3 (email only), c: 0/3 → 4/9
    expect(s.fieldExact).toBeCloseTo(4 / 9);
  });
  it("measures review recall over items that should be reviewed", () => {
    // a → review, c (failed) → review: 2/2
    expect(s.reviewRecall).toBe(1);
  });
  it("reports the share of all items sent to review", () => {
    expect(s.reviewRate).toBeCloseTo(2 / 3);
  });
  it("builds a confusion table", () => {
    expect(s.confusion.warm.hot).toBe(1);
    expect(s.confusion.cold.failed).toBe(1);
  });
  it("averages time and cost", () => {
    expect(s.avgMs).toBe(100);
    expect(s.avgCostUsd).toBeCloseTo((0.0002 * 2) / 3);
  });
});

describe("sameValue", () => {
  it("ignores case, spaces and the (fictional) marker in text", () => {
    expect(sameValue("Peak Supply Co (fictional)", " peak supply co ")).toBe(true);
  });
  it("treats numbers within a cent as equal", () => {
    expect(sameValue(325.08, 325.085)).toBe(true);
    expect(sameValue(325.08, 325.1)).toBe(false);
  });
  it("treats null and null as equal, null and a value as different", () => {
    expect(sameValue(null, null)).toBe(true);
    expect(sameValue(null, "x")).toBe(false);
  });
});

describe("scoreTriage", () => {
  const tItem = (id: string, type: TriageItem["expected"]["type"], mathError: boolean, shouldReview: boolean): TriageItem => ({
    id,
    tags: [],
    input: { from: "f", subject: "s", body: "b" },
    expected: { type, fields: { amount: 100, invoiceNumber: "N1" }, mathError, shouldReview },
  });
  const tRun = (type: string, amount: number | null, mathOk: boolean | null, route: "filed" | "review"): TriageRun => ({
    status: "ok",
    route,
    reviewReasons: [],
    meta,
    mathCheck: mathOk === null ? null : { ok: mathOk, detail: "" },
    result: {
      type: type as never,
      confidence: 0.9,
      summary: "s",
      replyDraft: null,
      fields: { vendor: null, amount, currency: null, dueDate: null, invoiceNumber: "n1", subtotal: null, tax: null, lineItemsTotal: null },
    },
  });
  const s = scoreTriage(
    [tItem("1", "invoice", true, true), tItem("2", "invoice", false, false)],
    [tRun("invoice", 100, false, "review"), tRun("receipt", 90, true, "filed")],
  );
  it("scores type accuracy, field matches and math catches", () => {
    expect(s.typeAcc).toBe(0.5);
    expect(s.fieldExact).toBeCloseTo(3 / 4);
    expect(s.mathCatch).toBe(1);
    expect(s.reviewRecall).toBe(1);
    expect(s.reviewRate).toBe(0.5);
    expect(s.confusion.invoice.receipt).toBe(1);
  });
});
