import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { LeadScores, TriageScores } from "@/evals/score";

export type ScoreFile<S> = { demo: string; target: string; model: string; ranAt: string; scores: S };

export function loadScores(demo: "lead", target: "code" | "n8n", dir?: string): ScoreFile<LeadScores> | null;
export function loadScores(demo: "triage", target: "code" | "n8n", dir?: string): ScoreFile<TriageScores> | null;
export function loadScores(demo: "lead" | "triage", target: "code" | "n8n", dir = path.join(process.cwd(), "evals", "results")) {
  const file = path.join(dir, `${demo}-${target}.json`);
  if (!existsSync(file)) return null;
  const { outputs: _o, ...rest } = JSON.parse(readFileSync(file, "utf8"));
  return rest;
}
