/**
 * Dead-letter queue for scheduled Convex actions (Phase 6).
 *
 * When a background job exhausts its retry budget, its final failure is
 * recorded here — durable, indexed, and inspectable from the admin UI.
 * Sentry + structured logs already capture each individual attempt;
 * this table answers the operational question "what needs human attention
 * right now?" without having to grep logs.
 *
 * Writes always happen from the failing action's handler (not from a
 * generic wrapper) because Convex actions need their own function
 * references for scheduler.runAfter — a generic retry wrapper isn't
 * idiomatic. Callers use convex/lib/retry.ts for the backoff math.
 */

import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";

export const recordDeadLetter = internalMutation({
  args: {
    jobName: v.string(),
    args: v.string(), // JSON-serialized original args
    lastError: v.string(),
    attempts: v.number(),
    firstAttemptAt: v.number(),
    userId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.insert("deadLetterJobs", {
      jobName: args.jobName,
      args: args.args,
      lastError: args.lastError,
      attempts: args.attempts,
      firstAttemptAt: args.firstAttemptAt,
      lastAttemptAt: now,
      ...(args.userId !== undefined ? { userId: args.userId } : {}),
    });
  },
});

/**
 * List unresolved dead-letter entries, newest first.
 * Optionally filter by jobName for targeted inspection.
 */
export const listDeadLetters = internalQuery({
  args: {
    jobName: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { jobName, limit = 50 }) => {
    const query = jobName
      ? ctx.db
          .query("deadLetterJobs")
          .withIndex("by_job_name", (q) => q.eq("jobName", jobName))
      : ctx.db.query("deadLetterJobs").withIndex("by_last_attempt");

    const rows = await query.order("desc").take(limit);
    return rows.filter((r) => r.resolvedAt === undefined);
  },
});

/**
 * Mark a dead-letter entry as resolved. Does not delete the row —
 * keeps the audit trail for postmortems.
 */
export const markResolved = internalMutation({
  args: { id: v.id("deadLetterJobs") },
  handler: async (ctx, { id }) => {
    await ctx.db.patch(id, { resolvedAt: Date.now() });
  },
});
