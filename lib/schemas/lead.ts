import { z } from "zod";

export const leadInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  company: z.string().trim().max(200).optional(),
  message: z.string().trim().min(1).max(3000),
  budget: z.string().trim().max(200).optional(),
  timeline: z.string().trim().max(200).optional(),
});
export type LeadInput = z.infer<typeof leadInputSchema>;

export const leadLabels = ["hot", "warm", "cold", "spam"] as const;

export const leadResultSchema = z.object({
  fields: z.object({
    name: z.string(),
    email: z.string(),
    company: z.string().nullable(),
    need: z.string().describe("One sentence: what the lead wants done"),
    budgetUsd: z.number().nullable().describe("Budget in US dollars if stated, else null"),
    timeline: z.string().nullable(),
  }),
  score: z.number().int().min(0).max(100),
  scoreReasons: z.array(z.string()).min(1).max(5),
  label: z.enum(leadLabels),
  confidence: z.number().min(0).max(1),
  followUpDraft: z.object({ subject: z.string(), body: z.string() }),
});
export type LeadResult = z.infer<typeof leadResultSchema>;
