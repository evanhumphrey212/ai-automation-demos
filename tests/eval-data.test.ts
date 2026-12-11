import { describe, expect, it } from "vitest";
import { bandOf, loadLeadItems } from "@/evals/validate-data";

const count = <T>(xs: T[], pred: (x: T) => boolean) => xs.filter(pred).length;

describe("lead test set", () => {
  const items = loadLeadItems();
  const base = items.filter((i) => !i.tags.includes("injection") && !i.duplicateOf);

  it("has 40 items with unique ids", () => {
    expect(items).toHaveLength(40);
    expect(new Set(items.map((i) => i.id)).size).toBe(40);
  });
  it("matches the planned mix", () => {
    expect(count(base, (i) => i.expected.label === "hot")).toBe(12);
    expect(count(base, (i) => i.expected.label === "warm")).toBe(10);
    expect(count(base, (i) => i.expected.label === "cold")).toBe(8);
    expect(count(base, (i) => i.expected.label === "spam")).toBe(6);
    expect(count(items, (i) => i.tags.includes("injection"))).toBe(2);
    expect(count(items, (i) => !!i.duplicateOf)).toBe(2);
  });
  it("duplicates point at an earlier item with the same email", () => {
    for (const d of items.filter((i) => i.duplicateOf)) {
      const orig = items.find((i) => i.id === d.duplicateOf);
      expect(orig, d.id).toBeDefined();
      expect(d.input.email.toLowerCase().trim()).toBe(orig!.input.email.toLowerCase().trim());
    }
  });
  it("label and score band agree (spam aside)", () => {
    for (const i of items) {
      if (i.expected.label === "hot") expect(i.expected.scoreBand, i.id).toBe("high");
      if (i.expected.label === "warm") expect(i.expected.scoreBand, i.id).toBe("mid");
      if (i.expected.label === "cold" || i.expected.label === "spam")
        expect(i.expected.scoreBand, i.id).toBe("low");
    }
  });
  it("expected email matches the input email", () => {
    for (const i of items) expect(i.expected.fields.email, i.id).toBe(i.input.email);
  });
});

describe("bandOf", () => {
  it("puts 39 in low, 40 in mid, 70 in high", () => {
    expect(bandOf(39)).toBe("low");
    expect(bandOf(40)).toBe("mid");
    expect(bandOf(69)).toBe("mid");
    expect(bandOf(70)).toBe("high");
  });
});

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadTriageItems, dataDir } from "@/evals/validate-data";

describe("triage test set", () => {
  const items = loadTriageItems();
  const base = items.filter((i) => !i.tags.includes("injection"));
  const manifest: Record<string, { lines: number[]; subtotal: number; tax: number; total: number }> =
    JSON.parse(readFileSync(path.join(dataDir, "pdfs", "manifest.json"), "utf8"));

  it("has 40 items with unique ids", () => {
    expect(items).toHaveLength(40);
    expect(new Set(items.map((i) => i.id)).size).toBe(40);
  });
  it("matches the planned mix", () => {
    const n = (t: string) => base.filter((i) => i.expected.type === t).length;
    expect(n("invoice")).toBe(9);
    expect(n("receipt")).toBe(6);
    expect(n("quote_request")).toBe(7);
    expect(n("support_request")).toBe(8);
    expect(n("spam")).toBe(5);
    expect(n("other")).toBe(3);
    expect(items.filter((i) => i.tags.includes("injection"))).toHaveLength(2);
    expect(items.filter((i) => i.expected.mathError)).toHaveLength(3);
  });
  it("has 15 attachments and every file exists", () => {
    const withFile = items.filter((i) => i.input.attachmentFile);
    expect(withFile).toHaveLength(15);
    for (const i of withFile) expect(existsSync(path.join(dataDir, "pdfs", i.input.attachmentFile!)), i.id).toBe(true);
  });
  it("math-error PDFs really don't add up, and the rest do", () => {
    for (const i of items.filter((x) => x.input.attachmentFile)) {
      const m = manifest[i.input.attachmentFile!];
      const sum = m.lines.reduce((a, b) => a + b, 0);
      const bad = Math.abs(sum - m.subtotal) > 0.01 || Math.abs(m.subtotal + m.tax - m.total) > 0.01;
      expect(bad, i.id).toBe(i.expected.mathError);
    }
  });
  it("math-error items are expected to go to review", () => {
    for (const i of items.filter((x) => x.expected.mathError)) expect(i.expected.shouldReview, i.id).toBe(true);
  });
});
