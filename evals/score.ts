import { bandOf, type LeadItem, type TriageItem } from "@/evals/validate-data";
import type { LeadRun } from "@/lib/pipelines/lead";
import type { TriageRun } from "@/lib/pipelines/triage";

type Confusion = Record<string, Record<string, number>>;

export type LeadScores = {
  n: number;
  labelAcc: number;
  bandAcc: number;
  fieldExact: number;
  reviewRecall: number;
  /** Share of all items routed to review, so recall can't be bought by reviewing everything. */
  reviewRate: number;
  failures: number;
  avgMs: number;
  avgCostUsd: number;
  confusion: Confusion;
};

export type TriageScores = {
  n: number;
  typeAcc: number;
  fieldExact: number;
  mathCatch: number;
  reviewRecall: number;
  /** Share of all items routed to review, so recall can't be bought by reviewing everything. */
  reviewRate: number;
  failures: number;
  avgMs: number;
  avgCostUsd: number;
  confusion: Confusion;
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(fictional\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/[.,]+$/, "")
    .trim();

/** Field comparison: text trimmed and case-insensitive, numbers within a cent, dates as exact strings. */
export function sameValue(expected: unknown, actual: unknown): boolean {
  if (expected == null || actual == null) return expected == null && actual == null;
  if (typeof expected === "number" && typeof actual === "number") return Math.abs(expected - actual) <= 0.01 + 1e-9;
  return norm(String(expected)) === norm(String(actual));
}

const ratio = (num: number, den: number) => (den === 0 ? 1 : num / den);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function bump(c: Confusion, expected: string, got: string) {
  c[expected] ??= {};
  c[expected][got] = (c[expected][got] ?? 0) + 1;
}

export function scoreLead(items: LeadItem[], outputs: LeadRun[]): LeadScores {
  let label = 0,
    band = 0,
    fieldHits = 0,
    fieldTotal = 0,
    reviewHits = 0,
    reviewTotal = 0,
    failures = 0;
  const confusion: Confusion = {};
  items.forEach((item, i) => {
    const out = outputs[i];
    const r = out?.status === "ok" ? out.result : undefined;
    if (!r) failures++;
    bump(confusion, item.expected.label, r ? r.label : "failed");
    if (r && r.label === item.expected.label) label++;
    if (r && bandOf(r.score) === item.expected.scoreBand) band++;
    const exp = item.expected.fields;
    const got = r?.fields;
    for (const k of ["email", "company", "budgetUsd"] as const) {
      fieldTotal++;
      if (got && sameValue(exp[k], got[k])) fieldHits++;
    }
    if (item.expected.shouldReview) {
      reviewTotal++;
      if (out?.route === "review") reviewHits++;
    }
  });
  const n = items.length;
  return {
    n,
    labelAcc: ratio(label, n),
    bandAcc: ratio(band, n),
    fieldExact: ratio(fieldHits, fieldTotal),
    reviewRecall: ratio(reviewHits, reviewTotal),
    reviewRate: ratio(outputs.filter((o) => o?.route === "review").length, n),
    failures,
    avgMs: avg(outputs.map((o) => o.meta.ms)),
    avgCostUsd: avg(outputs.map((o) => o.meta.costUsd)),
    confusion,
  };
}

export function scoreTriage(items: TriageItem[], outputs: TriageRun[]): TriageScores {
  let type = 0,
    fieldHits = 0,
    fieldTotal = 0,
    mathHits = 0,
    mathTotal = 0,
    reviewHits = 0,
    reviewTotal = 0,
    failures = 0;
  const confusion: Confusion = {};
  items.forEach((item, i) => {
    const out = outputs[i];
    const r = out?.status === "ok" ? out.result : undefined;
    if (!r) failures++;
    bump(confusion, item.expected.type, r ? r.type : "failed");
    if (r && r.type === item.expected.type) type++;
    for (const [k, v] of Object.entries(item.expected.fields)) {
      fieldTotal++;
      if (r && sameValue(v, r.fields[k as keyof typeof r.fields])) fieldHits++;
    }
    if (item.expected.mathError) {
      mathTotal++;
      if (out?.mathCheck && !out.mathCheck.ok) mathHits++;
    }
    if (item.expected.shouldReview) {
      reviewTotal++;
      if (out?.route === "review") reviewHits++;
    }
  });
  const n = items.length;
  return {
    n,
    typeAcc: ratio(type, n),
    fieldExact: ratio(fieldHits, fieldTotal),
    mathCatch: ratio(mathHits, mathTotal),
    reviewRecall: ratio(reviewHits, reviewTotal),
    reviewRate: ratio(outputs.filter((o) => o?.route === "review").length, n),
    failures,
    avgMs: avg(outputs.map((o) => o.meta.ms)),
    avgCostUsd: avg(outputs.map((o) => o.meta.costUsd)),
    confusion,
  };
}
