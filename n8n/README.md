# n8n workflows

The same two automations as the coded version, using the same prompts, schema, model and routing rules. The workflow files are generated from `prompts/` and `lib/` by the scripts in `build/`, so the two versions can't drift apart.

| File | What it does |
| --- | --- |
| `setup.json` | Run once. Creates the "Demo Co CRM" spreadsheet (Leads and Review tabs), the "Demo Co Inbox Log" spreadsheet (Filed and Review tabs), both with header rows, and a Drive folder for filed PDFs. |
| `lead-intake.json` | `POST /webhook/lead-intake`: validate, skip duplicates, ask Claude, route to the Leads or Review tab, save a Gmail draft (never sent), reply with the result. |
| `doc-triage.json` | `POST /webhook/doc-triage`: validate the email and PDF, extract the PDF text, skip duplicates, ask Claude, check the math, save the PDF to Drive, log it to Filed or Review, save a Gmail draft for support and quote requests, reply with the result. |

## Set up

1. **Create four credentials in n8n:**
   - Google Sheets OAuth2
   - Gmail OAuth2
   - Google Drive OAuth2
   - Header Auth, named `AI Gateway`, with header name `Authorization` and value `Bearer <your AI Gateway key>`

   Use a test Google account, not your real inbox.
2. **Import `setup.json`,** attach the Google credentials, and run it once. Copy the two spreadsheet IDs and the folder ID from its output.
3. **Import `lead-intake.json` and `doc-triage.json`.** Attach the credentials, and replace `YOUR_CRM_SPREADSHEET_ID`, `YOUR_INBOX_LOG_SPREADSHEET_ID` and `YOUR_DRIVE_FOLDER_ID` with your IDs.
4. **Publish both workflows** and send a test request:

```bash
curl -X POST https://<your-n8n>/webhook/lead-intake -H 'content-type: application/json' \
  -d '{"name":"Dana Ortiz","email":"dana@example.com","message":"We need appointment reminders","budget":"$6,000"}'
```

PDFs go to the triage webhook as base64 in `attachmentBase64`, with the file name in `attachmentName`.

**Protect the webhooks before you leave them published.** As exported, anyone who finds the URL can call them, and each call spends your AI credit and n8n executions. In each Webhook node, set Authentication to Header Auth and send that header from your form or app.

## Rebuild after changing a prompt

Copy `n8n/build/ids.example.json` to `n8n/build/ids.local.json` and fill in your n8n credential IDs and Google IDs. That file is git-ignored; without it the generated code carries the `YOUR_*` placeholders.

```bash
mkdir -p n8n/build/out
npx tsx n8n/build/lead-intake.ts > n8n/build/out/lead-intake.sdk.js
npx tsx n8n/build/doc-triage.ts > n8n/build/out/doc-triage.sdk.js
node scripts/export-n8n.cjs n8n/build/out/lead-intake.sdk.js n8n/lead-intake.json n8n/build/out/doc-triage.sdk.js n8n/doc-triage.json n8n/build/setup.sdk.js n8n/setup.json
```

The `.sdk.js` files are n8n Workflow SDK code. The export step turns them into importable JSON, removing credential IDs and replacing the spreadsheet and folder IDs with placeholders.
