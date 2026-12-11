import { createHash } from "node:crypto";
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
  RetryError,
  type RunMeta,
} from "@/lib/ai";
import { loadPrompt } from "@/lib/prompts";
import { triageResultSchema, type TriageInput, type TriageResult } from "@/lib/schemas/triage";

export type MathCheck = { ok: boolean; detail: string };

export type TriageRun = {
  status: "ok" | "failed";
  result?: TriageResult;
  mathCheck: MathCheck | null;
  route: "filed" | "review";
  reviewReasons: string[];
  meta: RunMeta;
  error?: string;
  /** "quota" when AI Gateway credit or rate limit ran out (HTTP 402/429). */
  errorKind?: "quota" | "other";
};

export const TRIAGE_RULES = { minConfidence: 0.7 } as const;

const cents = (x: number) => Math.round(x * 100) / 100;
const off = (a: number, b: number) => Math.abs(cents(a - b)) > 0.01;
const usd = (x: number) => `$${x.toFixed(2)}`;

/** Checks the printed numbers against each other. Null when there isn't enough to check. */
export function checkMath(f: TriageResult["fields"]): MathCheck | null {
  const problems: string[] = [];
  let checked = 0;
  if (f.lineItemsTotal != null && f.subtotal != null) {
    checked++;
    if (off(f.lineItemsTotal, f.subtotal))
      problems.push(`Line items add up to ${usd(f.lineItemsTotal)} but the subtotal says ${usd(f.subtotal)}`);
  }
  if (f.subtotal != null && f.tax != null && f.amount != null) {
    checked++;
    if (off(f.subtotal + f.tax, f.amount))
      problems.push(`Subtotal plus tax is ${usd(f.subtotal + f.tax)} but the total says ${usd(f.amount)}`);
  }
  if (!checked) return null;
  return problems.length ? { ok: false, detail: problems.join("; ") } : { ok: true, detail: "Numbers add up" };
}

export function routeTriage(r: TriageResult, math: MathCheck | null): { route: "filed" | "review"; reasons: string[] } {
  const reasons: string[] = [];
  if (r.confidence < TRIAGE_RULES.minConfidence) reasons.push(`Low confidence (${r.confidence.toFixed(2)})`);
  if (math && !math.ok) reasons.push(`Numbers don't add up: ${math.detail}`);
  if ((r.type === "invoice" || r.type === "receipt") && r.fields.amount == null)
    reasons.push("No amount found on an invoice or receipt");
  return { route: reasons.length ? "review" : "filed", reasons };
}

/**
 * Same sender, subject, body and attached file means the same email. The file is keyed by
 * its bytes, so a repeat can be spotted before the PDF is opened.
 */
export function triageDedupeKey(input: Pick<TriageInput, "from" | "subject" | "body">, pdf?: Uint8Array): string {
  const fileHash = pdf ? createHash("sha256").update(pdf).digest("hex") : "";
  return createHash("sha256").update([input.from, input.subject, input.body, fileHash].join("\u0000")).digest("hex");
}

export function triageUserMessage(input: TriageInput): string {
  const email = fence("email", [`From: ${input.from}`, `Subject: ${input.subject}`, "", input.body].join("\n"));
  if (!input.attachmentText) return email;
  const name = input.attachmentName ? `Attachment name: ${input.attachmentName}\n` : "";
  return `${email}\n${name}${fence("attachment", input.attachmentText)}`;
}

export async function runTriage(input: TriageInput, deps: { model?: LanguageModel } = {}): Promise<TriageRun> {
  const model = deps.model ?? defaultModel();
  const modelId = modelIdOf(model);
  const started = Date.now();
  try {
    const { value, attempts } = await withRetry(() =>
      structuredCall({ model, schema: triageResultSchema, system: loadPrompt("triage-system"), prompt: triageUserMessage(input) }),
    );
    const { inputTokens, outputTokens } = value;
    const math = checkMath(value.object.fields);
    const { route, reasons } = routeTriage(value.object, math);
    return {
      status: "ok",
      result: value.object,
      mathCheck: math,
      route,
      reviewReasons: reasons,
      meta: { ms: Date.now() - started, inputTokens, outputTokens, costUsd: costUsd(modelId, inputTokens, outputTokens), attempts, model: modelId },
    };
  } catch (e) {
    const cause = e instanceof RetryError ? e.cause : e;
    console.error("[triage] AI step failed:", errorMessage(cause));
    return {
      status: "failed",
      mathCheck: null,
      route: "review",
      reviewReasons: ["The AI step failed; a person should handle this email"],
      meta: { ms: Date.now() - started, inputTokens: 0, outputTokens: 0, costUsd: 0, attempts: e instanceof RetryError ? e.attempts : 1, model: modelId },
      error: errorCode(cause),
      errorKind: isQuotaError(cause) ? "quota" : "other",
    };
  }
}
