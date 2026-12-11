import { createClient } from "@supabase/supabase-js";
import type { RunMeta } from "@/lib/ai";

type RpcClient = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };

export type ReviewRow = {
  id: number;
  session_id: string | null;
  demo: "lead" | "triage";
  reasons: string[];
  status: "open" | "approved" | "corrected";
  correction: Record<string, unknown> | null;
  created_at: string;
  input: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
  seed: boolean;
};

export type RunRow = {
  id: number;
  session_id: string | null;
  demo: "lead" | "triage";
  status: "ok" | "failed";
  route: string;
  ms: number;
  cost_usd: number;
  error: string | null;
  created_at: string;
};

export function makeDb(client: RpcClient) {
  async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw new Error((error as { message?: string }).message ?? `Database error in ${fn}`);
    return data as T;
  }
  const first = <T>(rows: T[] | T) => (Array.isArray(rows) ? rows[0] : rows);

  return {
    async saveLead(sessionId: string | null, key: string, input: unknown, result: unknown, route: string) {
      const rows = await call<{ id: number; duplicate: boolean }[]>("save_lead", {
        p_session: sessionId, p_key: key, p_input: input, p_result: result, p_route: route,
      });
      return first(rows);
    },
    async saveDocument(sessionId: string | null, key: string, input: unknown, result: unknown, mathOk: boolean | null, route: string, filePath: string | null) {
      const rows = await call<{ id: number; duplicate: boolean }[]>("save_document", {
        p_session: sessionId, p_key: key, p_input: input, p_result: result, p_math_ok: mathOk, p_route: route, p_file_path: filePath,
      });
      return first(rows);
    },
    async findLead(sessionId: string, key: string) {
      const rows = await call<{ id: number; result: unknown; route: string }[]>("find_lead", { p_session: sessionId, p_key: key });
      return first(rows ?? []) ?? null;
    },
    async findDocument(sessionId: string, key: string) {
      const rows = await call<{ id: number; result: unknown; route: string; math_ok: boolean | null }[]>("find_document", { p_session: sessionId, p_key: key });
      const row = first(rows ?? []);
      return row ? { id: row.id, result: row.result, route: row.route, mathOk: row.math_ok } : null;
    },
    addReview: (sessionId: string | null, demo: "lead" | "triage", refId: number, reasons: string[]) =>
      call<number>("add_review", { p_session: sessionId, p_demo: demo, p_ref: refId, p_reasons: reasons }),
    listReview: (sessionId: string) => call<ReviewRow[]>("list_review", { p_session: sessionId }),
    async resolveReview(sessionId: string, id: number, action: "approved" | "corrected", correction?: unknown) {
      await call("resolve_review", { p_session: sessionId, p_id: id, p_action: action, p_correction: correction ?? null });
    },
    async logRun(sessionId: string | null, demo: "lead" | "triage", status: "ok" | "failed", route: string, meta: RunMeta, error?: string) {
      await call("log_run", {
        p_session: sessionId, p_demo: demo, p_status: status, p_route: route, p_ms: Math.round(meta.ms), p_cost: meta.costUsd, p_error: error ?? null,
      });
    },
    listRecentRuns: (sessionId: string, limit = 10) => call<RunRow[]>("list_recent_runs", { p_session: sessionId, p_limit: limit }),
    bumpUsage: () => call<number>("bump_usage"),
    rateCheck: (sessionId: string, limit = 10, windowMin = 10) =>
      call<boolean>("rate_check", { p_session: sessionId, p_limit: limit, p_window_min: windowMin }),
    purgeVisitorData: () => call<number>("purge_visitor_data"),
  };
}

export type Db = ReturnType<typeof makeDb>;

let cached: Db | undefined;

/** Server-only client using the Supabase secret key. Never import this into client components. */
export function getDb(): Db {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set");
  cached = makeDb(createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }));
  return cached;
}
