import { describe, it, expect } from "vitest";
import {
  MarkdownProcessor,
  PdfProcessor,
  PlaintextProcessor,
  getProcessor,
  extractSignalsBatch,
} from "./processors";

// ---------------------------------------------------------------------------
// MarkdownProcessor
// ---------------------------------------------------------------------------

describe("MarkdownProcessor", () => {
  const processor = new MarkdownProcessor();

  it("extracts terms from markdown content", () => {
    const result = processor.extract("# Project Brief\n\nClient onboarding document for Acme Corp.");
    expect(result.terms.length).toBeGreaterThan(0);
    expect(result.sourceType).toBe("markdown");
  });

  it("strips markdown syntax from terms", () => {
    const result = processor.extract("## **Important** Meeting `Notes`\n\n- Item one\n- Item two");
    // Should not contain markdown characters
    for (const term of result.terms) {
      expect(term).not.toContain("#");
      expect(term).not.toContain("*");
      expect(term).not.toContain("`");
    }
  });

  it("assigns higher structural weight for well-structured docs", () => {
    const structured = processor.extract(
      "# Title\n## Section 1\n### Subsection\n- Item\n- Item\n```code```"
    );
    const flat = processor.extract("Just some plain text with no structure at all.");
    expect(structured.structuralWeight).toBeGreaterThan(flat.structuralWeight);
  });

  it("assigns higher authority score for docs with front matter", () => {
    const withFrontMatter = processor.extract("---\ntitle: Brief\n---\n# Content");
    const without = processor.extract("# Content\nSome text here.");
    expect(withFrontMatter.authorityScore).toBeGreaterThan(without.authorityScore);
  });

  it("computes density as ratio of unique terms to estimated tokens", () => {
    const result = processor.extract("Knowledge management platform for agency teams");
    expect(result.density).toBeGreaterThan(0);
    expect(result.density).toBeLessThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// PdfProcessor
// ---------------------------------------------------------------------------

describe("PdfProcessor", () => {
  const processor = new PdfProcessor();

  it("extracts terms from PDF-like text", () => {
    const result = processor.extract("EXECUTIVE SUMMARY\n\nThis document outlines the project scope.");
    expect(result.terms.length).toBeGreaterThan(0);
    expect(result.sourceType).toBe("pdf");
  });

  it("detects page numbers as structural signal", () => {
    const withPages = processor.extract("Content here\npage 1\nMore content\npage 2");
    const without = processor.extract("Content here without page indicators");
    expect(withPages.structuralWeight).toBeGreaterThanOrEqual(without.structuralWeight);
  });

  it("assigns higher authority for structured titles", () => {
    const withTitle = processor.extract(
      "Annual Report 2024 — Acme Corp\nThis report covers Q1-Q4 performance metrics " +
      "across all divisions including revenue growth and market expansion."
    );
    expect(withTitle.authorityScore).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// PlaintextProcessor
// ---------------------------------------------------------------------------

describe("PlaintextProcessor", () => {
  const processor = new PlaintextProcessor();

  it("extracts terms from plain text", () => {
    const result = processor.extract("Meeting notes from client call about project timeline");
    expect(result.terms.length).toBeGreaterThan(0);
    expect(result.sourceType).toBe("text");
  });

  it("assigns low authority score (0.1)", () => {
    const result = processor.extract("Some plain text content here");
    expect(result.authorityScore).toBe(0.1);
  });

  it("computes structural weight from paragraph count", () => {
    const multiParagraph = processor.extract(
      "Paragraph one content.\n\nParagraph two content.\n\nParagraph three."
    );
    const singleParagraph = processor.extract("Single paragraph.");
    expect(multiParagraph.structuralWeight).toBeGreaterThan(
      singleParagraph.structuralWeight
    );
  });
});

// ---------------------------------------------------------------------------
// getProcessor
// ---------------------------------------------------------------------------

describe("getProcessor", () => {
  it("returns MarkdownProcessor for 'markdown'", () => {
    expect(getProcessor("markdown")).toBeInstanceOf(MarkdownProcessor);
  });

  it("returns PdfProcessor for 'pdf'", () => {
    expect(getProcessor("pdf")).toBeInstanceOf(PdfProcessor);
  });

  it("returns PlaintextProcessor for 'text'", () => {
    expect(getProcessor("text")).toBeInstanceOf(PlaintextProcessor);
  });
});

// ---------------------------------------------------------------------------
// extractSignalsBatch
// ---------------------------------------------------------------------------

describe("extractSignalsBatch", () => {
  it("processes a batch of documents", () => {
    const docs = [
      { contentPlain: "# Project Brief\nClient deliverables", type: "markdown" as const },
      { contentPlain: "Meeting notes from standup", type: "text" as const },
      { contentPlain: "EXECUTIVE SUMMARY\npage 1", type: "pdf" as const },
    ];
    const results = extractSignalsBatch(docs);
    expect(results.length).toBe(3);
    expect(results[0]!.sourceType).toBe("markdown");
    expect(results[1]!.sourceType).toBe("text");
    expect(results[2]!.sourceType).toBe("pdf");
  });

  it("returns empty array for empty input", () => {
    expect(extractSignalsBatch([])).toEqual([]);
  });

  it("each result has all DocumentSignals fields", () => {
    const docs = [{ contentPlain: "Test content here", type: "text" as const }];
    const [result] = extractSignalsBatch(docs);
    expect(result).toHaveProperty("terms");
    expect(result).toHaveProperty("structuralWeight");
    expect(result).toHaveProperty("authorityScore");
    expect(result).toHaveProperty("density");
    expect(result).toHaveProperty("sourceType");
  });
});
