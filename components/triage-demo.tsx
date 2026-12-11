"use client";

import { useRef, useState } from "react";
import { RoutingSlip, type Station } from "@/components/routing-slip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TriageSample } from "@/lib/samples";
import type { TriageResult } from "@/lib/schemas/triage";
import type { RunMeta } from "@/lib/ai";
import { REPO_URL } from "@/components/site-nav";
import { readReply, MAX_UPLOAD_BYTES, type ErrorReply } from "@/lib/reply";

type ApiReply =
  | ErrorReply
  | { status: "ok" | "failed"; route: "filed" | "review"; reviewReasons: string[]; result: TriageResult | null; mathCheck: { ok: boolean; detail: string } | null; duplicate: boolean; meta: RunMeta; error?: string }
  | { status: "invalid"; errors: string[] }
  | { status: "limited"; reason: "rate" | "daily_cap" | "credit" };

const typeName: Record<string, string> = { invoice: "an invoice", receipt: "a receipt", quote_request: "a quote request", support_request: "a support request", spam: "spam", other: "other mail" };
const folder: Record<string, string> = { invoice: "Invoices", receipt: "Receipts", quote_request: "Quote requests", support_request: "Support", spam: "Spam", other: "Other" };
const limitText = {
  rate: "You've run this demo 10 times in the last 10 minutes. Try again in a few minutes.",
  daily_cap: "The demo has reached today's limit on AI calls. It resets at midnight UTC.",
  credit: "The demo's AI credit has run out for now.",
};
const money = (n: number | null, c: string | null) => (n == null ? "none found" : `${c === "USD" || !c ? "$" : c + " "}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

function stationsFor(r: Extract<ApiReply, { status: "ok" | "failed" }>, fileName: string | null): Station[] {
  const first: Station = { title: "Read the email", detail: fileName ? `With the attachment ${fileName}` : "No attachment" };
  if (r.status === "failed" || !r.result) {
    return [first, { title: "Asked Claude", detail: r.error ?? "The AI step failed after a retry." }, { title: "Routed", detail: "Sent to a person, because the AI step failed." }];
  }
  const x = r.result;
  const f = x.fields;
  const out: Station[] = [first, { title: `Sorted as ${typeName[x.type]}`, aside: `${Math.round(x.confidence * 100)}% sure`, detail: x.summary }];
  if (x.type === "invoice" || x.type === "receipt") {
    out.push({
      title: "Pulled the details",
      detail: (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
          <dt>Vendor</dt><dd className="text-foreground">{f.vendor ?? "none found"}</dd>
          <dt>Amount</dt><dd className="text-foreground">{money(f.amount, f.currency)}</dd>
          {x.type === "invoice" ? <><dt>Due</dt><dd className="text-foreground">{f.dueDate ?? "none found"}</dd></> : null}
          <dt>Number</dt><dd className="text-foreground">{f.invoiceNumber ?? "none found"}</dd>
        </dl>
      ),
    });
    out.push({
      title: r.mathCheck ? (r.mathCheck.ok ? "Checked the math: it adds up" : "Checked the math: it doesn't add up") : "Checked the math",
      detail: r.mathCheck ? <span className={r.mathCheck.ok ? "text-stamp-filed" : "font-semibold text-stamp-review"}>{r.mathCheck.detail}</span> : "Not enough numbers on the document to check.",
    });
  }
  if (x.replyDraft) {
    out.push({
      title: "Drafted a reply",
      aside: "never sent",
      detail: (
        <div className="mt-1 rounded border bg-background p-3 text-[13px] text-foreground">
          <p className="font-semibold">{x.replyDraft.subject}</p>
          <p className="mt-1 whitespace-pre-line">{x.replyDraft.body}</p>
        </div>
      ),
    });
  }
  out.push({
    title: r.route === "review" ? "Sent to the review queue" : `Filed under ${folder[x.type]}`,
    detail: r.duplicate ? "This email was already logged in this session, so no new record was made." : r.reviewReasons.length ? r.reviewReasons.join("; ") : undefined,
  });
  return out;
}

export function TriageDemo({ samples }: { samples: TriageSample[] }) {
  const [form, setForm] = useState({ from: "", subject: "", body: "" });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<ApiReply | null>(null);
  const [runs, setRuns] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  async function pickSample(id: string) {
    const s = samples.find((x) => x.id === id);
    if (!s) return;
    setForm({ from: s.input.from, subject: s.input.subject, body: s.input.body });
    if (fileInput.current) fileInput.current.value = "";
    if (s.input.attachmentFile) {
      const blob = await (await fetch(`/samples/${s.input.attachmentFile}`)).blob();
      setFile(new File([blob], s.input.attachmentFile, { type: "application/pdf" }));
    } else setFile(null);
  }

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (file && file.size > MAX_UPLOAD_BYTES) {
      setReply({ status: "error", message: "That file is too large. Attachments must be 2 MB or smaller." });
      return;
    }
    setBusy(true);
    setReply(null);
    try {
      const fd = new FormData();
      fd.set("from", form.from);
      fd.set("subject", form.subject);
      fd.set("body", form.body);
      if (file) fd.set("file", file);
      const res = await fetch("/api/triage", { method: "POST", body: fd });
      setReply(await readReply<ApiReply>(res));
    } catch {
      setReply({ status: "error", message: "Couldn't reach the server. Check your connection and run it again." });
    } finally {
      setBusy(false);
      setRuns((n) => n + 1);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <form onSubmit={run} className="space-y-4 lg:col-span-5">
        <div className="space-y-2">
          <Label htmlFor="sample">Start from a sample</Label>
          <select id="sample" className="h-10 w-full rounded-md border border-input bg-card px-3 text-[15px]" defaultValue="" onChange={(e) => pickSample(e.target.value)}>
            <option value="" disabled>Pick a sample email…</option>
            {samples.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <p className="text-[13px] text-muted-foreground">Or write your own and attach a text PDF (up to 2 MB, 5 pages). Your PDF is read in memory and not stored.</p>
        </div>
        <div className="space-y-1.5"><Label htmlFor="from">From</Label><Input id="from" required maxLength={320} value={form.from} onChange={set("from")} /></div>
        <div className="space-y-1.5"><Label htmlFor="subject">Subject</Label><Input id="subject" maxLength={300} value={form.subject} onChange={set("subject")} /></div>
        <div className="space-y-1.5"><Label htmlFor="body">Message</Label><Textarea id="body" rows={5} maxLength={6000} value={form.body} onChange={set("body")} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="file">Attachment</Label>
          <Input id="file" ref={fileInput} type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {file ? <p className="text-[13px] text-muted-foreground">Attached: {file.name} ({Math.round(file.size / 1024)} KB)</p> : null}
        </div>
        <Button type="submit" disabled={busy} className="h-10 px-5 text-[15px]">{busy ? "Running…" : "Run the email through"}</Button>
      </form>

      <div className="lg:col-span-7">
        {busy ? <p className="rounded-md border bg-card p-5 text-[15px] text-muted-foreground">Claude is reading the email. This takes about 2 seconds.</p> : null}
        {!busy && !reply ? (
          <div className="rounded-md border border-dashed p-5 text-[15px] text-muted-foreground">
            The routing slip appears here: what kind of email it is, the invoice details, whether the numbers add up, any drafted reply, and where it was filed.
          </div>
        ) : null}
        {reply?.status === "invalid" ? (
          <div role="alert" className="rounded-md border border-stamp-review/40 bg-card p-5 text-[15px]">
            <p className="font-semibold text-stamp-review">Fix these and run it again:</p>
            <ul className="mt-2 list-disc pl-5">{reply.errors.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        ) : null}
        {reply?.status === "error" ? (
          <div role="alert" className="rounded-md border border-stamp-review/40 bg-card p-5 text-[15px]">
            <p className="font-semibold text-stamp-review">{reply.message}</p>
          </div>
        ) : null}
        {reply?.status === "limited" ? (
          <div role="alert" className="rounded-md border bg-card p-5 text-[15px]">
            <p className="font-semibold">{limitText[reply.reason]}</p>
            <p className="mt-2 text-muted-foreground">You can still see how it scored on the full test set on the <a className="text-primary hover:underline" href="/results">results page</a>, or read the code on <a className="text-primary hover:underline" href={REPO_URL}>GitHub</a>.</p>
          </div>
        ) : null}
        {reply && (reply.status === "ok" || reply.status === "failed") ? (
          <RoutingSlip
            runKey={runs}
            stations={stationsFor(reply, file?.name ?? null)}
            stamp={reply.route === "review" ? "review" : "filed"}
            footer={<>Claude Haiku 5.5, {(reply.meta.ms / 1000).toFixed(1)} s, ${reply.meta.costUsd.toFixed(5)} in AI cost</>}
          />
        ) : null}
      </div>
    </div>
  );
}
