/**
 * Pure TS rate-limit core. Zero Convex imports.
 *
 * Sliding-window log: a list of request timestamps is filtered to the
 * active window on each check. More accurate than fixed-window at the
 * cost of storing up to `limit` timestamps per (user, action).
 */

export interface RateLimitCheck {
  allowed: boolean;
  currentCount: number;
  retryAfterMs: number;
}

/**
 * Drop timestamps older than `windowMs` relative to `now`.
 * Returns a new array; does not mutate.
 */
export function filterRecent(
  timestamps: number[],
  windowMs: number,
  now: number,
): number[] {
  const cutoff = now - windowMs;
  return timestamps.filter((t) => t > cutoff);
}

/**
 * Decide whether a new request is allowed.
 * Returns retryAfterMs = 0 when allowed, else ms until oldest
 * in-window timestamp expires.
 */
export function checkLimit(
  timestamps: number[],
  limit: number,
  windowMs: number,
  now: number,
): RateLimitCheck {
  const recent = filterRecent(timestamps, windowMs, now);
  if (recent.length < limit) {
    return { allowed: true, currentCount: recent.length, retryAfterMs: 0 };
  }
  // recent.length >= limit >= 1, so recent[0] is defined
  const oldest = recent[0]!;
  const retryAfterMs = Math.max(0, oldest + windowMs - now);
  return { allowed: false, currentCount: recent.length, retryAfterMs };
}

/**
 * After a successful check, compute the new timestamps array
 * (filtered window + current time). Caller persists this.
 */
export function recordRequest(
  timestamps: number[],
  windowMs: number,
  now: number,
): number[] {
  const recent = filterRecent(timestamps, windowMs, now);
  return [...recent, now];
}
