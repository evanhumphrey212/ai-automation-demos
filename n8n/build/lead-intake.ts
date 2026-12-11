/**
 * Generates n8n Workflow SDK code for the lead intake workflow from the same prompt
 * file and schema the coded version uses, so the two can't drift apart.
 *
 *   npx tsx n8n/build/lead-intake.ts > n8n/build/out/lead-intake.sdk.js
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { leadResultSchema } from "@/lib/schemas/lead";
import { LEAD_RULES } from "@/lib/pipelines/lead";
import { DEFAULT_MODEL_ID } from "@/lib/ai";
import { CREDS, SHEETS } from "./ids";

const SYSTEM = readFileSync(path.join(process.cwd(), "prompts", "lead-system.md"), "utf8");
const schema = z.toJSONSchema(leadResultSchema, { target: "draft-7" }) as Record<string, unknown>;
delete schema.$schema;

const validateJs = `
const b = $json.body ?? $json;
const s = (v) => (typeof v === 'string' ? v.trim() : '');
const input = { name: s(b.name), email: s(b.email), message: s(b.message) };
if (s(b.company)) input.company = s(b.company);
if (s(b.budget)) input.budget = s(b.budget);
if (s(b.timeline)) input.timeline = s(b.timeline);
const errors = [];
if (!input.name) errors.push('name is required');
if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(input.email)) errors.push('a valid email is required');
if (!input.message) errors.push('message is required');
if ((input.message || '').length > 3000) errors.push('message is too long');
const text = [
  'Name: ' + input.name,
  'Email: ' + input.email,
  'Company: ' + (input.company ?? '(not given)'),
  'Budget: ' + (input.budget ?? '(not given)'),
  'Timeline: ' + (input.timeline ?? '(not given)'),
  'Message: ' + input.message,
].join('\\n').replace(/<\\/?\\s*lead\\s*>/gi, '');
const request = {
  model: ${JSON.stringify(DEFAULT_MODEL_ID)},
  temperature: 0,
  messages: [
    { role: 'system', content: ${JSON.stringify(SYSTEM)} },
    { role: 'user', content: '<lead>\\n' + text + '\\n</lead>' },
  ],
  response_format: { type: 'json_schema', json_schema: { name: 'lead_result', strict: true, schema: ${JSON.stringify(schema)} } },
};
return { json: { valid: errors.length === 0, errors, input, dedupeKey: input.email.toLowerCase(), runTag: s(b.runTag) || 'live', request, startedAt: Date.now() } };
`;

const parseJs = `
const v = $('Validate And Build Request').item.json;
let r;
let error;
try { r = JSON.parse($json.choices[0].message.content); } catch (e) { error = 'The model reply was not valid JSON'; }
const labels = ['hot', 'warm', 'cold', 'spam'];
if (r && (!labels.includes(r.label) || typeof r.score !== 'number' || r.score < 0 || r.score > 100 || typeof r.confidence !== 'number' || !r.fields || !r.followUpDraft)) {
  error = 'The model reply did not match the schema';
  r = undefined;
}
const reasons = [];
if (r) {
  if (r.confidence < ${LEAD_RULES.minConfidence}) reasons.push('Low confidence (' + r.confidence.toFixed(2) + ')');
  if (r.label === 'hot' && (r.fields.budgetUsd ?? 0) >= ${LEAD_RULES.highValueBudgetUsd}) reasons.push('High-value lead ($' + r.fields.budgetUsd.toLocaleString('en-US') + ' budget), worth a personal reply');
  if (r.label === 'spam' && r.confidence < ${LEAD_RULES.spamMinConfidence}) reasons.push('Marked spam but not certain');
} else {
  reasons.push('The AI step failed; a person should handle this lead');
}
const usage = $json.usage ?? {};
const status = r ? 'ok' : 'failed';
const route = !r || reasons.length ? 'review' : 'crm';
const response = {
  status, route, reviewReasons: reasons, result: r, duplicate: false, error,
  meta: { ms: Date.now() - v.startedAt, inputTokens: usage.prompt_tokens ?? 0, outputTokens: usage.completion_tokens ?? 0, costUsd: usage.cost ?? 0, attempts: 1, model: ${JSON.stringify(DEFAULT_MODEL_ID)} },
};
const row = {
  receivedAt: new Date().toISOString(), runTag: v.runTag, email: v.dedupeKey, name: v.input.name,
  company: r?.fields.company ?? v.input.company ?? '', label: r?.label ?? 'failed', score: r?.score ?? '',
  confidence: r?.confidence ?? '', need: r?.fields.need ?? '', budgetUsd: r?.fields.budgetUsd ?? '',
  timeline: r?.fields.timeline ?? '', reviewReasons: reasons.join('; '), draftSubject: r?.followUpDraft.subject ?? '',
  draftBody: r?.followUpDraft.body ?? '', message: v.input.message, costUsd: response.meta.costUsd,
};
return { json: { response, row, draft: status === 'ok' && r.label !== 'spam' } };
`;

const duplicateJs = `
const row = $json;
const num = (x) => (x === '' || x === undefined || x === null ? null : Number(x));
const result = {
  fields: { name: row.name, email: row.email, company: row.company || null, need: row.need, budgetUsd: num(row.budgetUsd), timeline: row.timeline || null },
  score: num(row.score) ?? 0, scoreReasons: ['Already in the CRM from ' + row.receivedAt], label: row.label,
  confidence: num(row.confidence) ?? 0, followUpDraft: { subject: row.draftSubject, body: row.draftBody },
};
return { json: { response: { status: 'ok', route: 'crm', reviewReasons: [], result, duplicate: true, meta: { ms: Date.now() - $('Validate And Build Request').item.json.startedAt, inputTokens: 0, outputTokens: 0, costUsd: 0, attempts: 0, model: 'none (duplicate)' } } } };
`;

const failJs = `
return { json: { response: { status: 'failed', route: 'review', reviewReasons: ['The AI step failed; a person should handle this lead'], duplicate: false, error: String($json.details?.message ?? $json.error?.message ?? $json.message ?? 'AI request failed').slice(0, 300), meta: { ms: Date.now() - $('Validate And Build Request').item.json.startedAt, inputTokens: 0, outputTokens: 0, costUsd: 0, attempts: 2, model: ${JSON.stringify(DEFAULT_MODEL_ID)} } } } };
`;

const rowCols = ["receivedAt", "runTag", "email", "name", "company", "label", "score", "confidence", "need", "budgetUsd", "timeline", "reviewReasons", "draftSubject", "draftBody", "message", "costUsd"];
const colSchema = JSON.stringify(rowCols.map((c) => ({ id: c, displayName: c, required: false, defaultMatch: false, display: true, type: "string", canBeUsedToMatch: false })));
const colValues = `{ ${rowCols.map((c) => `${c}: expr("{{ $('Parse And Route').item.json.row.${c} }}")`).join(", ")} }`;

const sheetsCred = `{ googleSheetsOAuth2Api: { id: ${JSON.stringify(CREDS.sheets.id)}, name: ${JSON.stringify(CREDS.sheets.name)} } }`;
const doc = `{ __rl: true, mode: 'id', value: ${JSON.stringify(SHEETS.crmId)}, cachedResultName: 'Demo Co CRM' }`;

const code = `
import { workflow, node, trigger, ifElse, sticky, expr } from '@n8n/workflow-sdk';

const leadWebhook = trigger({
  type: 'n8n-nodes-base.webhook', version: 2.3,
  config: { name: 'New Lead', parameters: { httpMethod: 'POST', path: 'lead-intake', responseMode: 'responseNode' } },
  output: [{ body: { name: 'Dana Ortiz', email: 'dana@ortizdental.example', message: 'Need reminders', company: 'Ortiz Dental' } }],
});

const validate = node({
  type: 'n8n-nodes-base.code', version: 2,
  config: { name: 'Validate And Build Request', parameters: { mode: 'runOnceForEachItem', language: 'javaScript', jsCode: ${JSON.stringify(validateJs)} } },
  output: [{ valid: true, errors: [], input: { name: 'Dana', email: 'dana@x.example', message: 'm' }, dedupeKey: 'dana@x.example', runTag: 'live', request: {}, startedAt: 0 }],
});

const isValid = ifElse({
  version: 2.4,
  config: { name: 'Is Valid?', parameters: { conditions: { combinator: 'and', options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, conditions: [{ leftValue: expr('{{ $json.valid }}'), rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }] } } },
});

const rejectInvalid = node({
  type: 'n8n-nodes-base.respondToWebhook', version: 1.5,
  config: { name: 'Reject Invalid Lead', parameters: { respondWith: 'json', responseBody: expr('{{ JSON.stringify({ status: "invalid", errors: $json.errors }) }}'), options: { responseCode: 400 } } },
});

const findLead = node({
  type: 'n8n-nodes-base.googleSheets', version: 4.7,
  config: {
    name: 'Find Lead In CRM', alwaysOutputData: true,
    parameters: {
      resource: 'sheet', operation: 'read', authentication: 'oAuth2', documentId: ${doc},
      sheetName: { __rl: true, mode: 'name', value: 'Leads' },
      filtersUI: { values: [{ lookupColumn: 'email', lookupValue: expr('{{ $json.dedupeKey }}') }, { lookupColumn: 'runTag', lookupValue: expr('{{ $json.runTag }}') }] },
      combineFilters: 'AND', options: { returnFirstMatch: true },
    },
    credentials: ${sheetsCred},
  },
  output: [{ email: '', label: '' }],
});

const alreadyIn = ifElse({
  version: 2.4,
  config: { name: 'Already In CRM?', parameters: { conditions: { combinator: 'and', options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, conditions: [{ leftValue: expr('{{ $json.email ?? "" }}'), rightValue: '', operator: { type: 'string', operation: 'notEmpty', singleValue: true } }] } } },
});

const buildDuplicate = node({
  type: 'n8n-nodes-base.code', version: 2,
  config: { name: 'Build Duplicate Reply', parameters: { mode: 'runOnceForEachItem', language: 'javaScript', jsCode: ${JSON.stringify(duplicateJs)} } },
  output: [{ response: { status: 'ok', duplicate: true } }],
});

const askClaude = node({
  type: 'n8n-nodes-base.httpRequest', version: 4.5,
  config: {
    name: 'Ask Claude', retryOnFail: true, maxTries: 2, waitBetweenTries: 1000, onError: 'continueErrorOutput',
    parameters: {
      method: 'POST', url: 'https://ai-gateway.vercel.sh/v1/chat/completions',
      authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
      sendBody: true, contentType: 'json', specifyBody: 'json',
      jsonBody: expr("{{ JSON.stringify($('Validate And Build Request').item.json.request) }}"),
      options: { timeout: 60000 },
    },
    credentials: { httpHeaderAuth: { id: ${JSON.stringify(CREDS.gateway.id)}, name: ${JSON.stringify(CREDS.gateway.name)} } },
  },
  output: [{ choices: [{ message: { content: '{}' } }], usage: { prompt_tokens: 0, completion_tokens: 0, cost: 0 } }],
});

const buildFailure = node({
  type: 'n8n-nodes-base.code', version: 2,
  config: { name: 'Build Failure Reply', parameters: { mode: 'runOnceForEachItem', language: 'javaScript', jsCode: ${JSON.stringify(failJs)} } },
  output: [{ response: { status: 'failed' } }],
});

const parse = node({
  type: 'n8n-nodes-base.code', version: 2,
  config: { name: 'Parse And Route', parameters: { mode: 'runOnceForEachItem', language: 'javaScript', jsCode: ${JSON.stringify(parseJs)} } },
  output: [{ response: { status: 'ok', route: 'crm', result: { followUpDraft: { subject: 's', body: 'b' } } }, row: { ${rowCols.map((c) => `${c}: ''`).join(', ')} }, draft: true }],
});

const needsReview = ifElse({
  version: 2.4,
  config: { name: 'Needs Review?', parameters: { conditions: { combinator: 'and', options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, conditions: [{ leftValue: expr('{{ $json.response.route }}'), rightValue: 'review', operator: { type: 'string', operation: 'equals' } }] } } },
});

const appendReview = node({
  type: 'n8n-nodes-base.googleSheets', version: 4.7,
  config: {
    name: 'Add To Review Tab',
    parameters: { resource: 'sheet', operation: 'append', authentication: 'oAuth2', documentId: ${doc}, sheetName: { __rl: true, mode: 'name', value: 'Review' },
      columns: { mappingMode: 'defineBelow', value: ${colValues}, schema: ${colSchema} }, options: { cellFormat: 'RAW' } },
    credentials: ${sheetsCred},
  },
});

const appendLeads = node({
  type: 'n8n-nodes-base.googleSheets', version: 4.7,
  config: {
    name: 'Add To CRM Leads Tab',
    parameters: { resource: 'sheet', operation: 'append', authentication: 'oAuth2', documentId: ${doc}, sheetName: { __rl: true, mode: 'name', value: 'Leads' },
      columns: { mappingMode: 'defineBelow', value: ${colValues}, schema: ${colSchema} }, options: { cellFormat: 'RAW' } },
    credentials: ${sheetsCred},
  },
});

const shouldDraft = ifElse({
  version: 2.4,
  config: { name: 'Draft A Reply?', parameters: { conditions: { combinator: 'and', options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, conditions: [{ leftValue: expr("{{ $('Parse And Route').item.json.draft }}"), rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }] } } },
});

const draftReply = node({
  type: 'n8n-nodes-base.gmail', version: 2.2,
  config: {
    name: 'Save Reply As Gmail Draft', onError: 'continueRegularOutput',
    parameters: { resource: 'draft', operation: 'create', authentication: 'oAuth2',
      subject: expr("{{ $('Parse And Route').item.json.response.result.followUpDraft.subject }}"),
      emailType: 'text', message: expr("{{ $('Parse And Route').item.json.response.result.followUpDraft.body }}"),
      options: { sendTo: expr("{{ $('Validate And Build Request').item.json.input.email }}") } },
    credentials: { gmailOAuth2: { id: ${JSON.stringify(CREDS.gmail.id)}, name: ${JSON.stringify(CREDS.gmail.name)} } },
  },
  output: [{ id: 'r-1' }],
});

const respondResult = node({
  type: 'n8n-nodes-base.respondToWebhook', version: 1.5,
  config: { name: 'Reply With Result', parameters: { respondWith: 'json', responseBody: expr("{{ JSON.stringify($('Parse And Route').item.json.response) }}") } },
});

const respondDuplicate = node({
  type: 'n8n-nodes-base.respondToWebhook', version: 1.5,
  config: { name: 'Reply Already In CRM', parameters: { respondWith: 'json', responseBody: expr('{{ JSON.stringify($json.response) }}') } },
});

const respondFailure = node({
  type: 'n8n-nodes-base.respondToWebhook', version: 1.5,
  config: { name: 'Reply AI Failed', parameters: { respondWith: 'json', responseBody: expr('{{ JSON.stringify($json.response) }}'), options: { responseCode: 200 } } },
});

const note = sticky('## Lead intake (Demo Co, fictional)\\nSame prompt, schema, model and routing rules as the coded version in the repo. A lead goes to the Review tab when confidence is under 0.7, when it is hot with a $5,000+ budget, or when spam is uncertain. Replies are saved as Gmail drafts, never sent. Duplicates (same email) return the existing CRM row.', [], { color: 4 });

export default workflow('lead-intake', 'Demo Co: lead intake', { settings: { executionOrder: 'v1', timezone: 'America/New_York', saveDataSuccessExecution: 'all' } })
  .add(note)
  .add(leadWebhook)
  .to(validate)
  .to(isValid.onTrue(findLead.to(alreadyIn.onTrue(buildDuplicate.to(respondDuplicate)).onFalse(askClaude))).onFalse(rejectInvalid))
  .add(askClaude)
  .to(parse)
  .to(needsReview.onTrue(appendReview).onFalse(appendLeads))
  .add(appendReview)
  .to(shouldDraft.onTrue(draftReply.to(respondResult)).onFalse(respondResult))
  .add(appendLeads)
  .to(shouldDraft)
  .add(askClaude.onError(buildFailure.to(respondFailure)));
`;

process.stdout.write(code);
