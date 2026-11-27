import { describe, it, expect } from "vitest";
import {
  filterRecent,
  checkLimit,
  recordRequest,
} from "./rateLimitCore";

const MINUTE = 60_000;

describe("filterRecent", () => {
  it("returns empty when input is empty", () => {
    expect(filterRecent([], MINUTE, 1000)).toEqual([]);
  });

  it("keeps timestamps within window", () => {
    const now = 10_000;
    const ts = [9_500, 9_800, 9_999];
    expect(filterRecent(ts, MINUTE, now)).toEqual([9_500, 9_800, 9_999]);
  });

  it("drops timestamps older than window", () => {
    const now = 10_000;
    // window=1000ms, cutoff=9000
    const ts = [8_000, 9_500, 9_800];
    expect(filterRecent(ts, 1000, now)).toEqual([9_500, 9_800]);
  });

  it("does not mutate input", () => {
    const ts = [1, 2, 3];
    filterRecent(ts, 1000, 1000);
    expect(ts).toEqual([1, 2, 3]);
  });
});

describe("checkLimit", () => {
  it("allows when empty", () => {
    const r = checkLimit([], 10, MINUTE, 1000);
    expect(r).toEqual({ allowed: true, currentCount: 0, retryAfterMs: 0 });
  });

  it("allows under the limit", () => {
    const now = 10_000;
    const ts = [9_000, 9_500, 9_800]; // 3 within window
    const r = checkLimit(ts, 10, MINUTE, now);
    expect(r.allowed).toBe(true);
    expect(r.currentCount).toBe(3);
  });

  it("rejects at exactly the limit", () => {
    const now = 10_000;
    const ts = Array.from({ length: 10 }, (_, i) => now - i * 100);
    const r = checkLimit(ts, 10, MINUTE, now);
    expect(r.allowed).toBe(false);
    expect(r.currentCount).toBe(10);
  });

  it("computes retryAfterMs from oldest in-window timestamp", () => {
    const now = 10_000;
    // oldest is 9500, window 1000 → expires at 10500
    const ts = [9_500, 9_800, 9_900, 9_999];
    const r = checkLimit(ts, 4, 1000, now);
    expect(r.allowed).toBe(false);
    expect(r.retryAfterMs).toBe(500); // 10500 - 10000
  });

  it("ignores expired timestamps when checking", () => {
    const now = 10_000;
    // window 1000ms: only the last 2 are recent
    const ts = [0, 100, 9_500, 9_800];
    const r = checkLimit(ts, 3, 1000, now);
    expect(r.allowed).toBe(true);
    expect(r.currentCount).toBe(2);
  });

  it("retryAfterMs is never negative", () => {
    const now = 10_000;
    const ts = [9_999];
    const r = checkLimit(ts, 1, 100, now);
    // oldest=9999, expires at 10099 → retry = 99
    expect(r.retryAfterMs).toBeGreaterThanOrEqual(0);
  });
});

describe("recordRequest", () => {
  it("appends current time", () => {
    const next = recordRequest([], MINUTE, 5_000);
    expect(next).toEqual([5_000]);
  });

  it("drops expired then appends", () => {
    const next = recordRequest([0, 100, 9_500], 1000, 10_000);
    expect(next).toEqual([9_500, 10_000]);
  });

  it("preserves insertion order (oldest first)", () => {
    const ts = [9_900, 9_950, 9_999];
    const next = recordRequest(ts, MINUTE, 10_000);
    expect(next).toEqual([9_900, 9_950, 9_999, 10_000]);
  });
});

describe("sliding window behavior", () => {
  it("10 requests in 10s then wait 60s allows 10 more", () => {
    const limit = 10;
    const window = 60_000;
    let ts: number[] = [];
    let now = 1_000;

    // Burst 10 within limit
    for (let i = 0; i < 10; i++) {
      const check = checkLimit(ts, limit, window, now);
      expect(check.allowed).toBe(true);
      ts = recordRequest(ts, window, now);
      now += 100; // 100ms apart
    }

    // 11th request rejected
    const rejected = checkLimit(ts, limit, window, now);
    expect(rejected.allowed).toBe(false);

    // Jump past the window
    now += 61_000;
    const retry = checkLimit(ts, limit, window, now);
    expect(retry.allowed).toBe(true);
    expect(retry.currentCount).toBe(0);
  });
});
