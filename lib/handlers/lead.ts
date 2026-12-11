import { leadInputSchema } from "@/lib/schemas/lead";
import { leadDedupeKey, runLead, type LeadRun } from "@/lib/pipelines/lead";
import { callerIp, guard, ipKey } from "@/lib/guard";
import type { Db } from "@/lib/db";

export const MAX_LEAD_CHARS = 4000;

type Deps = {
  db: () => Pick<Db, "rateCheck" | "bumpUsage" | "saveLead" | "findLead" | "addReview" | "logRun">;
  run: (input: Parameters<typeof runLead>[0]) => Promise<LeadRun>;
  session: () => Promise<string>;
};

const json = (body: unknown, status = 200) => Response.json(body, { status });

export function makeLeadHandler(deps: Deps) {
  return async function POST(req: Request): Promise<Response> {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return json({ status: "invalid", errors: ["Send the lead as JSON."] }, 400);
    }
    const parsed = leadInputSchema.safeParse(raw);
    if (!parsed.success) {
      return json({ status: "invalid", errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, 400);
    }
    const input = parsed.data;
    const total = Object.values(input).reduce((n, v) => n + (typeof v === "string" ? v.length : 0), 0);
    if (total > MAX_LEAD_CHARS) return json({ status: "invalid", errors: [`Keep the whole lead under ${MAX_LEAD_CHARS.toLocaleString("en-US")} characters.`] }, 400);

    const sessionId = await deps.session();
    const db = deps.db();
    const key = leadDedupeKey(input);

    // Seen before in this session: return the stored record without calling the AI.
    const found = await db.findLead(sessionId, key);
    if (found) {
      return json({ status: "ok", route: found.route, reviewReasons: [], result: found.result, duplicate: true, meta: { ms: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, attempts: 0, model: "none (already in the CRM)" } });
    }

    const ip = callerIp(req);
    const g = await guard(db, sessionId, ip ? ipKey(ip) : null);
    if (!g.ok) return json({ status: "limited", reason: g.reason }, 429);

    const run = await deps.run(input);
    if (run.status === "failed" && run.errorKind === "quota") return json({ status: "limited", reason: "credit" }, 429);

    // A failed run is saved too, so the lead still reaches a person through the review queue.
    const saved = await db.saveLead(sessionId, key, input, run.status === "ok" ? run.result : null, run.route);
    const duplicate = saved.duplicate;
    if (run.route === "review" && !duplicate) await db.addReview(sessionId, "lead", saved.id, run.reviewReasons);
    await db.logRun(sessionId, "lead", run.status, run.route, run.meta, run.error);
    return json({ status: run.status, route: run.route, reviewReasons: run.reviewReasons, result: run.result ?? null, duplicate, meta: run.meta, error: run.status === "failed" ? "The AI step failed. This lead would go to a person." : undefined });
  };
}
