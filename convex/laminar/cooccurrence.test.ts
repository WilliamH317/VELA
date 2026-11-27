import { describe, it, expect } from "vitest";
import {
  buildCoOccurrenceFromSessions,
  normalizeCoOccurrences,
  suggestRelated,
  computeMultiUserCoAccess,
} from "./cooccurrence";

// ---------------------------------------------------------------------------
// buildCoOccurrenceFromSessions
// ---------------------------------------------------------------------------

describe("buildCoOccurrenceFromSessions", () => {
  it("counts document pairs that co-occur in the same session", () => {
    const sessions = new Map([
      ["s1", ["docA", "docB", "docC"]],
      ["s2", ["docA", "docB"]],
      ["s3", ["docC", "docD"]],
    ]);
    const counts = buildCoOccurrenceFromSessions(sessions);
    // docA|docB appears in s1 and s2 = 2
    expect(counts.get("docA|docB")).toBe(2);
    // docA|docC appears in s1 only = 1
    expect(counts.get("docA|docC")).toBe(1);
    // docC|docD appears in s3 only = 1
    expect(counts.get("docC|docD")).toBe(1);
  });

  it("uses canonical key order (lexicographic)", () => {
    const sessions = new Map([
      ["s1", ["docZ", "docA"]],
    ]);
    const counts = buildCoOccurrenceFromSessions(sessions);
    expect(counts.has("docA|docZ")).toBe(true);
    expect(counts.has("docZ|docA")).toBe(false);
  });

  it("ignores single-document sessions", () => {
    const sessions = new Map([
      ["s1", ["docA"]],
      ["s2", ["docB"]],
    ]);
    const counts = buildCoOccurrenceFromSessions(sessions);
    expect(counts.size).toBe(0);
  });

  it("deduplicates documents within a session", () => {
    const sessions = new Map([
      ["s1", ["docA", "docA", "docB"]],
    ]);
    const counts = buildCoOccurrenceFromSessions(sessions);
    expect(counts.get("docA|docB")).toBe(1);
    // Should not create docA|docA self-pair
    expect(counts.has("docA|docA")).toBe(false);
  });

  it("handles empty sessions map", () => {
    const counts = buildCoOccurrenceFromSessions(new Map());
    expect(counts.size).toBe(0);
  });

  it("handles session with many documents (combinatorial pairs)", () => {
    // 4 docs = C(4,2) = 6 pairs
    const sessions = new Map([
      ["s1", ["a", "b", "c", "d"]],
    ]);
    const counts = buildCoOccurrenceFromSessions(sessions);
    expect(counts.size).toBe(6);
  });
});

// ---------------------------------------------------------------------------
// normalizeCoOccurrences
// ---------------------------------------------------------------------------

describe("normalizeCoOccurrences", () => {
  it("normalizes counts by total sessions", () => {
    const counts = new Map([
      ["docA|docB", 5],
      ["docA|docC", 2],
    ]);
    const pairs = normalizeCoOccurrences(counts, 10);
    const ab = pairs.find((p) => p.documentA === "docA" && p.documentB === "docB");
    expect(ab!.strength).toBeCloseTo(0.5);
    expect(ab!.count).toBe(5);
  });

  it("sorts by strength descending", () => {
    const counts = new Map([
      ["docA|docB", 1],
      ["docC|docD", 5],
      ["docE|docF", 3],
    ]);
    const pairs = normalizeCoOccurrences(counts, 10);
    expect(pairs[0]!.strength).toBeGreaterThanOrEqual(pairs[1]!.strength);
    expect(pairs[1]!.strength).toBeGreaterThanOrEqual(pairs[2]!.strength);
  });

  it("handles zero total sessions (safe denominator)", () => {
    const counts = new Map([["docA|docB", 1]]);
    const pairs = normalizeCoOccurrences(counts, 0);
    expect(pairs[0]!.strength).toBe(1); // 1 / max(0, 1) = 1
  });

  it("handles empty counts", () => {
    expect(normalizeCoOccurrences(new Map(), 10)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// suggestRelated
// ---------------------------------------------------------------------------

describe("suggestRelated", () => {
  const pairs = normalizeCoOccurrences(
    new Map([
      ["docA|docB", 5],
      ["docA|docC", 3],
      ["docA|docD", 2],
      ["docA|docE", 1],
      ["docA|docF", 1],
      ["docA|docG", 1],
      ["docB|docC", 4],
    ]),
    10
  );

  it("returns related documents for a target", () => {
    const suggestions = suggestRelated("docA", pairs);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions[0]!.documentId).toBeDefined();
    expect(suggestions[0]!.strength).toBeGreaterThan(0);
  });

  it("caps at 5 suggestions", () => {
    const suggestions = suggestRelated("docA", pairs);
    expect(suggestions.length).toBeLessThanOrEqual(5);
  });

  it("returns suggestions sorted by strength (inherited from pairs)", () => {
    const suggestions = suggestRelated("docA", pairs);
    for (let i = 1; i < suggestions.length; i++) {
      expect(suggestions[i - 1]!.strength).toBeGreaterThanOrEqual(
        suggestions[i]!.strength
      );
    }
  });

  it("returns empty array for document with no co-occurrences", () => {
    expect(suggestRelated("docX", pairs)).toEqual([]);
  });

  it("works when target is documentB in the pair", () => {
    const suggestions = suggestRelated("docB", pairs);
    const docARelated = suggestions.find((s) => s.documentId === "docA");
    expect(docARelated).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// computeMultiUserCoAccess
// ---------------------------------------------------------------------------

describe("computeMultiUserCoAccess", () => {
  it("detects cross-user co-access within time windows", () => {
    const baseTime = 1_000_000;
    const events = [
      { documentId: "docA", userId: "user1", timestamp: baseTime },
      { documentId: "docB", userId: "user2", timestamp: baseTime + 1000 },
    ];
    const result = computeMultiUserCoAccess(events);
    // docA and docB accessed by different users in same 5-min window
    expect(result.size).toBeGreaterThan(0);
  });

  it("ignores same-user co-access", () => {
    const baseTime = 1_000_000;
    const events = [
      { documentId: "docA", userId: "user1", timestamp: baseTime },
      { documentId: "docB", userId: "user1", timestamp: baseTime + 1000 },
    ];
    const result = computeMultiUserCoAccess(events);
    expect(result.size).toBe(0);
  });

  it("returns empty map for empty events", () => {
    expect(computeMultiUserCoAccess([]).size).toBe(0);
  });

  it("uses canonical key ordering (smaller ID first)", () => {
    const baseTime = 1_000_000;
    const events = [
      { documentId: "z_doc", userId: "user1", timestamp: baseTime },
      { documentId: "a_doc", userId: "user2", timestamp: baseTime + 1000 },
    ];
    const result = computeMultiUserCoAccess(events);
    for (const key of result.keys()) {
      const [a, b] = key.split("_");
      // First part should be lexicographically smaller or equal
      // Note: the key format uses _ separator, and "a" < "z"
      expect(a! <= b!).toBe(true);
    }
  });

  it("filters out pairs below minimum strength threshold (0.05)", () => {
    // Create many windows so one pair's strength falls below threshold
    const events: Array<{ documentId: string; userId: string; timestamp: number }> = [];
    const windowMs = 300_000;
    // 20 windows with multi-user activity on different docs
    for (let w = 0; w < 20; w++) {
      events.push(
        { documentId: `doc${w}a`, userId: "user1", timestamp: w * windowMs },
        { documentId: `doc${w}b`, userId: "user2", timestamp: w * windowMs + 1000 }
      );
    }
    // Each pair appears in only 1/20 windows = 0.05 strength (exactly at threshold)
    const result = computeMultiUserCoAccess(events, windowMs);
    for (const strength of result.values()) {
      expect(strength).toBeGreaterThanOrEqual(0.05);
    }
  });

  it("respects custom session window", () => {
    const events = [
      { documentId: "docA", userId: "user1", timestamp: 0 },
      { documentId: "docB", userId: "user2", timestamp: 500 },
    ];
    // With 1000ms window, both events are in the same window
    const result1000 = computeMultiUserCoAccess(events, 1000);
    // With 100ms window, events are in different windows
    const result100 = computeMultiUserCoAccess(events, 100);
    expect(result1000.size).toBeGreaterThanOrEqual(result100.size);
  });
});
