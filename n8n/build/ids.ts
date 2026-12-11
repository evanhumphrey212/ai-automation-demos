// Credential and spreadsheet ids from Evan's n8n Cloud instance. Ids are not secrets, but the
// exported workflow files in n8n/*.json have them stripped by scripts/export-n8n.ts.
export const CREDS = {
  sheets: { id: "PENDING", name: "Demo Co Sheets" },
  gmail: { id: "PENDING", name: "Demo Co Gmail" },
  drive: { id: "PENDING", name: "Demo Co Drive" },
  gateway: { id: "PENDING", name: "AI Gateway" },
};
export const SHEETS = { crmId: "PENDING", inboxId: "PENDING", driveFolderId: "PENDING" };
