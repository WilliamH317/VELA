/**
 * Pure TS retry policy helpers for scheduled Convex actions.
 * Zero Convex imports — safe to import from any convex/ file and test
 * directly with vitest.
 *
 * Strategy: exponential backoff with bounded jitter. Jitter prevents the
 * "thundering herd" problem where many concurrent jobs all retry in
 * lockstep after a downstream outage and re-saturate the recovering
 * service the instant it comes back.
 */

export interface RetryPolicy {
  maxAttempts: number;
  baseMs: number;
  maxMs: number;
  jitterRatio: number; // 0..1 — fraction of backoff added as +/- jitter
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 3,
  baseMs: 1000, // 1s
  maxMs: 60_000, // 1 min
  jitterRatio: 0.2, // +/- 20%
};

/**
 * Compute the delay before the next retry attempt.
 *
 * @param attempt  The attempt that just FAILED (1-indexed). A return value
 *                 is the delay before attempt + 1 runs.
 * @param policy   Retry policy (defaults to DEFAULT_RETRY_POLICY).
 * @param rng      Optional RNG for deterministic testing. Defaults to Math.random.
 *
 * @returns Delay in ms, clamped to [0, policy.maxMs].
 *
 * Formula: min(baseMs * 2^(attempt-1), maxMs) * (1 +/- jitterRatio)
 *
 * Examples with defaults (baseMs=1000, jitter=0.2):
 *   attempt 1 fails → ~1000ms (+/- 200ms)
 *   attempt 2 fails → ~2000ms (+/- 400ms)
 *   attempt 3 fails → ~4000ms (+/- 800ms)
 *   attempt 10 fails → ~60000ms (capped)
 */
export function computeBackoffMs(
  attempt: number,
  policy: RetryPolicy = DEFAULT_RETRY_POLICY,
  rng: () => number = Math.random,
): number {
  if (attempt < 1) return 0;

  const exponent = attempt - 1;
  const exponential = policy.baseMs * Math.pow(2, exponent);
  const capped = Math.min(exponential, policy.maxMs);

  // Bounded jitter: [-jitterRatio, +jitterRatio] of capped backoff
  const jitterDelta = capped * policy.jitterRatio * (rng() * 2 - 1);
  const withJitter = capped + jitterDelta;

  return Math.max(0, Math.min(policy.maxMs, withJitter));
}

/**
 * Returns true if the failed attempt was the last one allowed under policy.
 * When true, the caller should dead-letter rather than retry.
 */
export function isTerminalAttempt(
  attempt: number,
  policy: RetryPolicy = DEFAULT_RETRY_POLICY,
): boolean {
  return attempt >= policy.maxAttempts;
}
