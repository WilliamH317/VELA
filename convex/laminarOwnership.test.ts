/// <reference types="vite/client" />
/**
 * Step 2c — ownership checks on LAMINAR functions that take a document id.
 *
 *   O1 logAccess:           another user's document → returns null, inserts nothing
 *   O3 runCascade:          another user's document → refused, no run created
 *   O4 getLatestCascadeRun: another user's run → null
 */

import { convexTest } from "convex-test";
import { describe, test, expect } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

// convex-test needs the modules map that import.meta.glob provides (see documents.test.ts).
const modules = import.meta.glob("./**/*.ts");

const USER_A = "user_A";
const USER_B = "user_B";

function newTest() {
  return convexTest(schema, modules);
}
type TestConvex = ReturnType<typeof newTest>;

async function insertDoc(
  t: TestConvex,
  userId: string,
): Promise<Id<"documents">> {
  return await t.run(async (ctx) =>
    ctx.db.insert("documents", {
      userId,
      vertical: "agency",
      title: `${userId} client brief`,
      content: "Client onboarding brief for Acme Corp",
      contentPlain: "Client onboarding brief for Acme Corp",
      contentPreview: "Client onboarding brief...",
      type: "text",
      source: { platform: "manual" },
      tags: ["client"],
      status: "ready",
      isPublic: false,
      createdAt: Date.now(),
    }),
  );
}

describe("O1 — laminar.access.logAccess", () => {
  test("logging access against another user's document inserts nothing", async () => {
    const t = newTest();
    const docB = await insertDoc(t, USER_B);

    const result = await t
      .withIdentity({ subject: USER_A })
      .mutation(api.laminar.access.logAccess, {
        documentId: docB,
        sessionId: "session_A",
        action: "view",
      });

    expect(result).toBeNull();
    const events = await t.run(async (ctx) =>
      ctx.db.query("accessEvents").collect(),
    );
    expect(events).toEqual([]);
  });

  test("logging access against the caller's own document inserts one event", async () => {
    const t = newTest();
    const docA = await insertDoc(t, USER_A);

    const result = await t
      .withIdentity({ subject: USER_A })
      .mutation(api.laminar.access.logAccess, {
        documentId: docA,
        sessionId: "session_A",
        action: "view",
      });

    expect(result).not.toBeNull();
    const events = await t.run(async (ctx) =>
      ctx.db.query("accessEvents").collect(),
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ documentId: docA, userId: USER_A });
  });
});

describe("O3 — laminar.cascade.runCascade", () => {
  test("running a cascade on another user's document is refused", async () => {
    const t = newTest();
    const docB = await insertDoc(t, USER_B);

    await expect(
      t
        .withIdentity({ subject: USER_A })
        .action(api.laminar.cascade.runCascade, { sourceDocId: docB }),
    ).rejects.toThrow(/Document not found/);

    const runs = await t.run(async (ctx) =>
      ctx.db.query("cascadeRuns").collect(),
    );
    expect(runs).toEqual([]);
  });

  test("running a cascade on the caller's own document proceeds", async () => {
    const t = newTest();
    const docA = await insertDoc(t, USER_A);

    const summary = await t
      .withIdentity({ subject: USER_A })
      .action(api.laminar.cascade.runCascade, { sourceDocId: docA });

    // No edges seeded, so the run completes with nothing affected.
    expect(summary.totalAffected).toBe(0);
    const runs = await t.run(async (ctx) =>
      ctx.db.query("cascadeRuns").collect(),
    );
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ userId: USER_A, sourceDocId: docA });
  });
});

describe("O4 — laminar.queries.getLatestCascadeRun", () => {
  async function insertRun(
    t: TestConvex,
    userId: string,
    sourceDocId: Id<"documents">,
  ): Promise<void> {
    await t.run(async (ctx) => {
      await ctx.db.insert("cascadeRuns", {
        userId,
        sourceDocId,
        status: "completed",
        totalAffected: 0,
        maxDepth: 0,
        decayRate: 0.8,
        threshold: 0.3,
        createdAt: Date.now(),
      });
    });
  }

  test("another user's run on their own document returns null", async () => {
    const t = newTest();
    const docB = await insertDoc(t, USER_B);
    await insertRun(t, USER_B, docB);

    const run = await t
      .withIdentity({ subject: USER_A })
      .query(api.laminar.queries.getLatestCascadeRun, { sourceDocId: docB });
    expect(run).toBeNull();
  });

  test("the caller's own latest run is returned", async () => {
    const t = newTest();
    const docA = await insertDoc(t, USER_A);
    await insertRun(t, USER_A, docA);

    const run = await t
      .withIdentity({ subject: USER_A })
      .query(api.laminar.queries.getLatestCascadeRun, { sourceDocId: docA });
    expect(run).toMatchObject({ userId: USER_A, sourceDocId: docA });
  });
});
