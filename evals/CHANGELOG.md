# Test-set and prompt changes

Every change to a prompt or a label after a scored run is recorded here, with the scores before and after.

## 2026-12-11

**First run (Claude Haiku 5.5):** lead labels 80.0%, triage types 100%, triage fields 96.0%, triage review recall 75.0%.

- **Lead prompt, rubric limits added.** The model followed the original rubric exactly, but the rubric itself disagreed with the intended labels: a named business with a specific need and no budget scored 35 (cold) instead of warm, and a lead with a $1,000 budget scored 75 (hot). Added a floor of 40 for genuine, specific inquiries from named businesses, a cap of 69 when the budget is under $1,500 or the timeline is vague or more than 3 months off, and a cap of 39 for vague or off-topic requests. Labels unchanged.
- **Triage prompt, currency.** The PDFs print "$" but not "USD", and the prompt said to fill only what is printed, so currency came back empty. Now: a $ amount with no other currency shown is USD.
- **Triage prompt, receipt numbers.** "invoiceNumber" now says "invoice or receipt number".
- **Label fix, tri-22.** It was marked "should be reviewed", but it is a clear quote request and no routing rule in the design sends a clear quote request to review. Corrected to not needing review. This is the only label changed.

**Second run:** lead labels 92.5%, 2 failed runs, lead review recall 77.8%. Triage: types 100%, fields 100%, bad math caught 100%, review recall 100%.

- **Lead schema, score reasons.** Both failed runs gave six score reasons (the new limits add one) and the schema allowed five. Raised the limit to eight.
- **Added "share sent to review" to both reports**, so review recall can't be raised just by sending everything to a person.

**Third run:** lead labels 97.5%, review recall 100%, but 72.5% of leads went to review. Two routing rules were the cause:

- **Removed a short-lived "borderline score" rule** (within 3 points of 40 or 70). The new score limits put many leads exactly on 40 and 69 by design, so the rule flagged most of them.
- **"High-value" now means a hot lead with a stated budget of $5,000 or more,** not a score of 85 or more. Hot leads mostly score 98–100, so the old rule sent every hot lead to review.

**Fourth run (published):** lead labels 97.5%, score bands 97.5%, fields 100%, review recall 88.9% with 30% of leads sent to review, 0 failures, about $0.0006 per lead. Triage unchanged from the second run.
