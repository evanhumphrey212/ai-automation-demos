import { triageInputSchema, type TriageInput } from "@/lib/schemas/triage";
import { runTriage, triageDedupeKey, type TriageRun } from "@/lib/pipelines/triage";
import { readPdf, isPdf } from "@/lib/pdf";
import { callerIp, guard, ipKey } from "@/lib/guard";
import type { Db } from "@/lib/db";

export const MAX_PDF_BYTES = 2 * 1024 * 1024;
export const MAX_PDF_PAGES = 5;
export const MIN_PDF_TEXT = 20;

type Deps = {
  db: () => Pick<Db, "rateCheck" | "bumpUsage" | "saveDocument" | "findDocument" | "addReview" | "logRun">;
  run: (input: TriageInput) => Promise<TriageRun>;
  session: () => Promise<string>;
};

const json = (body: unknown, status = 200) => Response.json(body, { status });
const invalid = (...errors: string[]) => json({ status: "invalid", errors }, 400);

export function makeTriageHandler(deps: Deps) {
  return async function POST(req: Request): Promise<Response> {
    let fd: FormData;
    try {
      fd = await req.formData();
    } catch {
      return invalid("Send the email as a form.");
    }
    const text = (k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");
    const raw: Record<string, string> = { from: text("from"), subject: text("subject"), body: text("body") };

    // Cheap checks first: the text fields and the file's size and type.
    const fieldsOnly = triageInputSchema.safeParse(raw);
    if (!fieldsOnly.success) return invalid(...fieldsOnly.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));

    const file = fd.get("file");
    let pdfBytes: Uint8Array | null = null;
    if (file && typeof file !== "string" && file.size > 0) {
      if (file.size > MAX_PDF_BYTES) return invalid("Attachments must be 2 MB or smaller.");
      pdfBytes = new Uint8Array(await file.arrayBuffer());
      if (!isPdf(pdfBytes)) return invalid("The attachment must be a PDF.");
    }

    const sessionId = await deps.session();
    const db = deps.db();

    // Seen before in this session (same sender, subject, body and file): return the stored record.
    const key = triageDedupeKey(fieldsOnly.data, pdfBytes ?? undefined);
    const found = await db.findDocument(sessionId, key);
    if (found) {
      return json({
        status: "ok", route: found.route, reviewReasons: [], result: found.result, duplicate: true,
        mathCheck: found.mathOk === null ? null : { ok: found.mathOk, detail: found.mathOk ? "Totals match (checked on the first run)." : "The totals didn't add up (checked on the first run)." },
        meta: { ms: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, attempts: 0, model: "none (already filed)" },
      });
    }

    // Limits come before the expensive work (opening the PDF, calling the AI).
    const ip = callerIp(req);
    const g = await guard(db, sessionId, ip ? ipKey(ip) : null);
    if (!g.ok) return json({ status: "limited", reason: g.reason }, 429);

    if (pdfBytes && file && typeof file !== "string") {
      let extracted: { text: string; pages: number };
      try {
        extracted = await readPdf(pdfBytes, { maxPages: MAX_PDF_PAGES });
      } catch {
        return invalid("That PDF couldn't be opened. Try another file.");
      }
      if (extracted.pages > MAX_PDF_PAGES) return invalid(`PDFs can have at most ${MAX_PDF_PAGES} pages.`);
      if (extracted.text.length < MIN_PDF_TEXT) return invalid("This looks like a scanned PDF; this demo reads text PDFs only.");
      raw.attachmentText = extracted.text.slice(0, 20000);
      raw.attachmentName = file.name.slice(0, 200) || "attachment.pdf";
    }

    const parsed = triageInputSchema.safeParse(raw);
    if (!parsed.success) return invalid(...parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
    const input = parsed.data;

    const run = await deps.run(input);
    if (run.status === "failed" && run.errorKind === "quota") return json({ status: "limited", reason: "credit" }, 429);

    // A failed run is saved too, so the email still reaches a person through the review queue.
    const stored = { from: input.from, subject: input.subject, body: input.body, attachmentName: input.attachmentName ?? null };
    const ok = run.status === "ok";
    const saved = await db.saveDocument(sessionId, key, stored, ok ? run.result : null, ok ? (run.mathCheck?.ok ?? null) : null, run.route, null);
    const duplicate = saved.duplicate;
    if (run.route === "review" && !duplicate) await db.addReview(sessionId, "triage", saved.id, run.reviewReasons);
    await db.logRun(sessionId, "triage", run.status, run.route, run.meta, run.error);
    return json({
      status: run.status, route: run.route, reviewReasons: run.reviewReasons, result: run.result ?? null, mathCheck: run.mathCheck,
      duplicate, meta: run.meta, attachmentPages: input.attachmentText ? true : false,
      error: run.status === "failed" ? "The AI step failed. This email would go to a person." : undefined,
    });
  };
}
