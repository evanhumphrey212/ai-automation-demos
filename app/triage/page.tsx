import { TriageDemo } from "@/components/triage-demo";
import { ScoreLine } from "@/components/score-line";
import { triageSamples } from "@/lib/samples";

export const metadata = { title: "Inbox triage · AI office automation demos" };

export default function TriagePage() {
  return (
    <div className="space-y-8">
      <section className="max-w-3xl space-y-2 pt-4">
        <h1 className="text-[30px] font-extrabold leading-tight tracking-tight">Inbox triage</h1>
        <p className="text-[17px] leading-relaxed text-muted-foreground">
          An email arrives at the shared inbox, maybe with an invoice or receipt attached. Claude sorts it, pulls out the vendor, amount, due date and invoice number, and the code checks that the numbers add up. Doubtful emails, bad math and invoices with no amount go to a person.
        </p>
        <ScoreLine demo="triage" />
      </section>
      <TriageDemo samples={triageSamples()} />
    </div>
  );
}
