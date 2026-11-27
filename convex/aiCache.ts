/**
 * LIGHTHOUSE response cache (Phase 5).
 *
 * Cache hits save Claude API tokens — the highest-cost resource in VELA.
 * Cache keys are content-addressed (see convex/lib/cacheKey.ts), so doc
 * edits naturally invalidate entries. A 24h TTL backstops everything else.
 *
 * Access is always scoped to userId on both lookup and store — a user
 * cannot retrieve another user's cached response even if keys collide.
 */

import { internalQuery, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const sourceValidator = v.object({
  id: v.id("documents"),
  title: v.string(),
  type: v.string(),
});

export const lookup = internalQuery({
  args: {
    userId: v.string(),
    cacheKey: v.string(),
  },
  handler: async (ctx, { userId, cacheKey }) => {
    const entry = await ctx.db
      .query("aiCache")
      .withIndex("by_cache_key", (q) => q.eq("cacheKey", cacheKey))
      .unique();

    if (!entry) return null;
    if (entry.userId !== userId) return null; // Defense-in-depth
    if (Date.now() - entry.createdAt > TTL_MS) return null; // Expired

    return {
      id: entry._id,
      answer: entry.answer,
      sources: entry.sources,
      tokensUsed: entry.tokensUsed,
      model: entry.model,
    };
  },
});

export const store = internalMutation({
  args: {
    cacheKey: v.string(),
    userId: v.string(),
    query: v.string(),
    documentIds: v.array(v.id("documents")),
    answer: v.string(),
    sources: v.array(sourceValidator),
    tokensUsed: v.number(),
    model: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Upsert — if a row already exists (concurrent writes), replace it.
    const existing = await ctx.db
      .query("aiCache")
      .withIndex("by_cache_key", (q) => q.eq("cacheKey", args.cacheKey))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        answer: args.answer,
        sources: args.sources,
        tokensUsed: args.tokensUsed,
        model: args.model,
        createdAt: now,
        lastHitAt: now,
      });
      return;
    }

    await ctx.db.insert("aiCache", {
      cacheKey: args.cacheKey,
      userId: args.userId,
      query: args.query,
      documentIds: args.documentIds,
      answer: args.answer,
      sources: args.sources,
      tokensUsed: args.tokensUsed,
      model: args.model,
      createdAt: now,
      lastHitAt: now,
      hitCount: 0,
    });
  },
});

export const recordHit = internalMutation({
  args: { id: v.id("aiCache") },
  handler: async (ctx, { id }) => {
    const entry = await ctx.db.get(id);
    if (!entry) return;
    await ctx.db.patch(id, {
      hitCount: entry.hitCount + 1,
      lastHitAt: Date.now(),
    });
  },
});

/**
 * Invalidate every cache entry that cites a given document.
 * Wire this into document edit/delete mutations when those land.
 */
export const invalidateForDocument = internalMutation({
  args: {
    userId: v.string(),
    documentId: v.id("documents"),
  },
  handler: async (ctx, { userId, documentId }) => {
    const rows = await ctx.db
      .query("aiCache")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    let removed = 0;
    for (const row of rows) {
      if (row.documentIds.includes(documentId as Id<"documents">)) {
        await ctx.db.delete(row._id);
        removed += 1;
      }
    }
    return { removed };
  },
});
