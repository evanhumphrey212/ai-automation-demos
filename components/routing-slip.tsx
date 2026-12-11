"use client";

export type Station = { title: string; detail?: React.ReactNode; aside?: string };

/** The routing slip: stations in order, then the stamp. Stations animate in once per run. */
export function RoutingSlip({
  stations,
  stamp,
  footer,
  runKey,
}: {
  stations: Station[];
  stamp: "filed" | "review" | null;
  footer?: React.ReactNode;
  runKey: string | number;
}) {
  return (
    <section aria-label="Routing slip" aria-live="polite" className="rounded-md border bg-card p-5 shadow-[0_1px_0_rgba(23,32,51,0.04)]">
      <h2 className="mb-4 text-[17px] font-extrabold tracking-tight">Routing slip</h2>
      <ol key={runKey} className="relative space-y-4 border-l-2 border-border pl-5">
        {stations.map((s, i) => (
          <li key={s.title} className="station relative" style={{ animationDelay: `${i * 90}ms` }}>
            <span aria-hidden className="absolute -left-[27px] top-1.5 size-3 rounded-full border-2 border-card bg-foreground" />
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h3 className="text-[15px] font-semibold">{s.title}</h3>
              {s.aside ? <span className="text-[13px] text-muted-foreground">{s.aside}</span> : null}
            </div>
            {s.detail ? <div className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{s.detail}</div> : null}
          </li>
        ))}
      </ol>
      {stamp ? (
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div
            className={`stamp inline-block rounded-sm border-[3px] px-4 py-1.5 text-[22px] font-extrabold uppercase tracking-wider ${stamp === "filed" ? "border-stamp-filed text-stamp-filed" : "border-stamp-review text-stamp-review"}`}
            style={{ animationDelay: `${stations.length * 90 + 120}ms` }}
          >
            {stamp === "filed" ? "Filed" : "To review"}
          </div>
          {footer ? <div className="text-[13px] text-muted-foreground">{footer}</div> : null}
        </div>
      ) : null}
    </section>
  );
}
