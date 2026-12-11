const { parseWorkflowCode } = require("@n8n/workflow-sdk");
const fs = require("fs");
// Usage: node scripts/export-n8n.cjs <sdk.js> <out.json> [<sdk.js> <out.json> ...]
const path = require("path");
// Your real sheet and folder ids (from the git-ignored ids.local.json) become YOUR_* placeholders.
const localIds = path.join(__dirname, "..", "n8n", "build", "ids.local.json");
const example = require("../n8n/build/ids.example.json");
const PLACEHOLDERS = {};
if (fs.existsSync(localIds)) {
  const local = JSON.parse(fs.readFileSync(localIds, "utf8"));
  for (const k of Object.keys(example.sheets)) PLACEHOLDERS[local.sheets[k]] = example.sheets[k];
}
for (const [src, out] of process.argv.slice(2).reduce((a, x, i, arr) => (i % 2 ? a : [...a, [x, arr[i + 1]]]), [])) {
  const code = fs.readFileSync(src, "utf8").replace(/^\s*import[^;]*;/m, "");
  const wf = parseWorkflowCode(code);
  // Strip credential ids and webhook ids so the file imports cleanly into any n8n.
  for (const n of wf.nodes) {
    if (n.credentials) for (const k of Object.keys(n.credentials)) n.credentials[k] = { name: n.credentials[k].name };
    delete n.webhookId;
  }
  let text = JSON.stringify({ name: wf.name, nodes: wf.nodes, connections: wf.connections, settings: wf.settings ?? {}, pinData: {} }, null, 2);
  for (const [id, ph] of Object.entries(PLACEHOLDERS)) text = text.split(id).join(ph);
  fs.writeFileSync(out, text);
  console.log(out, wf.nodes.length, "nodes");
}
