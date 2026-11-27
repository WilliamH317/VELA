import { describe, it, expect } from "vitest";
import {
  computeBackoffMs,
  isTerminalAttempt,
  DEFAULT_RETRY_POLICY,
  type RetryPolicy,
} from "./retry";

describe("computeBackoffMs", () => {
  // Deterministic RNG stuck at 0.5 → jitter delta = 0
  const noJitterRng = () => 0.5;

  it("returns 0 for attempt < 1", () => {
    expect(computeBackoffMs(0, DEFAULT_RETRY_POLICY, noJitterRng)).toBe(0);
    expect(computeBackoffMs(-1, DEFAULT_RETRY_POLICY, noJitterRng)).toBe(0);
  });

  it("doubles backoff each attempt (without jitter)", () => {
    expect(computeBackoffMs(1, DEFAULT_RETRY_POLICY, noJitterRng)).toBe(1000);
    expect(computeBackoffMs(2, DEFAULT_RETRY_POLICY, noJitterRng)).toBe(2000);
    expect(computeBackoffMs(3, DEFAULT_RETRY_POLICY, noJitterRng)).toBe(4000);
    expect(computeBackoffMs(4, DEFAULT_RETRY_POLICY, noJitterRng)).toBe(8000);
  });

  it("caps at maxMs", () => {
    // 2^20 * 1000 = ~1 billion ms, should cap at 60_000
    expect(computeBackoffMs(20, DEFAULT_RETRY_POLICY, noJitterRng)).toBe(60_000);
  });

  it("applies jitter within +/- jitterRatio", () => {
    const policy: RetryPolicy = {
      maxAttempts: 10,
      baseMs: 1000,
      maxMs: 60_000,
      jitterRatio: 0.2,
    };
    // attempt 2 → base backoff 2000ms, jitter range +/- 400ms → [1600, 2400]
    for (let i = 0; i < 100; i++) {
      const rng = () => Math.random();
      const result = computeBackoffMs(2, policy, rng);
      expect(result).toBeGreaterThanOrEqual(1600);
      expect(result).toBeLessThanOrEqual(2400);
    }
  });

  it("max-jitter rng produces max boundary", () => {
    const maxJitterRng = () => 1; // delta = +jitterRatio * capped
    // attempt 1 → 1000 * (1 + 0.2) = 1200
    expect(computeBackoffMs(1, DEFAULT_RETRY_POLICY, maxJitterRng)).toBe(1200);
  });

  it("min-jitter rng produces min boundary", () => {
    const minJitterRng = () => 0; // delta = -jitterRatio * capped
    // attempt 1 → 1000 * (1 - 0.2) = 800
    expect(computeBackoffMs(1, DEFAULT_RETRY_POLICY, minJitterRng)).toBe(800);
  });

  it("never returns negative values", () => {
    const aggressivePolicy: RetryPolicy = {
      maxAttempts: 3,
      baseMs: 100,
      maxMs: 60_000,
      jitterRatio: 2.0, // intentionally > 1 to test clamp
    };
    const minJitterRng = () => 0;
    expect(
      computeBackoffMs(1, aggressivePolicy, minJitterRng),
    ).toBeGreaterThanOrEqual(0);
  });

  it("respects custom policy maxMs", () => {
    const tightPolicy: RetryPolicy = {
      maxAttempts: 10,
      baseMs: 1000,
      maxMs: 3000,
      jitterRatio: 0,
    };
    expect(computeBackoffMs(1, tightPolicy, noJitterRng)).toBe(1000);
    expect(computeBackoffMs(2, tightPolicy, noJitterRng)).toBe(2000);
    expect(computeBackoffMs(3, tightPolicy, noJitterRng)).toBe(3000); // capped
    expect(computeBackoffMs(10, tightPolicy, noJitterRng)).toBe(3000); // still capped
  });
});

describe("isTerminalAttempt", () => {
  it("returns false before max", () => {
    expect(isTerminalAttempt(1, DEFAULT_RETRY_POLICY)).toBe(false);
    expect(isTerminalAttempt(2, DEFAULT_RETRY_POLICY)).toBe(false);
  });

  it("returns true at max", () => {
    // DEFAULT_RETRY_POLICY.maxAttempts = 3
    expect(isTerminalAttempt(3, DEFAULT_RETRY_POLICY)).toBe(true);
  });

  it("returns true beyond max", () => {
    expect(isTerminalAttempt(4, DEFAULT_RETRY_POLICY)).toBe(true);
    expect(isTerminalAttempt(99, DEFAULT_RETRY_POLICY)).toBe(true);
  });

  it("respects custom policy maxAttempts", () => {
    const policy: RetryPolicy = {
      maxAttempts: 5,
      baseMs: 1000,
      maxMs: 60_000,
      jitterRatio: 0.2,
    };
    expect(isTerminalAttempt(4, policy)).toBe(false);
    expect(isTerminalAttempt(5, policy)).toBe(true);
  });
});
