import { z } from "zod";

export const triageInputSchema = z.object({
  from: z.string().trim().min(1).max(320),
  subject: z.string().trim().max(300),
  body: z.string().trim().max(6000),
  attachmentText: z.string().max(20000).optional(),
  attachmentName: z.string().max(200).optional(),
});
export type TriageInput = z.infer<typeof triageInputSchema>;

export const triageTypes = [
  "invoice",
  "receipt",
  "quote_request",
  "support_request",
  "spam",
  "other",
] as const;
export type TriageType = (typeof triageTypes)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const triageResultSchema = z.object({
  type: z.enum(triageTypes),
  confidence: z.number().min(0).max(1),
  fields: z.object({
    vendor: z.string().nullable(),
    amount: z.number().nullable().describe("Total amount due or paid"),
    currency: z.string().nullable(),
    dueDate: isoDate.nullable(),
    invoiceNumber: z.string().nullable(),
    subtotal: z.number().nullable(),
    tax: z.number().nullable(),
    lineItemsTotal: z.number().nullable().describe("Sum of the line items as printed"),
  }),
  summary: z.string(),
  replyDraft: z.object({ subject: z.string(), body: z.string() }).nullable(),
});
export type TriageResult = z.infer<typeof triageResultSchema>;
