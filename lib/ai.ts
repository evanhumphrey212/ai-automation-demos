import { generateText, NoObjectGeneratedError, Output, type LanguageModel } from "ai";
import type { z } from "zod";

export const DEFAULT_MODEL_ID = "anthropic/claude-haiku-5.5";

/** Gateway model id string; the AI SDK routes plain "provider/model" ids through Vercel AI Gateway. */
export function defaultModel(): LanguageModel {
  return process.env.AI_MODEL_ID || DEFAULT_MODEL_ID;
}

/** USD per million tokens, from the AI Gateway model list (2026-12-10). */
const PRICES: Record<string, { input: number; output: number }> = {
  "anthropic/claude-haiku-5.5": { input: 0.1, output: 0.5 },
  "anthropic/claude-haiku-4.5": { input: 1, output: 5 },
};

export function costUsd(modelId: string, inputTokens: number, outputTokens: number): number {
  const p = PRICES[modelId] ?? PRICES[DEFAULT_MODEL_ID];
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}

export type RunMeta = {
  ms: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  attempts: number;
  model: string;
};

export class RetryError extends Error {
  constructor(
    message: string,
    readonly attempts: number,
    readonly cause: unknown,
  ) {
    super(message);
  }
}

/** Runs fn up to `attempts` times with exponential backoff. Returns the value and how many tries it took. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  { attempts = 2, baseMs = 500 }: { attempts?: number; baseMs?: number } = {},
): Promise<{ value: T; attempts: number }> {
  let last: unknown;
  let tried = 0;
  for (let i = 1; i <= attempts; i++) {
    tried = i;
    try {
      return { value: await fn(), attempts: i };
    } catch (e) {
      last = e;
      if (isQuotaError(e)) break; // retrying won't help when credit or rate limit is exhausted
      if (i < attempts) await new Promise((r) => setTimeout(r, baseMs * 2 ** (i - 1)));
    }
  }
  throw new RetryError(errorMessage(last), tried, last);
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message.slice(0, 300);
  return String(e).slice(0, 300);
}

export type ErrorCode = "quota" | "timeout" | "bad_reply" | "provider";

/**
 * A short, safe label for a failed AI call. This is what gets stored and shown on the
 * site; the provider's own message can carry internal details, so it only goes to server logs.
 */
export function errorCode(e: unknown): ErrorCode {
  if (isQuotaError(e)) return "quota";
  const name = (e as { name?: string })?.name;
  if (name === "TimeoutError" || name === "AbortError") return "timeout";
  if (NoObjectGeneratedError.isInstance(e) || e instanceof SyntaxError) return "bad_reply";
  return "provider";
}

/** True when the gateway says we're out of credit (402) or rate limited (429). */
export function isQuotaError(e: unknown): boolean {
  const status = (e as { statusCode?: number })?.statusCode;
  return status === 402 || status === 429;
}

export function modelIdOf(model: LanguageModel): string {
  return typeof model === "string" ? model : model.modelId;
}

/** Strips any copy of the fence tag from visitor text so it can't close the fence early. */
export function fence(tag: string, text: string): string {
  const cleaned = text.replace(new RegExp(`</?\\s*${tag}\\s*>`, "gi"), "");
  return `<${tag}>\n${cleaned}\n</${tag}>`;
}

/**
 * Longest reply one call may produce. Measured replies run 600 to 1,300 output tokens
 * (median about 810 on the lead test set), so this leaves room for long inputs.
 */
export const MAX_OUTPUT_TOKENS = 3000;
/** Time limit for one AI call. Two timed-out tries must still finish inside the API routes' 60 s limit. */
export const CALL_TIMEOUT_MS = 20_000;

/** One structured-output call: the reply must parse against the schema or it throws (and withRetry tries again). */
export async function structuredCall<S extends z.ZodType>(opts: { model: LanguageModel; schema: S; system: string; prompt: string }) {
  const r = await generateText({
    model: opts.model,
    system: opts.system,
    prompt: opts.prompt,
    output: Output.object({ schema: opts.schema }),
    maxRetries: 0,
    temperature: 0,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  });
  return { object: r.output as z.infer<S>, inputTokens: r.usage.inputTokens ?? 0, outputTokens: r.usage.outputTokens ?? 0 };
}
