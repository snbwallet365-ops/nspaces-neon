import { describe, expect, it } from "vitest";
import { COARENA_DEFAULT_MODEL, COARENA_FALLBACK_MODELS, COARENA_FREE_MODELS, isFreeModel, nextFreeModel } from "../grok/lib/coarena";
import { DEFAULT_BOTS } from "../grok/lib/store";

describe("coarena free-tier models", () => {
  it("defaults to DeepSeek Flash 1017", () => {
    expect(COARENA_DEFAULT_MODEL).toBe("deepseek-v4-1-flash-1017");
  });

  it("lists only models the free tier serves, DeepSeek first", () => {
    expect(COARENA_FREE_MODELS[0]).toBe("deepseek-v4-1-flash-1017");
    expect(COARENA_FREE_MODELS).toEqual(["deepseek-v4-1-flash-1017", "gpt-6-luna", "gemini-3-8-flash"]);
    expect(COARENA_FALLBACK_MODELS).toEqual(COARENA_FREE_MODELS);
  });

  it("rejects a paid-tier model and a dotted legacy id", () => {
    expect(isFreeModel("gpt-6-1-sol")).toBe(false);
    expect(isFreeModel("claude-fable-5")).toBe(false);
    expect(isFreeModel("deepseek-v4.1-flash-1017")).toBe(false);
  });

  it("walks the free list and stops at the end", () => {
    expect(nextFreeModel("deepseek-v4-1-flash-1017")).toBe("gpt-6-luna");
    expect(nextFreeModel("gpt-6-luna")).toBe("gemini-3-8-flash");
    expect(nextFreeModel("gemini-3-8-flash")).toBeNull();
    expect(nextFreeModel("gpt-6-1-sol")).toBeNull();
  });

  it("keeps every registered agent on Coarena with a free model", () => {
    for (const b of DEFAULT_BOTS) {
      expect(b.provider).toBe("coarena");
      expect(isFreeModel(b.model)).toBe(true);
    }
  });
});
