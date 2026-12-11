import { ReviewQueue } from "@/components/review-queue";
import { getDb, type ReviewRow } from "@/lib/db";
import { getSessionId } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review queue · AI office automation demos" };

export default async function ReviewPage() {
  let rows: ReviewRow[] = [];
  let failed = false;
  try {
    rows = await getDb().listReview(await getSessionId());
  } catch {
    failed = true;
  }
  return (
    <div className="max-w-4xl space-y-6">
      <section className="space-y-2 pt-4">
        <h1 className="text-[30px] font-extrabold leading-tight tracking-tight">Review queue</h1>
        <p className="text-[17px] leading-relaxed text-muted-foreground">
          Anything the AI isn&apos;t sure about, big-budget leads, and invoices whose numbers don&apos;t add up wait here for a person. Approve the AI&apos;s answer or correct it. Your own items come from the demos you run; the examples are shared and read-only.
        </p>
      </section>
      {failed ? <p role="alert" className="text-[15px] text-stamp-review">The review queue is unavailable right now. Try again in a minute.</p> : <ReviewQueue rows={rows} />}
    </div>
  );
}
