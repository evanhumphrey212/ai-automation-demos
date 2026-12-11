import { LeadDemo } from "@/components/lead-demo";
import { ScoreLine } from "@/components/score-line";
import { leadSamples } from "@/lib/samples";

export const metadata = { title: "Lead intake · AI office automation demos" };

export default function LeadPage() {
  return (
    <div className="space-y-8">
      <section className="max-w-3xl space-y-2 pt-4">
        <h1 className="text-[30px] font-extrabold leading-tight tracking-tight">Lead intake</h1>
        <p className="text-[17px] leading-relaxed text-muted-foreground">
          A new inquiry comes in from a website form. Claude pulls out the details, scores the lead against a written rubric, drafts a reply and saves it to the CRM. Leads it isn&apos;t sure about, and hot leads with a budget of $5,000 or more, go to a person first.
        </p>
        <ScoreLine demo="lead" />
      </section>
      <LeadDemo samples={leadSamples()} />
    </div>
  );
}
