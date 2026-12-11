import { describe, expect, it } from "vitest";
import { readReply, MAX_UPLOAD_BYTES } from "@/lib/reply";

describe("readReply", () => {
  it("passes a JSON reply through", async () => {
    const r = await readReply(Response.json({ status: "ok" }));
    expect(r).toEqual({ status: "ok" });
  });
  it("explains a body the host refused as too large", async () => {
    const r = await readReply(new Response("Request Entity Too Large", { status: 413 }));
    expect(r).toMatchObject({ status: "error" });
    expect((r as { message: string }).message).toMatch(/2 MB/);
  });
  it("says the server had a problem on a 504 instead of blaming the visitor's connection", async () => {
    const r = await readReply(new Response("An error occurred", { status: 504 }));
    expect((r as { message: string }).message).toMatch(/server/i);
    expect((r as { message: string }).message).not.toMatch(/connection/i);
  });
  it("uploads are capped at 2 MB", () => {
    expect(MAX_UPLOAD_BYTES).toBe(2 * 1024 * 1024);
  });
});
