import type { LanguageModel } from "ai";
import {
  costUsd,
  defaultModel,
  errorMessage,
  errorCode,
  isQuotaError,
  fence,
  modelIdOf,
  structuredCall,
  withRetry,
  type RunMeta,
  RetryError,
} from "@/lib/ai";
import { loadPrompt } from "@/lib/prompts";
import { leadResultSchema, type LeadInput, type LeadResult } from "@/lib/schemas/lead";

export type LeadRun = {
  status: "ok" | "failed";
  result?: LeadResult;
  route: "crm" | "review";
  reviewReasons: string[];
  meta: RunMeta;
  error?: string;
  /** "quota" when AI Gateway credit or rate limit ran out (HTTP 402/429). */
  errorKind?: "quota" | "other";
};

export const LEAD_RULES = {
  minConfidence: 0.7,
  /** A hot lead with at least this stated budget gets a personal reply from a person. */
  highValueBudgetUsd: 5000,
  spamMinConfidence: 0.9,
} as const;

export function leadDedupeKey(input: LeadInput): string {
  return input.email.trim().toLowerCase();
}

export function routeLead(r: LeadResult): { route: "crm" | "review"; reasons: string[] } {
  const reasons: string[] = [];
  if (r.confidence < LEAD_RULES.minConfidence) reasons.push(`Low confidence (${r.confidence.toFixed(2)})`);
  if (r.label === "hot" && (r.fields.budgetUsd ?? 0) >= LEAD_RULES.highValueBudgetUsd)
    reasons.push(`High-value lead ($${r.fields.budgetUsd!.toLocaleString("en-US")} budget), worth a personal reply`);
  if (r.label === "spam" && r.confidence < LEAD_RULES.spamMinConfidence)
    reasons.push("Marked spam but not certain");
  return { route: reasons.length ? "review" : "crm", reasons };
}

export function leadUserMessage(input: LeadInput): string {
  const lines = [
    `Name: ${input.name}`,
    `Email: ${input.email}`,
    `Company: ${input.company ?? "(not given)"}`,
    `Budget: ${input.budget ?? "(not given)"}`,
    `Timeline: ${input.timeline ?? "(not given)"}`,
    `Message: ${input.message}`,
  ];
  return fence("lead", lines.join("\n"));
}

export async function runLead(input: LeadInput, deps: { model?: LanguageModel } = {}): Promise<LeadRun> {
  const model = deps.model ?? defaultModel();
  const modelId = modelIdOf(model);
  const started = Date.now();
  try {
    const { value, attempts } = await withRetry(() =>
      structuredCall({ model, schema: leadResultSchema, system: loadPrompt("lead-system"), prompt: leadUserMessage(input) }),
    );
    const { inputTokens, outputTokens } = value;
    const { route, reasons } = routeLead(value.object);
    return {
      status: "ok",
      result: value.object,
      route,
      reviewReasons: reasons,
      meta: { ms: Date.now() - started, inputTokens, outputTokens, costUsd: costUsd(modelId, inputTokens, outputTokens), attempts, model: modelId },
    };
  } catch (e) {
    const attempts = e instanceof RetryError ? e.attempts : 1;
    const cause = e instanceof RetryError ? e.cause : e;
    console.error("[lead] AI step failed:", errorMessage(cause));
    return {
      status: "failed",
      route: "review",
      reviewReasons: ["The AI step failed; a person should handle this lead"],
      meta: { ms: Date.now() - started, inputTokens: 0, outputTokens: 0, costUsd: 0, attempts, model: modelId },
      error: errorCode(cause),
      errorKind: isQuotaError(cause) ? "quota" : "other",
    };
  }
}
