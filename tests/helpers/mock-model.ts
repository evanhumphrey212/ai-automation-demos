import { MockLanguageModelV4 } from "ai/test";

type Reply = string | Error;

/** A mock model that returns the given replies in order (JSON strings or thrown errors). */
export function mockModel(replies: Reply[]) {
  let i = 0;
  const model = new MockLanguageModelV4({
    provider: "mock",
    modelId: "anthropic/claude-haiku-5.5",
    doGenerate: async () => {
      const r = replies[Math.min(i, replies.length - 1)];
      i += 1;
      if (r instanceof Error) throw r;
      return {
        content: [{ type: "text", text: r }],
        finishReason: { unified: "stop", raw: "end_turn" },
        usage: {
          inputTokens: { total: 1000, noCache: 1000, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 200, text: 200, reasoning: 0 },
        },
        warnings: [],
      } as never;
    },
  });
  return model;
}
