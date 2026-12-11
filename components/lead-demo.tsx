"use client";

import { useState } from "react";
import { RoutingSlip, type Station } from "@/components/routing-slip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { LeadSample } from "@/lib/samples";
import type { LeadResult } from "@/lib/schemas/lead";
import type { RunMeta } from "@/lib/ai";
import { REPO_URL } from "@/components/site-nav";
import { readReply, type ErrorReply } from "@/lib/reply";

type ApiReply =
  | ErrorReply
  | { status: "ok" | "failed"; route: "crm" | "review"; reviewReasons: string[]; result: LeadResult | null; duplicate: boolean; meta: RunMeta; error?: string }
  | { status: "invalid"; errors: string[] }
  | { status: "limited"; reason: "rate" | "daily_cap" | "credit" };

const empty = { name: "", email: "", company: "", budget: "", timeline: "", message: "" };
const limitText = {
  rate: "You've run this demo 10 times in the last 10 minutes. Try again in a few minutes.",
  daily_cap: "The demo has reached today's limit on AI calls. It resets at midnight UTC.",
  credit: "The demo's AI credit has run out for now.",
};

function stationsFor(r: Extract<ApiReply, { status: "ok" | "failed" }>, form: typeof empty): Station[] {
  if (r.status === "failed" || !r.result) {
    return [
      { title: "Read the lead", detail: `${form.message.length} characters from ${form.name}` },
      { title: "Asked Claude", detail: r.error ?? "The AI step failed after a retry." },
      { title: "Routed", detail: "Sent to a person, because the AI step failed." },
    ];
  }
  const x = r.result;
  const f = x.fields;
  const bits = [f.company ? `Company: ${f.company}` : "No company given", f.budgetUsd != null ? `Budget: $${f.budgetUsd.toLocaleString("en-US")}` : "No budget given", f.timeline ? `Timeline: ${f.timeline}` : "No timeline given"];
  return [
    { title: "Read the lead", detail: `${form.message.length} characters from ${f.name}` },
    { title: "Pulled the details", detail: <>{bits.join("; ")}<br />Need: {f.need}</> },
    { title: `Scored ${x.score} of 100`, detail: <ul className="list-disc pl-5">{x.scoreReasons.map((s) => <li key={s}>{s}</li>)}</ul> },
    { title: `Labeled ${x.label}`, aside: `${Math.round(x.confidence * 100)}% sure` },
    {
      title: "Drafted a reply",
      aside: "never sent",
      detail: (
        <div className="mt-1 rounded border bg-background p-3 text-[13px] text-foreground">
          <p className="font-semibold">{x.followUpDraft.subject}</p>
          <p className="mt-1 whitespace-pre-line">{x.followUpDraft.body}</p>
        </div>
      ),
    },
    {
      title: r.route === "review" ? "Sent to the review queue" : "Saved to the CRM",
      detail: r.duplicate ? "This email was already in your CRM for this session, so no new record was made." : r.reviewReasons.length ? r.reviewReasons.join("; ") : undefined,
    },
  ];
}

export function LeadDemo({ samples }: { samples: LeadSample[] }) {
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<ApiReply | null>(null);
  const [runs, setRuns] = useState(0);

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setReply(null);
    try {
      const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim() !== ""));
      const res = await fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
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
      <form onSubmit={run} className="space-y-4 lg:col-span-5" aria-describedby="lead-help">
        <div className="space-y-2">
          <Label htmlFor="sample">Start from a sample</Label>
          <select
            id="sample"
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-[15px]"
            defaultValue=""
            onChange={(e) => {
              const s = samples.find((x) => x.id === e.target.value);
              if (s) setForm({ ...empty, ...s.input });
            }}
          >
            <option value="" disabled>Pick a sample lead…</option>
            {samples.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <p id="lead-help" className="text-[13px] text-muted-foreground">Or write your own below. What you type stays in your browser session and is deleted tonight.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="name">Name</Label><Input id="name" required maxLength={200} value={form.name} onChange={set("name")} /></div>
          <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" required maxLength={320} value={form.email} onChange={set("email")} /></div>
          <div className="space-y-1.5"><Label htmlFor="company">Company</Label><Input id="company" maxLength={200} value={form.company} onChange={set("company")} /></div>
          <div className="space-y-1.5"><Label htmlFor="budget">Budget</Label><Input id="budget" maxLength={200} value={form.budget} onChange={set("budget")} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="timeline">Timeline</Label><Input id="timeline" maxLength={200} value={form.timeline} onChange={set("timeline")} /></div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="message">Message</Label>
          <Textarea id="message" required maxLength={3000} rows={6} value={form.message} onChange={set("message")} />
          <p className="text-right text-[13px] text-muted-foreground">{form.message.length} / 3,000</p>
        </div>
        <Button type="submit" disabled={busy} className="h-10 px-5 text-[15px]">{busy ? "Running…" : "Run the lead through"}</Button>
      </form>

      <div className="lg:col-span-7">
        {busy ? <p className="rounded-md border bg-card p-5 text-[15px] text-muted-foreground">Claude is reading the lead. This takes about 5 seconds.</p> : null}
        {!busy && !reply ? (
          <div className="rounded-md border border-dashed p-5 text-[15px] text-muted-foreground">
            The routing slip appears here: what the AI pulled out, how it scored the lead and why, the drafted reply, and whether it went to the CRM or to a person.
          </div>
        ) : null}
        {reply?.status === "invalid" ? (
          <div role="alert" className="rounded-md border border-stamp-review/40 bg-card p-5 text-[15px]">
            <p className="font-semibold text-stamp-review">Fix these and run it again:</p>
            <ul className="mt-2 list-disc pl-5">{reply.errors.map((e) => <li key={e}>{e}</li>)}</ul>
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
            stations={stationsFor(reply, form)}
            stamp={reply.route === "review" ? "review" : "filed"}
            footer={<>Claude Haiku 5.5, {(reply.meta.ms / 1000).toFixed(1)} s, ${reply.meta.costUsd.toFixed(5)} in AI cost</>}
          />
        ) : null}
      </div>
    </div>
  );
}
