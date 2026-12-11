# Portfolio demos: design

Date: 2026-12-10. Status: draft for Evan's approval.

## Intent and why

Two portfolio demos that prove Evan can ship reliable AI automations for small businesses. They support the cash track: Upwork proposals for AI integration, n8n and Claude work, and contract AI-automation roles. A buyer or recruiter should be able to click a link, try the demo, see that it works and how accurate it is, and reach the code and a short video in under five minutes.

The demos are industry-neutral on purpose, because the build-track industry isn't chosen yet. The sample business is a fictional "Demo Co," a small services company.

## What success looks like

- A live link anyone can try without signing up.
- A README that shows a measured accuracy score on a labeled test set, the cost and speed per run, and an architecture diagram.
- The same two automations built in n8n, as importable workflow files plus a video, because many job posts ask for n8n by name.
- Evan can explain every part of it on a call.

## Goals

1. **Demo 1, lead intake:** a new lead comes in from a web form. AI pulls out the key fields, scores fit from 0 to 100 against a written rubric, labels it hot, warm, cold or spam, drafts a follow-up email, and saves everything to a CRM table. Low-confidence or high-value leads go to a human review queue.
2. **Demo 2, inbox and document triage:** an email comes in, with or without a PDF attached. AI sorts it into invoice, receipt, quote request, support request, spam or other, and pulls out the fields for that type (vendor, amount, due date, invoice number and so on). It checks the numbers add up, files the result, and sends anything uncertain to the review queue. Support requests also get a drafted reply.
3. **Measured accuracy:** each demo has a labeled test set of about 40 items. A single command runs the set through the real pipeline and writes a results table. The README shows the score.
4. **Reliability visible in the product:** duplicate protection, retries, error alerts, and a log of every run with its cost and time.

## Non-goals

- User accounts, multiple customers or billing. This is a demo, not a SaaS product.
- HubSpot for now. HubSpot sign-up failed tonight; the CRM is a Supabase table in the coded version and a Google Sheet in the n8n version. HubSpot can be added later as a third output.
- Voice, phone or SMS.
- A specific industry.

## Anti-goals (would count as failure even if it works)

- Looking like a copied tutorial: a plain form and a spinner with no visible reasoning, confidence or review step.
- The live site sending real emails or writing to anyone's real inbox. Drafts only, shown on screen.
- Surprise bills. Hard caps on usage, free tiers only.
- Claims we can't back up, such as invented clients or testimonials, or an accuracy number that wasn't measured.

## Constraints

- **Free tiers only:**
  - Vercel Hobby hosts the site.
  - Supabase free tier holds the database and file storage.
  - AI calls go through Vercel AI Gateway, which gives $5 of free credit a month. The model is Claude Haiku 5.5 at $0.10 per million input tokens and $0.50 per million output tokens, so a full 40-item test run should cost about one or two cents.
  - If Haiku 5.5 turns out not to qualify for the free credit, I'll switch to the cheapest Claude model that does, and say so.
- **n8n Cloud is a 14-day trial** (Pro features, 1,000 executions), then about $24 a month. The n8n versions get built, exported and filmed inside the trial window. After that, the workflow files in the repo are the lasting proof, and anyone can import them into their own n8n.
- **No Docker or self-hosting needed.**
- **Real accounts:**
  - Gmail, Google Sheets and Google Drive are used only in the n8n version, with Evan's accounts and the fictional sample data.
  - The live site uses Supabase only.

## Approaches considered

| Approach | Trade-off |
| --- | --- |
| **A. One web app with both demos, plus an `n8n/` folder of workflows (picked)** | One live link, one repo, one deployment to maintain. Shared parts (review queue, run log, test runner) get built once. A buyer sees both skills in one place. |
| B. Two separate repos and apps | Each one is easier to point to alone, but it doubles setup and deploys, and the shared parts get built twice. |
| C. n8n only, with a static page in front | Fastest to build, but there's no live clickable demo once the trial ends, and it doesn't show coding skill. |

**My call: A.** It gives the most proof for the least upkeep, and it matches what you asked for (both stacks, a repo, a video and a live site).

## What gets built

### Repo: `ai-automation-demos` (public on GitHub, under Evan's account)

```
app/                 Next.js app (both demos, review queue, run log, results page)
lib/pipelines/       lead-intake and doc-triage pipeline code (shared by app and test runner)
evals/               labeled test sets, runner script, latest results
n8n/                 exported workflow JSON for both demos + setup notes
supabase/            database migrations
docs/                diagrams, design and plan
README.md
```

### Coded version (live)

- **Stack:**
  - Next.js with the App Router and the Vercel AI SDK (structured output checked against a schema).
  - Vercel AI Gateway, Supabase (Postgres and Storage), and shadcn/ui components on Tailwind.
- **Pages:**
  1. **Home:** what this is, the two demos, accuracy scores, and links to the code and videos.
  2. **Lead demo:** pick one of about eight sample leads or type your own. The page shows each step as it runs (fields pulled, score with reasons, label, confidence, drafted email, where it was saved) with time and cost.
  3. **Triage demo:** pick a sample email or PDF, or paste one. The page shows the type, the fields pulled, the number checks, where it was filed, and the drafted reply when there is one.
  4. **Review queue:** the items the AI wasn't sure about. A visitor can approve or correct an item, which shows the human-in-the-loop step. Visitor changes are reset nightly.
  5. **Results:** the test-set accuracy table for both demos, broken down by category, plus the confusion cases, cost per item and time per item.
- **Reliability:**
  - **Duplicate protection:** an email address for leads, a message ID or file hash for triage.
  - **Retries:** with backoff on AI and database calls.
  - **Validation:** every AI answer is checked against a schema and retried once if it doesn't fit.
  - **Run log:** every run is logged with its status, time and cost.
  - **Error alerts:** a failed run shows up in the run log as an alert on the home page.
- **Abuse limits:**
  - Per-visitor rate limit.
  - Daily cap on total AI calls, after which the site shows a "demo limit reached" message with the video instead.
  - Input length cap and PDF size and page cap.
  - No email is ever sent.
- **Look:** clean dashboard style built on shadcn/ui, using the shadcn-admin template for layout patterns. The frontend-design and oil-ui skills guide the visual direction. The visible pipeline steps are the centerpiece.

### n8n version (on the n8n Cloud trial)

- **Lead intake:** webhook or Google Form → validation → duplicate check in the Sheet → AI step → append to the "CRM" Google Sheet → Gmail draft for the follow-up → error workflow sends an alert email.
- **Triage:** a Gmail label or a test inbox → AI classify and extract → numbers check → row in a Sheet → attachment saved to a Drive folder by type → uncertain items go to a "Review" tab → Gmail draft reply for support requests.
- **Same AI:** the n8n versions use the same prompts and model through AI Gateway, so their accuracy is comparable.
- **Exports:** workflows go into `n8n/` with credentials removed.

### Test sets and how accuracy is measured

- **Lead intake:** 40 synthetic leads, mixed on purpose: clear hot leads, vague ones, spam, duplicates, missing fields, and a few tricky edge cases. Each is labeled with the correct category, the correct score band (0–39, 40–69, 70–100) and the key fields.
  - Measured: category accuracy, score-band accuracy, field extraction exact-match rate, and the share of uncertain items correctly sent to review.
- **Triage:** 40 synthetic emails, about 15 of them with generated PDF invoices or receipts, including a few with deliberate arithmetic errors. Each is labeled with the correct type and fields.
  - Measured: type accuracy, field exact-match rate, the share of bad-math documents caught, and the review routing rate.
- **Labels:** I write the test data and labels. Evan reviews them before we publish scores, so the numbers are honest.
- **Runner:** one command runs either set through the same pipeline code the site uses and writes `evals/results/*.json` and a markdown table for the README.

### Videos (two, 2–3 minutes each)

- **Script:** a short script for each covers the business problem, a live run, the review queue, the accuracy table, and the n8n version side by side.
- **Recording:** Evan records on his Mac with Cap (free) or the built-in macOS screen recorder.
- **Hosting:** videos go on YouTube as unlisted, or into the repo as a link.

## Decided by Evan

- Demos: lead → CRM with AI follow-up, and email/document triage.
- Stack: both n8n and custom code.
- Deliverables: GitHub repo with README, short video, live clickable demo site.
- Budget: free tiers only.

## Calls I made (correct any of these)

- One app and one repo (approach A).
- Supabase as the CRM for now, with HubSpot later.
- Claude Haiku 5.5 through Vercel AI Gateway, instead of a separate Anthropic key.
- Sample business is the fictional "Demo Co."
- About 40 test items per demo.
- n8n versions use Google Sheets, Gmail drafts and Drive.

- Live-site data: the seeded sample runs and example review items are shared and read-only. Anything a visitor types or pastes is stored against that visitor's browser session only, so no one sees another visitor's text. Duplicate protection applies within a session. Visitor rows are deleted nightly.
- n8n accuracy gets measured too: each test set goes through the n8n webhooks once, at the end. That's about 80–160 executions, well inside the trial's 1,000. The README shows both scores side by side.
- Order of work: shared prompts and test sets first, because both versions need them. Then the n8n workflows, while the trial runs. Then the coded app, which has no deadline.

## Left to the builder

- Exact prompts, the scoring rubric wording and the confidence thresholds, tuned against the test set.
- Component-level layout details.
- Retry counts and rate-limit numbers within the free-tier limits.

## Needs Evan's OK before it happens

- Creating a public GitHub repo under his account.
- Creating a Vercel AI Gateway key and a new Supabase project.
- Creating workflows and credentials in his n8n Cloud.
- Using his Gmail, Sheets and Drive for the n8n versions (drafts only, nothing sent).
