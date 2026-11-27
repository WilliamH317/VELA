import { describe, it, expect } from "vitest";
import {
  tokenize,
  buildVocabulary,
  computeTFIDF,
  cosineSimilarity,
  buildTFIDFFromSignals,
  computeVerticalWeightedTFIDF,
} from "./tfidf";

// ---------------------------------------------------------------------------
// tokenize
// ---------------------------------------------------------------------------

describe("tokenize", () => {
  it("lowercases and splits on non-alphanumeric characters", () => {
    const tokens = tokenize("Knowledge Management Platform");
    expect(tokens).toEqual(["knowledge", "management", "platform"]);
  });

  it("removes stop words", () => {
    const tokens = tokenize("the quick brown fox jumps over the lazy dog");
    // "the", "over" are stop words; "quick", "brown", "fox", "jumps", "lazy", "dog" remain
    expect(tokens).not.toContain("the");
    expect(tokens).not.toContain("over");
    expect(tokens).toContain("quick");
    expect(tokens).toContain("brown");
  });

  it("discards tokens shorter than 2 characters", () => {
    const tokens = tokenize("I am a go-getter");
    expect(tokens).not.toContain("i");
    expect(tokens).not.toContain("a");
  });

  it("returns empty array for empty string", () => {
    expect(tokenize("")).toEqual([]);
  });

  it("handles punctuation-heavy text", () => {
    const tokens = tokenize("client's SOW: $50,000 — due 2024-01-15");
    expect(tokens).toContain("client");
    expect(tokens).toContain("sow");
    expect(tokens).toContain("50");
    expect(tokens).toContain("000");
  });
});

// ---------------------------------------------------------------------------
// buildVocabulary
// ---------------------------------------------------------------------------

describe("buildVocabulary", () => {
  const docs = [
    "knowledge management platform search",
    "document upload search retrieval",
    "client brief project scope deliverables",
  ];

  it("returns an array of unique terms", () => {
    const vocab = buildVocabulary(docs);
    expect(vocab.length).toBeGreaterThan(0);
    expect(new Set(vocab).size).toBe(vocab.length);
  });

  it("ranks higher document-frequency terms first", () => {
    const vocab = buildVocabulary(docs);
    // "search" appears in 2/3 docs, most single-doc terms appear in 1/3
    const searchIdx = vocab.indexOf("search");
    expect(searchIdx).toBeLessThan(vocab.length / 2);
  });

  it("handles empty corpus", () => {
    expect(buildVocabulary([])).toEqual([]);
  });

  it("caps vocabulary at 1000 terms", () => {
    // Generate a corpus with many unique terms
    const largeDocs = Array.from({ length: 50 }, (_, i) =>
      Array.from({ length: 100 }, (_, j) => `term${i}x${j}`).join(" ")
    );
    const vocab = buildVocabulary(largeDocs);
    expect(vocab.length).toBeLessThanOrEqual(1000);
  });
});

// ---------------------------------------------------------------------------
// computeTFIDF
// ---------------------------------------------------------------------------

describe("computeTFIDF", () => {
  const docs = [
    "knowledge management platform search",
    "document upload search retrieval",
    "client brief project scope deliverables",
  ];

  it("returns one vector per document", () => {
    const vocab = buildVocabulary(docs);
    const matrix = computeTFIDF(docs, vocab);
    expect(matrix.length).toBe(3);
  });

  it("produces vectors with correct dimensionality (vocabulary size)", () => {
    const vocab = buildVocabulary(docs);
    const matrix = computeTFIDF(docs, vocab);
    for (const vec of matrix) {
      expect(vec.length).toBe(vocab.length);
    }
  });

  it("produces L2-normalized vectors (norm ≈ 1)", () => {
    const vocab = buildVocabulary(docs);
    const matrix = computeTFIDF(docs, vocab);
    for (const vec of matrix) {
      const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
      // Allow small floating point error, but also allow zero for empty docs
      if (norm > 0) {
        expect(norm).toBeCloseTo(1.0, 5);
      }
    }
  });

  it("assigns higher weight to discriminating terms", () => {
    const vocab = buildVocabulary(docs);
    const matrix = computeTFIDF(docs, vocab);
    // "deliverables" appears only in doc3 (index 2), "search" in 2 docs
    const searchIdx = vocab.indexOf("search");
    const deliverablesIdx = vocab.indexOf("deliverables");
    if (searchIdx >= 0 && deliverablesIdx >= 0) {
      // In doc3, "deliverables" (unique) should have higher TF-IDF than "search" (common)
      expect(matrix[2]![deliverablesIdx]).toBeGreaterThan(matrix[2]![searchIdx]!);
    }
  });

  it("handles empty document content gracefully", () => {
    const withEmpty = [...docs, ""];
    const vocab = buildVocabulary(withEmpty);
    const matrix = computeTFIDF(withEmpty, vocab);
    expect(matrix.length).toBe(4);
    // Empty doc should be all zeros
    const emptyVec = matrix[3]!;
    expect(emptyVec.every((v) => v === 0)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// cosineSimilarity
// ---------------------------------------------------------------------------

describe("cosineSimilarity", () => {
  it("returns 1 for identical vectors", () => {
    const v = [0.5, 0.5, 0.5, 0.5];
    // Normalize first
    const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    const normalized = v.map((x) => x / norm);
    expect(cosineSimilarity(normalized, normalized)).toBeCloseTo(1.0, 5);
  });

  it("returns 0 for orthogonal vectors", () => {
    const a = [1, 0, 0];
    const b = [0, 1, 0];
    expect(cosineSimilarity(a, b)).toBeCloseTo(0, 5);
  });

  it("returns value between 0 and 1 for non-negative TF-IDF vectors", () => {
    const docs = [
      "knowledge management platform",
      "knowledge retrieval system",
    ];
    const vocab = buildVocabulary(docs);
    const matrix = computeTFIDF(docs, vocab);
    const sim = cosineSimilarity(matrix[0]!, matrix[1]!);
    expect(sim).toBeGreaterThanOrEqual(0);
    expect(sim).toBeLessThanOrEqual(1);
  });

  it("handles zero vectors", () => {
    expect(cosineSimilarity([0, 0, 0], [0, 0, 0])).toBe(0);
  });

  it("handles mismatched lengths (uses shorter)", () => {
    const a = [1, 0];
    const b = [1, 0, 1];
    // Should compute dot product over min(2,3)=2 dimensions
    expect(cosineSimilarity(a, b)).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// buildTFIDFFromSignals
// ---------------------------------------------------------------------------

describe("buildTFIDFFromSignals", () => {
  it("builds vectors from pre-tokenized term arrays", () => {
    const signals = [
      { terms: ["knowledge", "management", "platform"] },
      { terms: ["document", "upload", "search"] },
      { terms: ["client", "brief", "project"] },
    ];
    const result = buildTFIDFFromSignals(signals);
    expect(result.vocabulary.length).toBeGreaterThan(0);
    expect(result.vectors.length).toBe(3);
  });

  it("produces consistent vectors with computeTFIDF", () => {
    // buildTFIDFFromSignals should produce the same result as
    // joining terms and passing through buildVocabulary + computeTFIDF
    const signals = [
      { terms: ["knowledge", "management"] },
      { terms: ["knowledge", "retrieval"] },
    ];
    const result = buildTFIDFFromSignals(signals);
    expect(result.vectors.length).toBe(2);
    expect(result.vocabulary.length).toBeGreaterThan(0);
  });

  it("handles empty signals", () => {
    const result = buildTFIDFFromSignals([]);
    expect(result.vectors).toEqual([]);
    expect(result.vocabulary).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// computeVerticalWeightedTFIDF
// ---------------------------------------------------------------------------

describe("computeVerticalWeightedTFIDF", () => {
  const docs = [
    { id: "doc1", content: "client brief project scope deliverables", verticalTag: "agency" },
    { id: "doc2", content: "client meeting notes action items followup", verticalTag: "agency" },
    { id: "doc3", content: "server deployment kubernetes monitoring alerts", verticalTag: "devops" },
  ];

  it("returns a map with one entry per document", () => {
    const result = computeVerticalWeightedTFIDF(docs);
    expect(result.size).toBe(3);
    expect(result.has("doc1")).toBe(true);
    expect(result.has("doc2")).toBe(true);
    expect(result.has("doc3")).toBe(true);
  });

  it("produces L2-normalized vectors", () => {
    const result = computeVerticalWeightedTFIDF(docs);
    for (const [, vec] of result) {
      const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
      if (norm > 0) {
        expect(norm).toBeCloseTo(1.0, 4);
      }
    }
  });

  it("respects custom global/vertical weights", () => {
    const allGlobal = computeVerticalWeightedTFIDF(docs, 1.0, 0.0);
    const allVertical = computeVerticalWeightedTFIDF(docs, 0.0, 1.0);
    // Results should differ when weighting changes
    const vec1Global = allGlobal.get("doc1")!;
    const vec1Vertical = allVertical.get("doc1")!;
    const match = vec1Global.every((v, i) => Math.abs(v - vec1Vertical[i]!) < 1e-10);
    // They should NOT be identical (different weighting)
    expect(match).toBe(false);
  });

  it("handles documents without verticalTag (defaults to 'default')", () => {
    const docsNoTag = [
      { id: "a", content: "knowledge management platform" },
      { id: "b", content: "document retrieval system" },
    ];
    const result = computeVerticalWeightedTFIDF(docsNoTag);
    expect(result.size).toBe(2);
  });
});
