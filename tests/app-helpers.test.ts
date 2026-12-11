import { describe, expect, it } from "vitest";
import { isSessionId, newSessionId } from "@/lib/session-id";
import { loadScores } from "@/lib/results";

describe("session ids", () => {
  it("makes valid v4 uuids", () => {
    const id = newSessionId();
    expect(isSessionId(id)).toBe(true);
  });
  it("rejects tampered or missing values", () => {
    expect(isSessionId(undefined)).toBe(false);
    expect(isSessionId("")).toBe(false);
    expect(isSessionId("1; drop table leads")).toBe(false);
  });
});

describe("loadScores", () => {
  it("returns null when a demo hasn't been scored yet", () => {
    expect(loadScores("lead", "n8n", "/nonexistent")).toBeNull();
  });
});
