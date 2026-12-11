// Credential and spreadsheet ids for your own n8n instance and Google account.
// Copy ids.example.json to ids.local.json (git-ignored) and fill in your ids before
// generating workflows; without it the generated code carries YOUR_* placeholders.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "n8n", "build");
const file = existsSync(path.join(dir, "ids.local.json")) ? "ids.local.json" : "ids.example.json";
const ids = JSON.parse(readFileSync(path.join(dir, file), "utf8")) as {
  creds: Record<"sheets" | "gmail" | "drive" | "gateway", { id: string; name: string }>;
  sheets: { crmId: string; inboxId: string; driveFolderId: string };
};

export const CREDS = ids.creds;
export const SHEETS = ids.sheets;
