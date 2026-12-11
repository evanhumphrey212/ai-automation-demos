import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { leadInputSchema, leadLabels } from "@/lib/schemas/lead";
import { triageInputSchema, triageTypes } from "@/lib/schemas/triage";

export const scoreBands = ["low", "mid", "high"] as const;
export type ScoreBand = (typeof scoreBands)[number];

/** low 0–39, mid 40–69, high 70–100 */
export function bandOf(score: number): ScoreBand {
  if (score >= 70) return "high";
  if (score >= 40) return "mid";
  return "low";
}

export const leadItemSchema = z.object({
  id: z.string(),
  tags: z.array(z.string()).default([]),
  duplicateOf: z.string().optional(),
  input: leadInputSchema,
  expected: z.object({
    label: z.enum(leadLabels),
    scoreBand: z.enum(scoreBands),
    fields: z.object({
      email: z.string(),
      company: z.string().nullable(),
      budgetUsd: z.number().nullable(),
    }),
    shouldReview: z.boolean(),
  }),
});
export type LeadItem = z.infer<typeof leadItemSchema>;

export const triageItemSchema = z.object({
  id: z.string(),
  tags: z.array(z.string()).default([]),
  input: triageInputSchema.extend({ attachmentFile: z.string().optional() }),
  expected: z.object({
    type: z.enum(triageTypes),
    fields: z
      .object({
        vendor: z.string().nullable(),
        amount: z.number().nullable(),
        currency: z.string().nullable(),
        dueDate: z.string().nullable(),
        invoiceNumber: z.string().nullable(),
      })
      .partial(),
    mathError: z.boolean(),
    shouldReview: z.boolean(),
  }),
});
export type TriageItem = z.infer<typeof triageItemSchema>;

function readJsonl(file: string): unknown[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l, i) => {
      try {
        return JSON.parse(l);
      } catch {
        throw new Error(`${path.basename(file)} line ${i + 1} is not valid JSON`);
      }
    });
}

export const dataDir = path.join(process.cwd(), "evals", "data");

export function loadLeadItems(): LeadItem[] {
  return readJsonl(path.join(dataDir, "leads.jsonl")).map((x) => leadItemSchema.parse(x));
}

export function loadTriageItems(): TriageItem[] {
  return readJsonl(path.join(dataDir, "triage.jsonl")).map((x) => triageItemSchema.parse(x));
}
