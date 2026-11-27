/**
 * Request-level rate limiter (Phase 4).
 *
 * Distinct from the monthly quota in users.queriesThisMonth (billing tier).
 * This is velocity-based protection against runaway Claude API costs and
 * abuse. Mutations are atomic — TOCTOU-safe.
 *
 * Usage from an action:
 *   await ctx.runMutation(internal.rateLimit.check, {
 *     userId: identity.subject,
 *     buckets: [
 *       { action: "lighthouse.minute", limit: 10, windowMs: 60_000 },
 *       { action: "lighthouse.hour",   limit: 60, windowMs: 3_600_000 },
 *     ],
 *   });
 */

import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { checkLimit, recordRequest } from "./lib/rateLimitCore";

const bucketValidator = v.object({
  action: v.string(),
  limit: v.number(),
  windowMs: v.number(),
});

export const check = internalMutation({
  args: {
    userId: v.string(),
    buckets: v.array(bucketValidator),
  },
  handler: async (ctx, { userId, buckets }) => {
    const now = Date.now();

    // Read all buckets in parallel
    const rows = await Promise.all(
      buckets.map((b) =>
        ctx.db
          .query("rateLimits")
          .withIndex("by_user_action", (q) =>
            q.eq("userId", userId).eq("action", b.action),
          )
          .unique(),
      ),
    );

    // First pass — check every bucket without mutating state
    for (const [i, bucket] of buckets.entries()) {
      const existing = rows[i];
      const timestamps = existing?.timestamps ?? [];
      const result = checkLimit(timestamps, bucket.limit, bucket.windowMs, now);
      if (!result.allowed) {
        return {
          allowed: false as const,
          action: bucket.action,
          retryAfterMs: result.retryAfterMs,
          currentCount: result.currentCount,
          limit: bucket.limit,
        };
      }
    }

    // All passed — record the request in every bucket
    await Promise.all(
      buckets.map(async (bucket, i) => {
        const existing = rows[i];
        const timestamps = existing?.timestamps ?? [];
        const nextTimestamps = recordRequest(timestamps, bucket.windowMs, now);
        if (existing) {
          await ctx.db.patch(existing._id, {
            timestamps: nextTimestamps,
            updatedAt: now,
          });
        } else {
          await ctx.db.insert("rateLimits", {
            userId,
            action: bucket.action,
            timestamps: nextTimestamps,
            updatedAt: now,
          });
        }
      }),
    );

    return { allowed: true as const };
  },
});
