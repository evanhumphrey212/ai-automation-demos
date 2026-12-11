/**
 * Generates n8n Workflow SDK code for the inbox triage workflow from the same prompt file,
 * schema and rules the coded version uses.
 *
 *   npx tsx n8n/build/doc-triage.ts > n8n/build/out/doc-triage.sdk.js
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { triageResultSchema } from "@/lib/schemas/triage";
import { TRIAGE_RULES } from "@/lib/pipelines/triage";
import { DEFAULT_MODEL_ID } from "@/lib/ai";
import { CREDS, SHEETS } from "./ids";
import columns from "./columns.json";

const SYSTEM = readFileSync(path.join(process.cwd(), "prompts", "triage-system.md"), "utf8");
const schema = z.toJSONSchema(triageResultSchema, { target: "draft-7" }) as Record<string, unknown>;
delete schema.$schema;
const M = JSON.stringify(DEFAULT_MODEL_ID);

const prepareJs = `
const b = $json.body ?? $json;
const s = (v) => (typeof v === 'string' ? v.trim() : '');
const email = { from: s(b.from), subject: s(b.subject), body: s(b.body) };
const attachmentName = s(b.attachmentName) || 'attachment.pdf';
const errors = [];
if (!email.from) errors.push('from is required');
if (email.body.length > 6000) errors.push('body is too long');
const b64 = s(b.attachmentBase64);
let binary;
if (b64) {
  const bytes = Buffer.from(b64, 'base64');
  if (bytes.length > 2 * 1024 * 1024) errors.push('attachment is over 2 MB');
  else if (bytes.subarray(0, 4).toString('latin1') !== '%PDF') errors.push('attachment is not a PDF');
  else binary = { data: { data: b64, mimeType: 'application/pdf', fileName: attachmentName } };
}
let h = 2166136261;
for (const ch of [email.from, email.subject, email.body, b64.slice(0, 20000)].join('\\u0000')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
const out = { json: { valid: errors.length === 0, errors, email, attachmentName, hasPdf: !!binary, dedupeKey: 'fnv-' + h.toString(16), runTag: s(b.runTag) || 'live', startedAt: Date.now() } };
if (binary) out.binary = binary;
return out;
`;

const buildJs = `
const p = $('Validate And Prepare').item.json;
const pdfText = p.hasPdf ? String($('Extract PDF Text').isExecuted ? ($('Extract PDF Text').item.json.text ?? '') : '').trim() : '';
const strip = (tag, t) => t.replace(new RegExp('</?\\\\s*' + tag + '\\\\s*>', 'gi'), '');
const emailText = ['From: ' + p.email.from, 'Subject: ' + p.email.subject, '', p.email.body].join('\\n');
let user = '<email>\\n' + strip('email', emailText) + '\\n</email>';
if (pdfText) user += '\\nAttachment name: ' + p.attachmentName + '\\n<attachment>\\n' + strip('attachment', pdfText) + '\\n</attachment>';
const request = {
  model: ${M},
  temperature: 0,
  messages: [ { role: 'system', content: ${JSON.stringify(SYSTEM)} }, { role: 'user', content: user } ],
  response_format: { type: 'json_schema', json_schema: { name: 'triage_result', strict: true, schema: ${JSON.stringify(schema)} } },
};
return { json: { request }, binary: $('Validate And Prepare').item.binary };
`;

const parseJs = `
const p = $('Validate And Prepare').item.json;
let r;
let error;
try { r = JSON.parse($json.choices[0].message.content); } catch (e) { error = 'The model reply was not valid JSON'; }
const types = ['invoice', 'receipt', 'quote_request', 'support_request', 'spam', 'other'];
if (r && (!types.includes(r.type) || typeof r.confidence !== 'number' || !r.fields)) { error = 'The model reply did not match the schema'; r = undefined; }
const cents = (x) => Math.round(x * 100) / 100;
const off = (a, b) => Math.abs(cents(a - b)) > 0.01;
const usd = (x) => '$' + x.toFixed(2);
let mathCheck = null;
if (r) {
  const f = r.fields;
  const problems = [];
  let checked = 0;
  if (f.lineItemsTotal != null && f.subtotal != null) { checked++; if (off(f.lineItemsTotal, f.subtotal)) problems.push('Line items add up to ' + usd(f.lineItemsTotal) + ' but the subtotal says ' + usd(f.subtotal)); }
  if (f.subtotal != null && f.tax != null && f.amount != null) { checked++; if (off(f.subtotal + f.tax, f.amount)) problems.push('Subtotal plus tax is ' + usd(f.subtotal + f.tax) + ' but the total says ' + usd(f.amount)); }
  if (checked) mathCheck = problems.length ? { ok: false, detail: problems.join('; ') } : { ok: true, detail: 'Numbers add up' };
}
const reasons = [];
if (r) {
  if (r.confidence < ${TRIAGE_RULES.minConfidence}) reasons.push('Low confidence (' + r.confidence.toFixed(2) + ')');
  if (mathCheck && !mathCheck.ok) reasons.push("Numbers don't add up: " + mathCheck.detail);
  if ((r.type === 'invoice' || r.type === 'receipt') && r.fields.amount == null) reasons.push('No amount found on an invoice or receipt');
} else {
  reasons.push('The AI step failed; a person should handle this email');
}
const usage = $json.usage ?? {};
const status = r ? 'ok' : 'failed';
const route = !r || reasons.length ? 'review' : 'filed';
const response = {
  status, route, reviewReasons: reasons, result: r, mathCheck, duplicate: false, error,
  meta: { ms: Date.now() - p.startedAt, inputTokens: usage.prompt_tokens ?? 0, outputTokens: usage.completion_tokens ?? 0, costUsd: usage.cost ?? 0, attempts: 1, model: ${M} },
};
const f = r?.fields ?? {};
const row = {
  receivedAt: new Date().toISOString(), runTag: p.runTag, dedupeKey: p.dedupeKey, from: p.email.from, subject: p.email.subject,
  type: r?.type ?? 'failed', confidence: r?.confidence ?? '', vendor: f.vendor ?? '', amount: f.amount ?? '', currency: f.currency ?? '',
  dueDate: f.dueDate ?? '', invoiceNumber: f.invoiceNumber ?? '', mathCheck: mathCheck ? mathCheck.detail : '', reviewReasons: reasons.join('; '),
  summary: r?.summary ?? '', replyDraft: r?.replyDraft ? r.replyDraft.subject + ' | ' + r.replyDraft.body : '', driveFileUrl: '', costUsd: response.meta.costUsd,
};
return { json: { response, row, folderType: r?.type ?? 'review', draft: !!(r && r.replyDraft) }, binary: $('Validate And Prepare').item.binary };
`;

const duplicateJs = `
const row = $json;
const num = (x) => (x === '' || x === undefined || x === null ? null : Number(x));
const result = { type: row.type, confidence: num(row.confidence) ?? 0, summary: row.summary, replyDraft: null,
  fields: { vendor: row.vendor || null, amount: num(row.amount), currency: row.currency || null, dueDate: row.dueDate || null, invoiceNumber: row.invoiceNumber || null, subtotal: null, tax: null, lineItemsTotal: null } };
return { json: { response: { status: 'ok', route: 'filed', reviewReasons: [], result, mathCheck: null, duplicate: true, meta: { ms: Date.now() - $('Validate And Prepare').item.json.startedAt, inputTokens: 0, outputTokens: 0, costUsd: 0, attempts: 0, model: 'none (duplicate)' } } } };
`;

const failJs = `
return { json: { response: { status: 'failed', route: 'review', reviewReasons: ['The AI step failed; a person should handle this email'], mathCheck: null, duplicate: false, error: String($json.details?.message ?? $json.error?.message ?? $json.message ?? 'AI request failed').slice(0, 300), meta: { ms: Date.now() - $('Validate And Prepare').item.json.startedAt, inputTokens: 0, outputTokens: 0, costUsd: 0, attempts: 2, model: ${M} } } } };
`;

const cols: string[] = columns.triage;
const colSchema = JSON.stringify(cols.map((c) => ({ id: c, displayName: c, required: false, defaultMatch: false, display: true, type: "string", canBeUsedToMatch: false })));
const colValues = `{ ${cols
  .map((c) =>
    c === "driveFileUrl"
      ? `driveFileUrl: expr("{{ $('Save PDF To Drive').isExecuted ? ($('Save PDF To Drive').item.json.webViewLink ?? '') : '' }}")`
      : `${c}: expr("{{ $('Parse And Route').item.json.row.${c} }}")`,
  )
  .join(", ")} }`;
const sheetsCred = `{ googleSheetsOAuth2Api: { id: ${JSON.stringify(CREDS.sheets.id)}, name: ${JSON.stringify(CREDS.sheets.name)} } }`;
const doc = `{ __rl: true, mode: 'id', value: ${JSON.stringify(SHEETS.inboxId)}, cachedResultName: 'Demo Co Inbox Log' }`;
const ifBool = (name: string, left: string) =>
  `ifElse({ version: 2.4, config: { name: ${JSON.stringify(name)}, parameters: { conditions: { combinator: 'and', options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, conditions: [{ leftValue: expr(${JSON.stringify(left)}), rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }] } } } })`;
const SLIM = !!process.env.SLIM;
const code = (name: string, js: string, sample: string) =>
  `node({ type: 'n8n-nodes-base.code', version: 2, config: { name: ${JSON.stringify(name)}, parameters: { mode: 'runOnceForEachItem', language: 'javaScript', jsCode: ${JSON.stringify(SLIM ? "return { json: $json };" : js)} } }, output: [${sample}] })`;
const respond = (name: string, body: string, codeNum = 200) =>
  `node({ type: 'n8n-nodes-base.respondToWebhook', version: 1.5, config: { name: ${JSON.stringify(name)}, parameters: { respondWith: 'json', responseBody: expr(${JSON.stringify(body)}), options: { responseCode: ${codeNum} } } } })`;
const append = (name: string, tab: string) =>
  `node({ type: 'n8n-nodes-base.googleSheets', version: 4.7, config: { name: ${JSON.stringify(name)}, parameters: { resource: 'sheet', operation: 'append', authentication: 'oAuth2', documentId: ${doc}, sheetName: { __rl: true, mode: 'name', value: ${JSON.stringify(tab)} }, columns: { mappingMode: 'defineBelow', value: ${colValues}, schema: ${colSchema} }, options: { cellFormat: 'RAW' } }, credentials: ${sheetsCred} } })`;
const rowSample = `{ response: { status: 'ok', route: 'filed', result: { replyDraft: { subject: 's', body: 'b' } } }, row: { ${cols.map((c) => `${c}: ''`).join(", ")} }, folderType: 'invoice', draft: false }`;

const sdk = `
import { workflow, node, trigger, ifElse, sticky, expr } from '@n8n/workflow-sdk';

const emailWebhook = trigger({
  type: 'n8n-nodes-base.webhook', version: 2.3,
  config: { name: 'New Email', parameters: { httpMethod: 'POST', path: 'doc-triage', responseMode: 'responseNode' } },
  output: [{ body: { from: 'billing@peak.example', subject: 'Invoice PS-2041', body: 'Attached.', attachmentName: 'inv.pdf', attachmentBase64: '' } }],
});
const prepare = ${code("Validate And Prepare", prepareJs, "{ valid: true, errors: [], email: { from: 'a', subject: 'b', body: 'c' }, attachmentName: 'inv.pdf', hasPdf: true, dedupeKey: 'fnv-1', runTag: 'live', startedAt: 0 }")};
const isValid = ${ifBool("Is Valid?", "{{ $json.valid }}")};
const rejectInvalid = ${respond("Reject Invalid Email", '{{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}', 400)};
const findLogged = node({
  type: 'n8n-nodes-base.googleSheets', version: 4.7,
  config: { name: 'Find In Inbox Log', alwaysOutputData: true, parameters: { resource: 'sheet', operation: 'read', authentication: 'oAuth2', documentId: ${doc}, sheetName: { __rl: true, mode: 'name', value: 'Filed' },
    filtersUI: { values: [{ lookupColumn: 'dedupeKey', lookupValue: expr("{{ $('Validate And Prepare').item.json.dedupeKey }}") }, { lookupColumn: 'runTag', lookupValue: expr("{{ $('Validate And Prepare').item.json.runTag }}") }] },
    combineFilters: 'AND', options: { returnFirstMatch: true } }, credentials: ${sheetsCred} },
  output: [{ dedupeKey: '', type: '' }],
});
const alreadyLogged = ifElse({ version: 2.4, config: { name: 'Already Logged?', parameters: { conditions: { combinator: 'and', options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, conditions: [{ leftValue: expr('{{ $json.dedupeKey ?? "" }}'), rightValue: '', operator: { type: 'string', operation: 'notEmpty', singleValue: true } }] } } } });
const buildDuplicate = ${code("Build Duplicate Reply", duplicateJs, "{ response: { status: 'ok', duplicate: true } }")};
const replyDuplicate = ${respond("Reply Already Logged", "{{ JSON.stringify($json.response) }}")};
const hasPdf = ${ifBool("Has PDF?", "{{ $('Validate And Prepare').item.json.hasPdf }}")};
const extractPdf = node({ type: 'n8n-nodes-base.extractFromFile', version: 1.2, config: { name: 'Extract PDF Text', parameters: { operation: 'pdf', options: { joinPages: true, maxPages: 5, keepSource: 'both' } } }, output: [{ text: 'INVOICE PS-2041' }] });
const buildRequest = ${code("Build Claude Request", buildJs, "{ request: {} }")};
const askClaude = node({
  type: 'n8n-nodes-base.httpRequest', version: 4.5,
  config: { name: 'Ask Claude', retryOnFail: true, maxTries: 2, waitBetweenTries: 1000, onError: 'continueErrorOutput',
    parameters: { method: 'POST', url: 'https://ai-gateway.vercel.sh/v1/chat/completions', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
      sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: expr("{{ JSON.stringify($('Build Claude Request').item.json.request) }}"), options: { timeout: 60000 } },
    credentials: { httpHeaderAuth: { id: ${JSON.stringify(CREDS.gateway.id)}, name: ${JSON.stringify(CREDS.gateway.name)} } } },
  output: [{ choices: [{ message: { content: '{}' } }], usage: { prompt_tokens: 0, completion_tokens: 0, cost: 0 } }],
});
const buildFailure = ${code("Build Failure Reply", failJs, "{ response: { status: 'failed' } }")};
const replyFailure = ${respond("Reply AI Failed", "{{ JSON.stringify($json.response) }}")};
const parse = ${code("Parse And Route", parseJs, rowSample)};
const hasFile = ${ifBool("File The PDF?", "{{ $('Validate And Prepare').item.json.hasPdf && $('Parse And Route').item.json.response.status === 'ok' }}")};
const saveToDrive = node({
  type: 'n8n-nodes-base.googleDrive', version: 3,
  config: { name: 'Save PDF To Drive', onError: 'continueRegularOutput', parameters: { resource: 'file', operation: 'upload', authentication: 'oAuth2', inputDataFieldName: 'data',
    name: expr("{{ $('Parse And Route').item.json.folderType }} - {{ $('Validate And Prepare').item.json.attachmentName }}"),
    driveId: { __rl: true, mode: 'list', value: 'My Drive' }, folderId: { __rl: true, mode: 'id', value: ${JSON.stringify(SHEETS.driveFolderId)} } },
    credentials: { googleDriveOAuth2Api: { id: ${JSON.stringify(CREDS.drive.id)}, name: ${JSON.stringify(CREDS.drive.name)} } } },
  output: [{ id: 'f1', webViewLink: 'https://drive.google.com/x' }],
});
const needsReview = ifElse({ version: 2.4, config: { name: 'Needs Review?', parameters: { conditions: { combinator: 'and', options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, conditions: [{ leftValue: expr("{{ $('Parse And Route').item.json.response.route }}"), rightValue: 'review', operator: { type: 'string', operation: 'equals' } }] } } } });
const appendReview = ${append("Add To Review Tab", "Review")};
const appendFiled = ${append("Add To Filed Tab", "Filed")};
const shouldDraft = ${ifBool("Draft A Reply?", "{{ $('Parse And Route').item.json.draft }}")};
const draftReply = node({
  type: 'n8n-nodes-base.gmail', version: 2.2,
  config: { name: 'Save Reply As Gmail Draft', onError: 'continueRegularOutput', parameters: { resource: 'draft', operation: 'create', authentication: 'oAuth2',
    subject: expr("{{ $('Parse And Route').item.json.response.result.replyDraft.subject }}"), emailType: 'text',
    message: expr("{{ $('Parse And Route').item.json.response.result.replyDraft.body }}"),
    options: { sendTo: expr("{{ $('Validate And Prepare').item.json.email.from }}") } },
    credentials: { gmailOAuth2: { id: ${JSON.stringify(CREDS.gmail.id)}, name: ${JSON.stringify(CREDS.gmail.name)} } } },
  output: [{ id: 'r-1' }],
});
const replyResult = ${respond("Reply With Result", "{{ JSON.stringify($('Parse And Route').item.json.response) }}")};
const note = sticky('## Inbox triage (Demo Co, fictional)\\nSame prompt, schema, model and rules as the coded version in the repo. Sorts an email into six types, pulls the invoice fields, checks that the numbers add up, files the PDF in Drive and logs it in the Filed or Review tab. Uncertain items, bad math and invoices with no amount go to Review. Replies are Gmail drafts, never sent.', [], { color: 4 });

export default workflow('doc-triage', 'Demo Co: inbox triage', { settings: { executionOrder: 'v1', timezone: 'America/New_York', saveDataSuccessExecution: 'all' } })
  .add(note)
  .add(emailWebhook)
  .to(prepare)
  .to(isValid.onTrue(hasPdf.onTrue(extractPdf.to(buildRequest)).onFalse(buildRequest)).onFalse(rejectInvalid))
  .add(buildRequest)
  .to(findLogged)
  .to(alreadyLogged.onTrue(buildDuplicate.to(replyDuplicate)).onFalse(askClaude))
  .add(askClaude)
  .to(parse)
  .to(hasFile.onTrue(saveToDrive.to(needsReview.onTrue(appendReview).onFalse(appendFiled))).onFalse(needsReview))
  .add(appendReview)
  .to(shouldDraft.onTrue(draftReply.to(replyResult)).onFalse(replyResult))
  .add(appendFiled)
  .to(shouldDraft)
  .add(askClaude.onError(buildFailure.to(replyFailure)));
`;

process.stdout.write(sdk);
