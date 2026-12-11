import { loadScores } from "@/lib/results";

const pct = (x: number) => `${Number((x * 100).toFixed(1))}%`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** One-sentence measured score for a demo, or a plain note that it hasn't been scored yet. */
export function ScoreLine({ demo }: { demo: "lead" | "triage" }) {
  if (demo === "lead") {
    const f = loadScores("lead", "code");
    if (!f) return <p className="text-[15px] text-muted-foreground">Not scored yet.</p>;
    return (
      <p className="text-[15px] text-muted-foreground">
          Labeled {pct(f.scores.labelAcc)} of {f.scores.n} test leads correctly, about ${f.scores.avgCostUsd.toFixed(4)} each. Scored {day(f.ranAt)}.
      </p>
    );
  }
  const f = loadScores("triage", "code");
  if (!f) return <p className="text-[15px] text-muted-foreground">Not scored yet.</p>;
  return (
    <p className="text-[15px] text-muted-foreground">
      Sorted {pct(f.scores.typeAcc)} of {f.scores.n} test emails correctly and caught {pct(f.scores.mathCatch)} of invoices whose numbers don't add up. Scored {day(f.ranAt)}.
    </p>
  );
}
