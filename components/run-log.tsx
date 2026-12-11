import { getDb, type RunRow } from "@/lib/db";
import { getSessionId } from "@/lib/session";

const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const demoName = { lead: "Lead intake", triage: "Inbox triage" } as const;

const failureText: Record<string, string> = {
  quota: "out of AI credit",
  timeout: "the AI took too long",
  bad_reply: "the AI reply didn't fit the format",
  provider: "the AI service returned an error",
};

export async function RunLog() {
  let rows: RunRow[] = [];
  try {
    rows = await getDb().listRecentRuns(await getSessionId(), 10);
  } catch {
    return <p className="text-[15px] text-muted-foreground">The run log is unavailable right now.</p>;
  }
  if (!rows.length) return <p className="text-[15px] text-muted-foreground">No runs yet. Try one of the demos above and it will show up here.</p>;
  return (
    <table className="w-full text-left text-[15px]">
      <thead className="text-[13px] text-muted-foreground">
        <tr className="border-b">
          <th className="py-2 pr-4 font-semibold">When</th>
          <th className="py-2 pr-4 font-semibold">Demo</th>
          <th className="py-2 pr-4 font-semibold">Result</th>
          <th className="py-2 pr-4 text-right font-semibold">Time</th>
          <th className="py-2 text-right font-semibold">AI cost</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="border-b last:border-0">
            <td className="py-2 pr-4 text-muted-foreground">{when(r.created_at)}</td>
            <td className="py-2 pr-4">{demoName[r.demo]}{r.session_id === null ? <span className="text-muted-foreground"> (example)</span> : null}</td>
            <td className="py-2 pr-4">
              {r.status === "failed" ? (
                <span role="alert" className="font-semibold text-stamp-review">Failed: {failureText[r.error ?? ""] ?? "the AI step failed"}</span>
              ) : r.route === "review" ? (
                <span className="text-stamp-review">Sent to review</span>
              ) : (
                <span className="text-stamp-filed">{r.route === "crm" ? "Saved to CRM" : "Filed"}</span>
              )}
            </td>
            <td className="py-2 pr-4 text-right">{(r.ms / 1000).toFixed(1)} s</td>
            <td className="py-2 text-right">${Number(r.cost_usd).toFixed(5)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
