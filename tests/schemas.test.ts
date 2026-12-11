import { describe, expect, it } from "vitest";
import { leadResultSchema, leadInputSchema } from "@/lib/schemas/lead";
import { triageResultSchema } from "@/lib/schemas/triage";
import { loadPrompt } from "@/lib/prompts";

const validLead = {
  fields: {
    name: "Dana Ortiz",
    email: "dana@example.com",
    company: "Ortiz Dental",
    need: "Automate appointment reminders",
    budgetUsd: 3000,
    timeline: "next month",
  },
  score: 82,
  scoreReasons: ["Clear need", "Budget stated"],
  label: "hot",
  confidence: 0.9,
  followUpDraft: { subject: "Re: reminders", body: "Hi Dana, ..." },
};

const validTriage = {
  type: "invoice",
  confidence: 0.95,
  fields: {
    vendor: "Peak Supply (fictional)",
    amount: 540.0,
    currency: "USD",
    dueDate: "2026-12-24",
    invoiceNumber: "INV-1042",
    subtotal: 500,
    tax: 40,
    lineItemsTotal: 500,
  },
  summary: "Invoice for cleaning supplies",
  replyDraft: null,
};

describe("leadResultSchema", () => {
  it("accepts a valid result", () => {
    expect(leadResultSchema.safeParse(validLead).success).toBe(true);
  });
  it("rejects a score above 100", () => {
    expect(leadResultSchema.safeParse({ ...validLead, score: 120 }).success).toBe(false);
  });
  it("rejects an unknown label", () => {
    expect(leadResultSchema.safeParse({ ...validLead, label: "maybe" }).success).toBe(false);
  });
  it("rejects confidence above 1", () => {
    expect(leadResultSchema.safeParse({ ...validLead, confidence: 1.5 }).success).toBe(false);
  });
});

describe("leadInputSchema", () => {
  it("requires an email", () => {
    expect(leadInputSchema.safeParse({ name: "A", email: "", message: "hi" }).success).toBe(false);
  });
});

describe("triageResultSchema", () => {
  it("accepts a valid result", () => {
    expect(triageResultSchema.safeParse(validTriage).success).toBe(true);
  });
  it("rejects a non-ISO due date", () => {
    const bad = { ...validTriage, fields: { ...validTriage.fields, dueDate: "12/24/2026" } };
    expect(triageResultSchema.safeParse(bad).success).toBe(false);
  });
});

describe("loadPrompt", () => {
  it("lead prompt fences visitor text in <lead> tags", () => {
    expect(loadPrompt("lead-system")).toContain("<lead>");
  });
  it("triage prompt fences visitor text in <email> tags", () => {
    expect(loadPrompt("triage-system")).toContain("<email>");
  });
});

describe("leadResultSchema reasons", () => {
  const withReasons = (n: number) => ({ ...validLead, scoreReasons: Array.from({ length: n }, (_, i) => `r${i}`) });
  it("accepts up to 8 score reasons", () => {
    expect(leadResultSchema.safeParse(withReasons(8)).success).toBe(true);
  });
  it("rejects 9 score reasons", () => {
    expect(leadResultSchema.safeParse(withReasons(9)).success).toBe(false);
  });
});
