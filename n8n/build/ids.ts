// Credential and spreadsheet ids from Evan's n8n Cloud instance and the test Google account.
// Ids are not secrets; the exported workflow files in n8n/*.json have credential ids stripped.
export const CREDS = {
  sheets: { id: "YOUR_SHEETS_CREDENTIAL_ID", name: "Demo Co Sheets" },
  gmail: { id: "YOUR_GMAIL_CREDENTIAL_ID", name: "Demo Co Gmail" },
  drive: { id: "YOUR_DRIVE_CREDENTIAL_ID", name: "Demo Co Drive" },
  gateway: { id: "YOUR_AI_GATEWAY_CREDENTIAL_ID", name: "AI Gateway" },
};
export const SHEETS = {
  crmId: "YOUR_CRM_SPREADSHEET_ID",
  inboxId: "YOUR_INBOX_LOG_SPREADSHEET_ID",
  driveFolderId: "YOUR_DRIVE_FOLDER_ID",
};
