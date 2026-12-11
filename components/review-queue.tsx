"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ReviewRow } from "@/lib/db";

const LABELS = ["hot", "warm", "cold", "spam"];
const TYPES = ["invoice", "receipt", "quote_request", "support_request", "spam", "other"];

function summary(r: ReviewRow) {
  const input = (r.input ?? {}) as Record<string, string | null>;
  const res = (r.result ?? {}) as Record<string, unknown>;
  if (r.demo === "lead") {
    return { title: `${input.name ?? "Lead"}${input.company ? `, ${input.company}` : ""}`, line: `Labeled ${String(res.label ?? "?")}, scored ${String(res.score ?? "?")} of 100`, current: String(res.label ?? ""), options: LABELS };
  }
  return { title: input.subject || "(no subject)", line: `Sorted as ${String(res.type ?? "?").replace("_", " ")} from ${input.from ?? "unknown sender"}`, current: String(res.type ?? ""), options: TYPES };
}

export function ReviewQueue({ rows }: { rows: ReviewRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(id: number, action: "approved" | "corrected", correction?: Record<string, string>) {
    setBusy(id);
    setError(null);
    const res = await fetch("/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, action, correction }) });
    if (!res.ok) setError(((await res.json()) as { error?: string }).error ?? "That didn't save. Try again.");
    setBusy(null);
    router.refresh();
  }

  if (!rows.length) return <p className="text-[15px] text-muted-foreground">Nothing is waiting for review.</p>;

  return (
    <div className="space-y-3">
      {error ? <p role="alert" className="text-[15px] font-semibold text-stamp-review">{error}</p> : null}
      <ul className="divide-y rounded-md border bg-card">
        {rows.map((r) => {
          const s = summary(r);
          const resolved = r.status !== "open";
          return (
            <li key={r.id} className="grid gap-3 p-4 md:grid-cols-[1fr_auto] md:items-center">
              <div className="space-y-1">
                <p className="text-[15px] font-semibold">
                  {s.title}
                  <span className="ml-2 text-[13px] font-normal text-muted-foreground">{r.demo === "lead" ? "Lead intake" : "Inbox triage"}{r.seed ? ", example" : ""}</span>
                </p>
                <p className="text-[15px] text-muted-foreground">{s.line}</p>
                <p className="text-[13px] text-stamp-review">Why it's here: {r.reasons.join("; ")}</p>
                {resolved ? (
                  <p className="text-[13px] text-stamp-filed">
                    {r.status === "approved" ? "Approved as is." : `Corrected to ${String((r.correction ?? {})[r.demo === "lead" ? "label" : "type"] ?? "").replace("_", " ")}.`}
                  </p>
                ) : null}
              </div>
              {r.seed ? (
                <p className="text-[13px] text-muted-foreground md:max-w-48">Example item, read-only. Run a demo to get items of your own.</p>
              ) : resolved ? null : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" disabled={busy === r.id} onClick={() => act(r.id, "approved")}>Approve</Button>
                  <label className="sr-only" htmlFor={`fix-${r.id}`}>Correct to</label>
                  <select
                    id={`fix-${r.id}`}
                    className="h-8 rounded-md border border-input bg-card px-2 text-[13px]"
                    defaultValue=""
                    disabled={busy === r.id}
                    onChange={(e) => e.target.value && act(r.id, "corrected", { [r.demo === "lead" ? "label" : "type"]: e.target.value })}
                  >
                    <option value="" disabled>Correct to…</option>
                    {s.options.filter((o) => o !== s.current).map((o) => <option key={o} value={o}>{o.replace("_", " ")}</option>)}
                  </select>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
