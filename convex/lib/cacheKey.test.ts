import { describe, it, expect } from "vitest";
import { djb2, computeCacheKey } from "./cacheKey";
import { CLAUDE_MODEL } from "./models";

describe("djb2", () => {
  it("is deterministic", () => {
    expect(djb2("hello")).toBe(djb2("hello"));
  });

  it("produces different hashes for different inputs", () => {
    expect(djb2("hello")).not.toBe(djb2("world"));
  });

  it("returns 8-char hex", () => {
    expect(djb2("x")).toMatch(/^[0-9a-f]{8}$/);
    expect(djb2("a very long input string with varied characters 123"))
      .toMatch(/^[0-9a-f]{8}$/);
  });

  it("handles empty string", () => {
    expect(djb2("")).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe("computeCacheKey", () => {
  const baseInput = {
    query: "What is our Q4 strategy?",
    documents: [
      { id: "doc1", contentHash: "abc123" },
      { id: "doc2", contentHash: "def456" },
    ],
    model: CLAUDE_MODEL,
    maxTokens: 2048,
  };

  it("is deterministic for identical input", () => {
    expect(computeCacheKey(baseInput)).toBe(computeCacheKey(baseInput));
  });

  it("is order-invariant on documents", () => {
    const reversed = {
      ...baseInput,
      documents: [...baseInput.documents].reverse(),
    };
    expect(computeCacheKey(baseInput)).toBe(computeCacheKey(reversed));
  });

  it("normalizes query case + whitespace", () => {
    const a = computeCacheKey(baseInput);
    const b = computeCacheKey({
      ...baseInput,
      query: "  WHAT IS OUR Q4 STRATEGY?  ",
    });
    expect(a).toBe(b);
  });

  it("differs when a document's contentHash changes", () => {
    const a = computeCacheKey(baseInput);
    const b = computeCacheKey({
      ...baseInput,
      documents: [
        { id: "doc1", contentHash: "NEW_HASH" },
        { id: "doc2", contentHash: "def456" },
      ],
    });
    expect(a).not.toBe(b);
  });

  it("differs when a document is added", () => {
    const a = computeCacheKey(baseInput);
    const b = computeCacheKey({
      ...baseInput,
      documents: [
        ...baseInput.documents,
        { id: "doc3", contentHash: "ghi789" },
      ],
    });
    expect(a).not.toBe(b);
  });

  it("differs when the model changes", () => {
    const a = computeCacheKey(baseInput);
    const b = computeCacheKey({ ...baseInput, model: "claude-opus-4" });
    expect(a).not.toBe(b);
  });

  it("differs when maxTokens changes", () => {
    const a = computeCacheKey(baseInput);
    const b = computeCacheKey({ ...baseInput, maxTokens: 500 });
    expect(a).not.toBe(b);
  });

  it("treats undefined contentHash as a stable sentinel", () => {
    const a = computeCacheKey({
      ...baseInput,
      documents: [{ id: "doc1", contentHash: undefined }],
    });
    const b = computeCacheKey({
      ...baseInput,
      documents: [{ id: "doc1", contentHash: undefined }],
    });
    expect(a).toBe(b);
  });

  it("differs for same doc with/without contentHash", () => {
    const withHash = computeCacheKey({
      ...baseInput,
      documents: [{ id: "doc1", contentHash: "abc" }],
    });
    const without = computeCacheKey({
      ...baseInput,
      documents: [{ id: "doc1", contentHash: undefined }],
    });
    expect(withHash).not.toBe(without);
  });
});
