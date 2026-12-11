import { workflow, node, trigger, expr } from '@n8n/workflow-sdk';

const runSetup = trigger({ type: 'n8n-nodes-base.manualTrigger', version: 1, config: { name: 'Run Setup' } });

const createCrm = node({
  type: 'n8n-nodes-base.googleSheets', version: 4.7,
  config: { name: 'Create Demo Co CRM', parameters: { resource: 'spreadsheet', operation: 'create', authentication: 'oAuth2', title: 'Demo Co CRM (fictional demo data)', sheetsUi: { sheetValues: [{ title: 'Leads' }, { title: 'Review' }] } }, credentials: { googleSheetsOAuth2Api: { id: "YOUR_SHEETS_CREDENTIAL_ID", name: "Demo Co Sheets" } } },
  output: [{ spreadsheetId: 'abc', spreadsheetUrl: 'https://docs.google.com/x' }],
});

const Write_CRM_Headers = node({
  type: 'n8n-nodes-base.httpRequest', version: 4.5,
  config: { name: 'Write CRM Headers', parameters: { method: 'POST',
    url: expr("https://sheets.googleapis.com/v4/spreadsheets/{{ $('Create Demo Co CRM').item.json.spreadsheetId }}/values:batchUpdate"),
    authentication: 'predefinedCredentialType', nodeCredentialType: 'googleSheetsOAuth2Api',
    sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: "{\"valueInputOption\": \"RAW\", \"data\": [{\"range\": \"Leads!A1\", \"values\": [[\"receivedAt\", \"runTag\", \"email\", \"name\", \"company\", \"label\", \"score\", \"confidence\", \"need\", \"budgetUsd\", \"timeline\", \"reviewReasons\", \"draftSubject\", \"draftBody\", \"message\", \"costUsd\"]]}, {\"range\": \"Review!A1\", \"values\": [[\"receivedAt\", \"runTag\", \"email\", \"name\", \"company\", \"label\", \"score\", \"confidence\", \"need\", \"budgetUsd\", \"timeline\", \"reviewReasons\", \"draftSubject\", \"draftBody\", \"message\", \"costUsd\"]]}]}" },
    credentials: { googleSheetsOAuth2Api: { id: "YOUR_SHEETS_CREDENTIAL_ID", name: "Demo Co Sheets" } } },
  output: [{ spreadsheetId: 'x' }],
});

const createInbox = node({
  type: 'n8n-nodes-base.googleSheets', version: 4.7,
  config: { name: 'Create Demo Co Inbox Log', parameters: { resource: 'spreadsheet', operation: 'create', authentication: 'oAuth2', title: 'Demo Co Inbox Log (fictional demo data)', sheetsUi: { sheetValues: [{ title: 'Filed' }, { title: 'Review' }] } }, credentials: { googleSheetsOAuth2Api: { id: "YOUR_SHEETS_CREDENTIAL_ID", name: "Demo Co Sheets" } } },
  output: [{ spreadsheetId: 'def', spreadsheetUrl: 'https://docs.google.com/y' }],
});

const Write_Inbox_Headers = node({
  type: 'n8n-nodes-base.httpRequest', version: 4.5,
  config: { name: 'Write Inbox Headers', parameters: { method: 'POST',
    url: expr("https://sheets.googleapis.com/v4/spreadsheets/{{ $('Create Demo Co Inbox Log').item.json.spreadsheetId }}/values:batchUpdate"),
    authentication: 'predefinedCredentialType', nodeCredentialType: 'googleSheetsOAuth2Api',
    sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: "{\"valueInputOption\": \"RAW\", \"data\": [{\"range\": \"Filed!A1\", \"values\": [[\"receivedAt\", \"runTag\", \"dedupeKey\", \"from\", \"subject\", \"type\", \"confidence\", \"vendor\", \"amount\", \"currency\", \"dueDate\", \"invoiceNumber\", \"mathCheck\", \"reviewReasons\", \"summary\", \"replyDraft\", \"driveFileUrl\", \"costUsd\"]]}, {\"range\": \"Review!A1\", \"values\": [[\"receivedAt\", \"runTag\", \"dedupeKey\", \"from\", \"subject\", \"type\", \"confidence\", \"vendor\", \"amount\", \"currency\", \"dueDate\", \"invoiceNumber\", \"mathCheck\", \"reviewReasons\", \"summary\", \"replyDraft\", \"driveFileUrl\", \"costUsd\"]]}]}" },
    credentials: { googleSheetsOAuth2Api: { id: "YOUR_SHEETS_CREDENTIAL_ID", name: "Demo Co Sheets" } } },
  output: [{ spreadsheetId: 'x' }],
});

const createFolder = node({
  type: 'n8n-nodes-base.googleDrive', version: 3,
  config: { name: 'Create Inbox Files Folder', parameters: { resource: 'folder', operation: 'create', name: 'Demo Co inbox files (fictional)', driveId: { __rl: true, mode: 'list', value: 'My Drive' }, folderId: { __rl: true, mode: 'list', value: 'root', cachedResultName: '/ (Root folder)' } },
    credentials: { googleDriveOAuth2Api: { id: 'YOUR_DRIVE_CREDENTIAL_ID', name: 'Demo Co Drive' } } },
  output: [{ id: 'folder1', name: 'Demo Co inbox files' }],
});

export default workflow('demo-co-setup', 'Demo Co: one-time setup')
  .add(runSetup)
  .to(createCrm)
  .to(Write_CRM_Headers)
  .to(createInbox)
  .to(Write_Inbox_Headers)
  .to(createFolder);
