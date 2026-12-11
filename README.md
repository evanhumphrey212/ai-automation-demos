# AI office automation demos

Two AI automations for a small services business, each built twice (once in code, once in n8n) and scored against 40 labeled examples.

- **Lead intake:** a website inquiry comes in. Claude pulls out the details, scores the lead against a written rubric, drafts a reply and saves it to the CRM. Uncertain leads and big-budget leads go to a person first.
- **Inbox triage:** an email arrives, maybe with an invoice or receipt PDF. Claude sorts it into one of six types and pulls out the vendor, amount, due date and invoice number. Code then checks that the numbers add up, and the email is filed. Doubtful emails, bad math and invoices with no amount go to a person.

**Try it:** [live demo](https://ai-automation-demos-puce.vercel.app). **Watch it:** [video walkthroughs](#video-walkthroughs) (coming soon).

Demo Co and every lead, email and invoice in this repo are fictional.

## Scores

<!-- scores:start -->
| Measure (40 labeled examples per demo) | Coded version | n8n version |
| --- | --- | --- |
| Lead labels correct (hot, warm, cold, spam) | 97.5% | 97.5% |
| Lead score in the right band | 97.5% | 97.5% |
| Lead email, company and budget correct | 100% | 100% |
| Leads that needed a person and got one | 88.9% | 88.9% |
| Leads sent to a person | 30% | 35% |
| Emails sorted into the right type (6 types) | 100% | 100% |
| Invoice vendor, amount, currency, due date, number correct | 100% | 100% |
| Invoices with bad math caught | 100% | 100% |
| Emails that needed a person and got one | 100% | 100% |
| Failed runs (leads / emails) | 0 of 40 / 0 of 40 | 0 of 40 / 0 of 40 |
| AI cost per lead / per email | $0.0006 / $0.0003 | $0.0006 / $0.0003 |
| Time per lead / per email | 4.6 s / 1.6 s | 4.9 s / 2.2 s |

Model: Claude Haiku 5.5 through Vercel AI Gateway. Last scored 2026-12-11. Full results: [evals/results](evals/results), changes: [evals/CHANGELOG.md](evals/CHANGELOG.md).
<!-- scores:end -->

The test sets are in [evals/data](evals/data). They include spam, duplicates, invoices with planted math errors, and messages that try to talk the AI into a different answer. Every prompt or label change made after a scored run is logged with before-and-after numbers in [evals/CHANGELOG.md](evals/CHANGELOG.md).

## How it works

```mermaid
flowchart LR
  A[Web form or email] --> B[Validate input]
  B --> C{Seen before?}
  C -- yes --> D[Return existing record]
  C -- no --> E[Claude Haiku 5.5<br/>strict JSON schema, 2 tries]
  E --> F[Rules in code<br/>confidence, budget, math check]
  F -- sure --> G[CRM / filed]
  F -- not sure --> H[Review queue]
  G --> I[Draft reply, never sent]
  H --> I
  E -- failed twice --> H
```

**What makes it reliable:**
- **The AI's answer must match a schema.** Every answer is checked against a strict JSON schema. A malformed answer is retried once. If it fails again, the item goes to a person, not to the CRM.
- **Rules live in code, not in the prompt.** Routing to review, the "high-value lead" rule and the invoice math check are plain code ([lib/pipelines](lib/pipelines)), so they are testable and always applied.
- **Duplicates don't create a second record.** In the coded version this is per session; in n8n it's per email address or message hash.
- **Visitor text can't change the instructions.** Anything a visitor types is fenced inside `<lead>` or `<email>` tags, and the prompt says to treat it as data. The test sets include injection attempts.
- **Every run is logged.** The log records the result, time and AI cost, and failed runs show on the home page.
- **The live site has hard limits.** Each visitor gets 10 runs per 10 minutes (20 per IP address), and the whole site gets 100 runs a day. Running the same lead or email again returns the saved result without a new AI call. PDFs must be text PDFs, 2 MB or smaller, up to 5 pages, and they're read in memory, never stored. Visitor data is deleted nightly.

## What's in the repo

| Path | What it is |
| --- | --- |
| `prompts/` | The two system prompts, used by both the coded and n8n versions |
| `lib/pipelines/` | Lead and triage pipelines: AI call, retries, routing rules, math check, cost |
| `lib/handlers/` | API logic for the live site (validation, limits, dedupe, review queue) |
| `app/` | Next.js site: home, the two demos, review queue, test results |
| `evals/` | Labeled test sets, PDF generator, test runner, scoring, results |
| `n8n/` | Importable n8n workflows, plus the generators that build them from `prompts/` |
| `supabase/` | Database migration and seed data |
| `tests/` | Unit tests; database tests run against a real Postgres |

## Run it locally

```bash
npm install
cp .env.example .env.local   # add AI_GATEWAY_API_KEY, SUPABASE_URL, SUPABASE_SECRET_KEY, CRON_SECRET
npm test                     # unit tests and real-Postgres database tests
npm run eval -- lead         # score the coded lead pipeline (about 2 cents)
npm run eval -- triage
npm run dev
```

To score the n8n versions: `npm run eval -- lead --target n8n --webhook <your n8n webhook URL>`.

## Use the n8n workflows

See [n8n/README.md](n8n/README.md). In short: import `setup.json` and run it once to create the spreadsheets and Drive folder. Then import `lead-intake.json` and `doc-triage.json`, connect your Google and AI Gateway credentials, and replace the `YOUR_..._ID` placeholders with the IDs the setup run printed.

## Video walkthroughs

Two short videos, about 2–3 minutes each (links added when recorded). Scripts are in [docs/video-scripts.md](docs/video-scripts.md).

## Known limits

- **Small test sets.** 40 examples per demo catches real problems, but one wrong answer moves a score by 2.5 points. The examples were written for this demo, not taken from a real business.
- **Some run-to-run variation.** Claude Haiku 5.5 doesn't support a temperature setting, so answers can vary between runs. In live runs, one $6,000 lead was sometimes labeled warm instead of hot, so it skipped review.
- **Text PDFs only.** Scanned PDFs get a clear message instead of a guess; there is no OCR.
- **Slightly different PDF readers.** The n8n version reads PDFs with n8n's own extractor, so its text can differ slightly from the coded version's.
- **Demo-grade inbox handling.** The n8n triage workflow takes email through a webhook. A Gmail-watching trigger that posts to the same webhook is a small addition.

## Stack

Next.js 16, Vercel AI SDK, Vercel AI Gateway (Claude Haiku 5.5), Supabase Postgres, shadcn/ui, Tailwind, Vitest, n8n Cloud, Google Sheets, Gmail drafts, Google Drive.
