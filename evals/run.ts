/**
 * Runs a labeled test set through the code pipeline or an n8n webhook and writes scored results.
 *
 *   npm run eval -- lead
 *   npm run eval -- triage --target n8n --webhook https://<instance>/webhook/doc-triage
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dataDir, loadLeadItems, loadTriageItems, type LeadItem, type TriageItem } from "@/evals/validate-data";
import { scoreLead, scoreTriage, type LeadScores, type TriageScores } from "@/evals/score";
import { runLead, type LeadRun } from "@/lib/pipelines/lead";
import { runTriage, type TriageRun } from "@/lib/pipelines/triage";
import { readPdf } from "@/lib/pdf";
import { DEFAULT_MODEL_ID } from "@/lib/ai";

type Target = "code" | "n8n";

function parseArgs(argv: string[]) {
  const demo = argv[0];
  if (demo !== "lead" && demo !== "triage") throw new Error("Usage: npm run eval -- lead|triage [--target code|n8n] [--webhook URL]");
  const get = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const target = (get("--target") ?? "code") as Target;
  const webhook = get("--webhook");
  if (target === "n8n" && !webhook) throw new Error("--target n8n needs --webhook URL");
  return { demo, target, webhook, only: get("--only") };
}

async function pool<T, R>(xs: T[], size: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(xs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, xs.length) }, async () => {
      while (next < xs.length) {
        const i = next++;
        out[i] = await fn(xs[i], i);
        process.stdout.write(".");
      }
    }),
  );
  process.stdout.write("\n");
  return out;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const started = Date.now();
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json()) as T & { meta?: { ms?: number } };
  if (json && typeof json === "object") {
    const m = (json as { meta?: Record<string, unknown> }).meta ?? {};
    (json as { meta: unknown }).meta = { ms: Date.now() - started, inputTokens: 0, outputTokens: 0, costUsd: 0, attempts: 1, model: DEFAULT_MODEL_ID, ...m };
  }
  return json;
}

async function triageInputFor(item: TriageItem) {
  const { attachmentFile, ...rest } = item.input;
  if (!attachmentFile) return { input: rest, pdf: undefined as Buffer | undefined };
  const pdf = readFileSync(path.join(dataDir, "pdfs", attachmentFile));
  const { text } = await readPdf(pdf, { maxPages: 5 });
  return { input: { ...rest, attachmentText: text }, pdf };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function leadTable(s: LeadScores): string {
  return [
    "| Metric | Result |",
    "| --- | --- |",
    `| Label accuracy (hot / warm / cold / spam) | ${pct(s.labelAcc)} |`,
    `| Score band accuracy | ${pct(s.bandAcc)} |`,
    `| Field match (email, company, budget) | ${pct(s.fieldExact)} |`,
    `| Items that should be reviewed and were | ${pct(s.reviewRecall)} |`,
    `| Share of all leads sent to review | ${pct(s.reviewRate)} |`,
    `| Failed runs | ${s.failures} of ${s.n} |`,
    `| Average time per lead | ${(s.avgMs / 1000).toFixed(1)} s |`,
    `| Average AI cost per lead | $${s.avgCostUsd.toFixed(5)} |`,
  ].join("\n");
}

function triageTable(s: TriageScores): string {
  return [
    "| Metric | Result |",
    "| --- | --- |",
    `| Type accuracy (6 types) | ${pct(s.typeAcc)} |`,
    `| Field match (vendor, amount, currency, due date, invoice #) | ${pct(s.fieldExact)} |`,
    `| Bad-math documents caught | ${pct(s.mathCatch)} |`,
    `| Items that should be reviewed and were | ${pct(s.reviewRecall)} |`,
    `| Share of all emails sent to review | ${pct(s.reviewRate)} |`,
    `| Failed runs | ${s.failures} of ${s.n} |`,
    `| Average time per email | ${(s.avgMs / 1000).toFixed(1)} s |`,
    `| Average AI cost per email | $${s.avgCostUsd.toFixed(5)} |`,
  ].join("\n");
}

function misses(items: { id: string }[], expected: string[], got: (string | undefined)[]): string {
  const rows = items
    .map((it, i) => ({ id: it.id, e: expected[i], g: got[i] ?? "failed" }))
    .filter((r) => r.e !== r.g);
  if (!rows.length) return "No misclassified items.";
  return ["| Item | Expected | Got |", "| --- | --- | --- |", ...rows.map((r) => `| ${r.id} | ${r.e} | ${r.g} |`)].join("\n");
}

async function main() {
  const { demo, target, webhook, only } = parseArgs(process.argv.slice(2));
  const outDir = path.join(process.cwd(), "evals", "results");
  mkdirSync(outDir, { recursive: true });
  const ranAt = new Date().toISOString();
  const model = process.env.AI_MODEL_ID || DEFAULT_MODEL_ID;
  // n8n dedupes by email within a run tag, so each eval run starts with an empty CRM.
  const runTag = `eval-${ranAt}`;

  if (demo === "lead") {
    let items: LeadItem[] = loadLeadItems();
    if (only) items = items.filter((i) => only.split(",").includes(i.id));
    const outputs = await pool(items, 4, (item) =>
      target === "code" ? runLead(item.input) : postJson<LeadRun>(webhook!, { ...item.input, runTag }),
    );
    const scores = scoreLead(items, outputs);
    const base = `lead-${target}`;
    writeFileSync(path.join(outDir, `${base}.json`), JSON.stringify({ demo, target, model, ranAt, scores, outputs: outputs.map((o, i) => ({ id: items[i].id, ...o })) }, null, 2));
    const md = `### Lead intake (${target === "code" ? "coded version" : "n8n version"})\n\n${leadTable(scores)}\n\nModel: \`${model}\`. ${scores.n} labeled leads. Run ${ranAt.slice(0, 10)}.\n\n#### Misclassified\n\n${misses(items, items.map((i) => i.expected.label), outputs.map((o) => o.result?.label))}\n`;
    writeFileSync(path.join(outDir, `${base}.md`), md);
    console.log(md);
  } else {
    let items: TriageItem[] = loadTriageItems();
    if (only) items = items.filter((i) => only.split(",").includes(i.id));
    const outputs = await pool(items, 4, async (item) => {
      const { input, pdf } = await triageInputFor(item);
      if (target === "code") return runTriage(input);
      const { attachmentText: _t, ...noText } = input;
      return postJson<TriageRun>(webhook!, { ...noText, runTag, attachmentBase64: pdf?.toString("base64") });
    });
    const scores = scoreTriage(items, outputs);
    const base = `triage-${target}`;
    writeFileSync(path.join(outDir, `${base}.json`), JSON.stringify({ demo, target, model, ranAt, scores, outputs: outputs.map((o, i) => ({ id: items[i].id, ...o })) }, null, 2));
    const md = `### Inbox and document triage (${target === "code" ? "coded version" : "n8n version"})\n\n${triageTable(scores)}\n\nModel: \`${model}\`. ${scores.n} labeled emails, 15 with PDF attachments. Run ${ranAt.slice(0, 10)}.\n\n#### Misclassified\n\n${misses(items, items.map((i) => i.expected.type), outputs.map((o) => o.result?.type))}\n`;
    writeFileSync(path.join(outDir, `${base}.md`), md);
    console.log(md);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
