import { readFileSync } from "node:fs";
import path from "node:path";

export type PromptName = "lead-system" | "triage-system";

const cache = new Map<PromptName, string>();

/** Reads a prompt from prompts/<name>.md. The n8n workflows embed the same files. */
export function loadPrompt(name: PromptName): string {
  const hit = cache.get(name);
  if (hit) return hit;
  const text = readFileSync(path.join(process.cwd(), "prompts", `${name}.md`), "utf8");
  cache.set(name, text);
  return text;
}
