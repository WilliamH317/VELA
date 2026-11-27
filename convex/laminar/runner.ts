/**
 * LAMINAR CONVEX LAYER — PERSISTENCE & ORCHESTRATION
 *
 * BOUNDARY RULE: This file must NEVER contain:
 *   - Inline math (TF-IDF, K-Means, softmax, cosine similarity)
 *   - Direct ctx.db.query("documents") calls
 *     -> Use internal.documents.getForLaminar instead
 *
 * This layer: reads documents via bridge query, calls pure math functions,
 * persists results to Convex tables, schedules follow-up tasks.
 *
 * SC2 Principle: Separation of Concerns (Game Loop vs. Game Logic)
 */

import { internalMutation, internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";
import { createLogger } from "../lib/log";
import {
  DEFAULT_RETRY_POLICY,
  computeBackoffMs,
  isTerminalAttempt,
} from "../lib/retry";

const log = createLogger("laminar.runner");
const JOB_NAME = "laminar.triggerClustering";

// ============================================================================
// REACTIVE ENTRY POINT — Event-driven pipeline trigger
// ============================================================================

/**
 * Called when a document finishes ingestion (status → "ready").
 * Checks if the user has enough documents to form ARCHIPELAGOS,
 * and if so, enqueues the clustering pipeline via scheduler.
 */
export const onDocumentIngested = internalMutation({
  args: {
    documentId: v.id("documents"),
    userId: v.string(),
  },
  handler: async (ctx, { userId, documentId }) => {
    const docs = await ctx.runQuery(internal.documents.getForLaminar, {
      userId,
    });

    if (docs.length < 3) {
      log.info("skipping clustering — insufficient documents", {
        userId,
        documentId,
        readyCount: docs.length,
      });
      return;
    }

    await ctx.scheduler.runAfter(
      0,
      internal.laminar.runner.triggerClustering,
      { userId },
    );
    log.info("clustering scheduled", { userId, readyCount: docs.length });
  },
});

/**
 * Internal action that delegates to the existing ARCHIPELAGOS pipeline.
 * Separated from onDocumentIngested so the mutation completes instantly
 * while the heavy computation runs asynchronously.
 *
 * Retry policy (Phase 6): on transient failure we self-schedule a retry
 * with exponential backoff + jitter. After DEFAULT_RETRY_POLICY.maxAttempts
 * we stop and write a record to deadLetterJobs for operator inspection.
 * `attempt` and `firstAttemptAt` are threaded through via scheduler args
 * so state lives in the queue, not in memory.
 */
export const triggerClustering = internalAction({
  args: {
    userId: v.string(),
    attempt: v.optional(v.number()),
    firstAttemptAt: v.optional(v.number()),
  },
  handler: async (ctx, { userId, attempt, firstAttemptAt }): Promise<void> => {
    const startedAt = Date.now();
    const currentAttempt = attempt ?? 1;
    const firstAt = firstAttemptAt ?? startedAt;

    log.info("reactive clustering started", {
      userId,
      attempt: currentAttempt,
    });

    try {
      await ctx.runAction(internal.laminar.engine.internalRun, { userId });
      log.info("reactive clustering completed", {
        userId,
        attempt: currentAttempt,
        durationMs: Date.now() - startedAt,
      });
      return;
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      if (isTerminalAttempt(currentAttempt, DEFAULT_RETRY_POLICY)) {
        log.error(
          "reactive clustering permanently failed — dead-lettering",
          error,
          {
            userId,
            attempt: currentAttempt,
            ageMs: startedAt - firstAt,
          },
        );
        await ctx.runMutation(internal.retryQueue.recordDeadLetter, {
          jobName: JOB_NAME,
          args: JSON.stringify({ userId }),
          lastError: errorMessage,
          attempts: currentAttempt,
          firstAttemptAt: firstAt,
          userId,
        });
        return;
      }

      const backoffMs = computeBackoffMs(currentAttempt);
      log.warn("reactive clustering failed — scheduling retry", {
        userId,
        attempt: currentAttempt,
        nextAttempt: currentAttempt + 1,
        backoffMs,
        error: errorMessage,
      });
      await ctx.scheduler.runAfter(
        backoffMs,
        internal.laminar.runner.triggerClustering,
        {
          userId,
          attempt: currentAttempt + 1,
          firstAttemptAt: firstAt,
        },
      );
    }
  },
});
