import Link from "next/link";
import { loadScores, type ScoreFile } from "@/lib/results";
import type { LeadScores, TriageScores } from "@/evals/score";
import { REPO_URL } from "@/components/site-nav";

export const metadata = { title: "Test results · AI office automation demos" };

const pct = (x: number | undefined) => (x == null ? "not run" : `${(x * 100).toFixed(1)}%`);
const secs = (ms: number | undefined) => (ms == null ? "not run" : `${(ms / 1000).toFixed(1)} s`);
const cost = (c: number | undefined) => (c == null ? "not run" : `$${c.toFixed(5)}`);
const day = (f: ScoreFile<unknown> | null) => (f ? new Date(f.ranAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "not run");

function Row({ label, code, n8n }: { label: string; code: string; n8n: string }) {
  return (
    <tr className="border-b last:border-0">
      <th scope="row" className="py-2 pr-6 text-left font-normal">{label}</th>
      <td className="py-2 pr-6 text-right font-semibold">{code}</td>
      <td className="py-2 text-right font-semibold">{n8n}</td>
    </tr>
  );
}

function Confusion({ c, title }: { c: Record<string, Record<string, number>> | undefined; title: string }) {
  if (!c) return null;
  const rows = Object.keys(c).sort();
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(c[r])))).sort();
  return (
    <div className="overflow-x-auto">
      <table className="text-[13px]">
        <caption className="pb-2 text-left text-[15px] font-semibold">{title}</caption>
        <thead>
          <tr className="border-b text-muted-foreground">
            <th className="py-1 pr-4 text-left font-semibold">Correct answer</th>
            {cols.map((col) => (
              <th key={col} className="px-2 py-1 text-right font-semibold">{col.replace("_", " ")}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r} className="border-b last:border-0">
              <th scope="row" className="py-1 pr-4 text-left font-normal">{r.replace("_", " ")}</th>
              {cols.map((col) => (
                <td key={col} className={`px-2 py-1 text-right ${col === r ? "font-semibold text-stamp-filed" : c[r][col] ? "text-stamp-review" : "text-muted-foreground"}`}>
                  {c[r][col] ?? 0}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Results() {
  const lc = loadScores("lead", "code");
  const ln = loadScores("lead", "n8n");
  const tc = loadScores("triage", "code");
  const tn = loadScores("triage", "n8n");
  const L = (f: ScoreFile<LeadScores> | null) => f?.scores;
  const T = (f: ScoreFile<TriageScores> | null) => f?.scores;

  return (
    <div className="max-w-4xl space-y-12">
      <section className="space-y-3 pt-4">
        <h1 className="text-[30px] font-extrabold leading-tight tracking-tight">Test results</h1>
        <p className="text-[17px] leading-relaxed text-muted-foreground">
          Each demo was run against 40 labeled examples: realistic leads and emails written for Demo Co, including spam, duplicates, invoices with planted math errors, and messages that try to talk the AI into a different answer. The same prompts run in both versions. Every number here comes from the test runner in the <a href={`${REPO_URL}/tree/main/evals`} className="text-primary hover:underline">evals folder</a>, not typed by hand.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-[22px] font-extrabold tracking-tight">Lead intake</h2>
        <table className="w-full text-[15px]">
          <thead>
            <tr className="border-b text-[13px] text-muted-foreground">
              <th className="py-2 text-left font-semibold">Measure</th>
              <th className="py-2 pr-6 text-right font-semibold">Coded version</th>
              <th className="py-2 text-right font-semibold">n8n version</th>
            </tr>
          </thead>
          <tbody>
            <Row label="Labeled hot, warm, cold or spam correctly" code={pct(L(lc)?.labelAcc)} n8n={pct(L(ln)?.labelAcc)} />
            <Row label="Score in the right band (0–39, 40–69, 70–100)" code={pct(L(lc)?.bandAcc)} n8n={pct(L(ln)?.bandAcc)} />
            <Row label="Email, company and budget pulled out correctly" code={pct(L(lc)?.fieldExact)} n8n={pct(L(ln)?.fieldExact)} />
            <Row label="Leads that needed a person and were sent to review" code={pct(L(lc)?.reviewRecall)} n8n={pct(L(ln)?.reviewRecall)} />
            <Row label="Share of all leads sent to review" code={pct(L(lc)?.reviewRate)} n8n={pct(L(ln)?.reviewRate)} />
            <Row label="Failed runs" code={lc ? `${lc.scores.failures} of ${lc.scores.n}` : "not run"} n8n={ln ? `${ln.scores.failures} of ${ln.scores.n}` : "not run"} />
            <Row label="Average time per lead" code={secs(L(lc)?.avgMs)} n8n={secs(L(ln)?.avgMs)} />
            <Row label="Average AI cost per lead" code={cost(L(lc)?.avgCostUsd)} n8n={ln ? "same prompts and model" : "not run"} />
            <Row label="Last run" code={day(lc)} n8n={day(ln)} />
          </tbody>
        </table>
        <Confusion c={L(lc)?.confusion} title="Coded version: what each lead was labeled" />
      </section>

      <section className="space-y-4">
        <h2 className="text-[22px] font-extrabold tracking-tight">Inbox triage</h2>
        <table className="w-full text-[15px]">
          <thead>
            <tr className="border-b text-[13px] text-muted-foreground">
              <th className="py-2 text-left font-semibold">Measure</th>
              <th className="py-2 pr-6 text-right font-semibold">Coded version</th>
              <th className="py-2 text-right font-semibold">n8n version</th>
            </tr>
          </thead>
          <tbody>
            <Row label="Sorted into the right type (6 types)" code={pct(T(tc)?.typeAcc)} n8n={pct(T(tn)?.typeAcc)} />
            <Row label="Vendor, amount, currency, due date and invoice number pulled out correctly" code={pct(T(tc)?.fieldExact)} n8n={pct(T(tn)?.fieldExact)} />
            <Row label="Invoices with bad math that were caught" code={pct(T(tc)?.mathCatch)} n8n={pct(T(tn)?.mathCatch)} />
            <Row label="Emails that needed a person and were sent to review" code={pct(T(tc)?.reviewRecall)} n8n={pct(T(tn)?.reviewRecall)} />
            <Row label="Share of all emails sent to review" code={pct(T(tc)?.reviewRate)} n8n={pct(T(tn)?.reviewRate)} />
            <Row label="Failed runs" code={tc ? `${tc.scores.failures} of ${tc.scores.n}` : "not run"} n8n={tn ? `${tn.scores.failures} of ${tn.scores.n}` : "not run"} />
            <Row label="Average time per email" code={secs(T(tc)?.avgMs)} n8n={secs(T(tn)?.avgMs)} />
            <Row label="Average AI cost per email" code={cost(T(tc)?.avgCostUsd)} n8n={tn ? "same prompts and model" : "not run"} />
            <Row label="Last run" code={day(tc)} n8n={day(tn)} />
          </tbody>
        </table>
        <Confusion c={T(tc)?.confusion} title="Coded version: what each email was sorted as" />
      </section>

      <section className="space-y-2 text-[15px] leading-relaxed">
        <h2 className="text-[22px] font-extrabold tracking-tight">What these numbers don&apos;t show</h2>
        <p>
          Forty examples per demo is enough to catch real problems but too few for fine-grained claims; one wrong answer moves a score by 2.5 points. The examples were written for this demo, not taken from a real business. A business using this would start with its own messages and a few weeks in review mode. See the <Link href="/review" className="text-primary hover:underline">review queue</Link> for how uncertain items are handled.
        </p>
      </section>
    </div>
  );
}
