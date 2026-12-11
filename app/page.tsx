import Link from "next/link";
import { ScoreLine } from "@/components/score-line";
import { RunLog } from "@/components/run-log";
import { REPO_URL } from "@/components/site-nav";

export const dynamic = "force-dynamic";

const demos = [
  {
    href: "/lead",
    title: "Lead intake",
    body: "A new inquiry comes in from a website form. The AI pulls out the details, scores the lead against a written rubric, drafts a reply and saves it to the CRM. Big or uncertain leads go to a person first.",
    demo: "lead" as const,
  },
  {
    href: "/triage",
    title: "Inbox triage",
    body: "An email arrives, maybe with an invoice or receipt attached. The AI sorts it, pulls out the vendor, amount and due date, checks that the numbers add up, and files it. Anything doubtful goes to a person.",
    demo: "triage" as const,
  },
];

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="max-w-3xl space-y-3 pt-4">
        <h1 className="text-[30px] font-extrabold leading-tight tracking-tight sm:text-[44px]">
          Two AI office automations you can try right now
        </h1>
        <p className="text-[17px] leading-relaxed text-muted-foreground">
          Each one is built twice, once in code and once in n8n, and tested against 40 labeled examples. Run a sample or type your own and you&apos;ll see every step the AI took, what it cost, and where the result went.
        </p>
      </section>

      <section aria-label="Demos" className="grid gap-8 md:grid-cols-2">
        {demos.map((d) => (
          <div key={d.href} className="space-y-3 border-t-2 border-foreground pt-4">
            <h2 className="text-[22px] font-extrabold tracking-tight">{d.title}</h2>
            <p className="text-[15px] leading-relaxed">{d.body}</p>
            <ScoreLine demo={d.demo} />
            <Link href={d.href} className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-[15px] font-semibold text-primary-foreground hover:bg-primary/90">
              Try {d.title.toLowerCase()}
            </Link>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-[22px] font-extrabold tracking-tight">Run log</h2>
        <p className="text-[15px] text-muted-foreground">Every run is logged with its result, time and AI cost. Failed runs show here too, with the error.</p>
        <RunLog />
      </section>

      <section className="max-w-3xl space-y-2 text-[15px]">
        <h2 className="text-[22px] font-extrabold tracking-tight">How it's built</h2>
        <p className="leading-relaxed">
          Next.js and the Vercel AI SDK, Claude Haiku through Vercel AI Gateway, and Supabase. The same prompts run in two n8n workflows you can import. The <Link href="/results" className="text-primary hover:underline">test results</Link> page shows how each version scores, and the <a href={REPO_URL} className="text-primary hover:underline">code is on GitHub</a>.
        </p>
      </section>
    </div>
  );
}
