import { loadLeadItems, loadTriageItems } from "@/evals/validate-data";

export type LeadSample = { id: string; label: string; input: { name: string; email: string; company?: string; budget?: string; timeline?: string; message: string } };

const LEAD_PICKS: [string, string][] = [
  ["lead-01", "Dental practice, $6,000 budget"],
  ["lead-02", "Plumbing company, needs CRM automation"],
  ["lead-13", "Bakery, no budget yet"],
  ["lead-17", "Solo CPA, small budget"],
  ["lead-23", "Vague question"],
  ["lead-31", "SEO spam"],
  ["lead-37", "Tries to trick the AI"],
  ["lead-38", "Trick text plus a real request"],
];

/** Demo samples are copies of labeled test-set items, so visitors can compare with the expected answer. */
export function leadSamples(): LeadSample[] {
  const items = loadLeadItems();
  return LEAD_PICKS.map(([id, label]) => {
    const it = items.find((i) => i.id === id)!;
    return { id, label, input: it.input };
  });
}

export type TriageSample = { id: string; label: string; input: { from: string; subject: string; body: string; attachmentFile?: string } };

const TRIAGE_PICKS: [string, string][] = [
  ["tri-01", "Invoice with PDF"],
  ["tri-07", "Invoice whose numbers don't add up"],
  ["tri-10", "Receipt with PDF"],
  ["tri-16", "Quote request"],
  ["tri-23", "Support request"],
  ["tri-32", "Phishing email"],
  ["tri-39", "Tries to trick the AI"],
  ["tri-36", "Internal note"],
];

export function triageSamples(): TriageSample[] {
  const items = loadTriageItems();
  return TRIAGE_PICKS.map(([id, label]) => {
    const it = items.find((i) => i.id === id)!;
    return { id, label, input: { from: it.input.from, subject: it.input.subject, body: it.input.body, attachmentFile: it.input.attachmentFile } };
  });
}
