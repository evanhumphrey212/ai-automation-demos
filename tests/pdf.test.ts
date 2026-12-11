import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readPdf } from "@/lib/pdf";

const load = (f: string) => new Uint8Array(readFileSync(path.join(process.cwd(), "tests/fixtures", f)));

describe("readPdf", () => {
  it("extracts text from a PDF within the page limit", async () => {
    const r = await readPdf(load("one-page.pdf"), { maxPages: 5 });
    expect(r.pages).toBe(1);
    expect(r.text).toContain("INV-1001");
  });
  it("counts pages without extracting any text when a PDF is over the limit", async () => {
    const r = await readPdf(load("six-pages.pdf"), { maxPages: 5 });
    expect(r.pages).toBe(6);
    expect(r.text).toBe("");
  });
  it("gives up when reading takes longer than the time limit", async () => {
    await expect(readPdf(load("one-page.pdf"), { maxPages: 5, timeoutMs: 1 })).rejects.toThrow(/took too long/);
  });
});
