import { describe, expect, it } from "vitest";
import { renderScores, replaceBetweenMarkers } from "@/scripts/readme-scores";

const lead = { n: 40, labelAcc: 0.975, bandAcc: 0.975, fieldExact: 1, reviewRecall: 0.889, reviewRate: 0.3, failures: 0, avgMs: 4600, avgCostUsd: 0.00058, confusion: {} };
const tri = { n: 40, typeAcc: 1, fieldExact: 1, mathCatch: 1, reviewRecall: 1, reviewRate: 0.075, failures: 0, avgMs: 1600, avgCostUsd: 0.0003, confusion: {} };

describe("readme scores", () => {
  it("renders both versions side by side from the result files", () => {
    const md = renderScores({ leadCode: lead, leadN8n: { ...lead, reviewRate: 0.35 }, triCode: tri, triN8n: tri, ranAt: "2026-12-11T02:00:00Z" });
    expect(md).toContain("| Lead labels correct (hot, warm, cold, spam) | 97.5% | 97.5% |");
    expect(md).toContain("| Leads sent to a person | 30% | 35% |");
    expect(md).toContain("| Invoices with bad math caught | 100% | 100% |");
  });
  it("shows 'not run' when a result file is missing", () => {
    const md = renderScores({ leadCode: lead, leadN8n: null, triCode: tri, triN8n: null, ranAt: "2026-12-11T02:00:00Z" });
    expect(md).toContain("| Lead labels correct (hot, warm, cold, spam) | 97.5% | not run |");
  });
  it("replaces only the text between the markers", () => {
    const out = replaceBetweenMarkers("a\n<!-- scores:start -->\nold\n<!-- scores:end -->\nb", "new");
    expect(out).toBe("a\n<!-- scores:start -->\nnew\n<!-- scores:end -->\nb");
  });
});
