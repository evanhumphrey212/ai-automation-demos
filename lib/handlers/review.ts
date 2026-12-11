import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Db } from "@/lib/db";

const resolveSchema = z.object({
  id: z.number().int().positive(),
  action: z.enum(["approved", "corrected"]),
  correction: z.object({ label: z.string().max(40).optional(), type: z.string().max(40).optional() }).optional(),
});

export function makeReviewHandler(deps: { db: () => Pick<Db, "resolveReview">; session: () => Promise<string> }) {
  return async function POST(req: Request): Promise<Response> {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return Response.json({ error: "Send JSON." }, { status: 400 });
    }
    const parsed = resolveSchema.safeParse(raw);
    if (!parsed.success) return Response.json({ error: "Unknown review action." }, { status: 400 });
    const { id, action, correction } = parsed.data;
    try {
      await deps.db().resolveReview(await deps.session(), id, action, correction);
    } catch {
      return Response.json({ error: "Example items are read-only. Run a demo to get items of your own." }, { status: 403 });
    }
    return Response.json({ ok: true });
  };
}

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function makeCronHandler(deps: { db: () => Pick<Db, "purgeVisitorData">; secret: string | undefined }) {
  return async function GET(req: Request): Promise<Response> {
    const header = req.headers.get("authorization") ?? "";
    if (!deps.secret || !sameSecret(header, `Bearer ${deps.secret}`)) return new Response("Unauthorized", { status: 401 });
    const removed = await deps.db().purgeVisitorData();
    return Response.json({ removed });
  };
}
