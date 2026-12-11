/**
 * Writes the scores table into README.md from evals/results/*.json, so no number is typed by hand.
 *   npx tsx scripts/readme-scores.ts          update README.md
 *   npx tsx scripts/readme-scores.ts --check  exit 1 if README.md is out of date
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { LeadScores, TriageScores } from "@/evals/score";

const pct = (x: number | undefined) => (x == null ? "not run" : `${Number((x * 100).toFixed(1))}%`);
const usd = (x: number | undefined) => (x == null ? "not run" : `$${x.toFixed(4)}`);
const sec = (x: number | undefined) => (x == null ? "not run" : `${(x / 1000).toFixed(1)} s`);
const fails = (s: { failures: number; n: number } | null) => (s ? `${s.failures} of ${s.n}` : "not run");

export function renderScores(r: { leadCode: LeadScores | null; leadN8n: LeadScores | null; triCode: TriageScores | null; triN8n: TriageScores | null; ranAt: string }): string {
  const row = (label: string, a: string, b: string) => `| ${label} | ${a} | ${b} |`;
  const { leadCode: lc, leadN8n: ln, triCode: tc, triN8n: tn } = r;
  return [
    "| Measure (40 labeled examples per demo) | Coded version | n8n version |",
    "| --- | --- | --- |",
    row("Lead labels correct (hot, warm, cold, spam)", pct(lc?.labelAcc), pct(ln?.labelAcc)),
    row("Lead score in the right band", pct(lc?.bandAcc), pct(ln?.bandAcc)),
    row("Lead email, company and budget correct", pct(lc?.fieldExact), pct(ln?.fieldExact)),
    row("Leads that needed a person and got one", pct(lc?.reviewRecall), pct(ln?.reviewRecall)),
    row("Leads sent to a person", pct(lc?.reviewRate), pct(ln?.reviewRate)),
    row("Emails sorted into the right type (6 types)", pct(tc?.typeAcc), pct(tn?.typeAcc)),
    row("Invoice vendor, amount, currency, due date, number correct", pct(tc?.fieldExact), pct(tn?.fieldExact)),
    row("Invoices with bad math caught", pct(tc?.mathCatch), pct(tn?.mathCatch)),
    row("Emails that needed a person and got one", pct(tc?.reviewRecall), pct(tn?.reviewRecall)),
    row("Failed runs (leads / emails)", `${fails(lc)} / ${fails(tc)}`, `${fails(ln)} / ${fails(tn)}`),
    row("AI cost per lead / per email", `${usd(lc?.avgCostUsd)} / ${usd(tc?.avgCostUsd)}`, `${usd(ln?.avgCostUsd)} / ${usd(tn?.avgCostUsd)}`),
    row("Time per lead / per email", `${sec(lc?.avgMs)} / ${sec(tc?.avgMs)}`, `${sec(ln?.avgMs)} / ${sec(tn?.avgMs)}`),
    "",
    `Model: Claude Haiku 5.5 through Vercel AI Gateway. Last scored ${r.ranAt.slice(0, 10)}. Full results: [evals/results](evals/results), changes: [evals/CHANGELOG.md](evals/CHANGELOG.md).`,
  ].join("\n");
}

export function replaceBetweenMarkers(text: string, inner: string): string {
  const start = "<!-- scores:start -->";
  const end = "<!-- scores:end -->";
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  if (a < 0 || b < a) throw new Error("README.md is missing the scores markers");
  return `${text.slice(0, a + start.length)}\n${inner}\n${text.slice(b)}`;
}

function load(file: string) {
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8")) as { scores: never; ranAt: string };
}

if (process.argv[1]?.endsWith("readme-scores.ts")) {
  const lc = load("evals/results/lead-code.json");
  const ln = load("evals/results/lead-n8n.json");
  const tc = load("evals/results/triage-code.json");
  const tn = load("evals/results/triage-n8n.json");
  const ranAt = [lc, ln, tc, tn].filter(Boolean).map((f) => f!.ranAt).sort().at(-1) ?? new Date().toISOString();
  const md = renderScores({ leadCode: lc?.scores ?? null, leadN8n: ln?.scores ?? null, triCode: tc?.scores ?? null, triN8n: tn?.scores ?? null, ranAt });
  const readme = readFileSync("README.md", "utf8");
  const next = replaceBetweenMarkers(readme, md);
  if (process.argv.includes("--check")) {
    if (next !== readme) {
      console.error("README.md scores are out of date. Run: npx tsx scripts/readme-scores.ts");
      process.exit(1);
    }
    console.log("README.md scores match evals/results.");
  } else {
    writeFileSync("README.md", next);
    console.log("README.md scores updated.");
  }
}
