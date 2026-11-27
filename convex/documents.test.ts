/// <reference types="vite/client" />
import { describe, it, expect } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { api, internal } from "./_generated/api";

// convex-test needs the modules map that import.meta.glob provides at Vite build time.
// In test context we supply it manually.
const modules = import.meta.glob("./**/*.ts");

// ---------------------------------------------------------------------------
// Helper: minimal valid document fields for ctx.db.insert
// ---------------------------------------------------------------------------

function makeDoc(overrides: Record<string, unknown> = {}) {
  return {
    userId: "user_test123",
    vertical: "agency",
    title: "Test Brief",
    content: "Client onboarding document content for Acme Corp",
    contentPlain: "Client onboarding document content for Acme Corp",
    contentPreview: "Client onboarding document...",
    type: "text" as const,
    source: { platform: "manual" },
    tags: ["client", "onboarding"],
    status: "ready" as const,
    isPublic: false,
    createdAt: Date.now(),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// list query
// ---------------------------------------------------------------------------

describe("documents.list", () => {
  it("returns documents for authenticated user", async () => {
    const t = convexTest(schema, modules);

    // Seed a document directly
    await t.run(async (ctx) => {
      await ctx.db.insert("documents", makeDoc());
    });

    const asUser = t.withIdentity({ subject: "user_test123" });
    const docs = await asUser.query(api.documents.list);
    expect(docs.length).toBe(1);
    expect(docs[0]!.title).toBe("Test Brief");
  });

  it("returns empty array for unauthenticated requests", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("documents", makeDoc());
    });

    // No identity
    const docs = await t.query(api.documents.list);
    expect(docs).toEqual([]);
  });

  it("isolates documents by userId", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      await ctx.db.insert("documents", makeDoc({ userId: "user_1", title: "User 1 Doc" }));
      await ctx.db.insert("documents", makeDoc({ userId: "user_2", title: "User 2 Doc" }));
    });

    const asUser1 = t.withIdentity({ subject: "user_1" });
    const docs = await asUser1.query(api.documents.list);
    expect(docs.length).toBe(1);
    expect(docs[0]!.title).toBe("User 1 Doc");

    const asUser2 = t.withIdentity({ subject: "user_2" });
    const docs2 = await asUser2.query(api.documents.list);
    expect(docs2.length).toBe(1);
    expect(docs2[0]!.title).toBe("User 2 Doc");
  });
});

// ---------------------------------------------------------------------------
// getById query
// ---------------------------------------------------------------------------

describe("documents.getById", () => {
  it("returns document owned by the user", async () => {
    const t = convexTest(schema, modules);

    let docId: any;
    await t.run(async (ctx) => {
      docId = await ctx.db.insert("documents", makeDoc());
    });

    const asUser = t.withIdentity({ subject: "user_test123" });
    const doc = await asUser.query(api.documents.getById, { id: docId });
    expect(doc).not.toBeNull();
    expect(doc!.title).toBe("Test Brief");
  });

  it("returns null for document owned by another user", async () => {
    const t = convexTest(schema, modules);

    let docId: any;
    await t.run(async (ctx) => {
      docId = await ctx.db.insert("documents", makeDoc({ userId: "other_user" }));
    });

    const asUser = t.withIdentity({ subject: "user_test123" });
    const doc = await asUser.query(api.documents.getById, { id: docId });
    expect(doc).toBeNull();
  });

  it("returns null for unauthenticated requests", async () => {
    const t = convexTest(schema, modules);

    let docId: any;
    await t.run(async (ctx) => {
      docId = await ctx.db.insert("documents", makeDoc());
    });

    const doc = await t.query(api.documents.getById, { id: docId });
    expect(doc).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getForLaminar bridge (internalQuery)
// ---------------------------------------------------------------------------

describe("documents.getForLaminar", () => {
  it("only returns documents with status 'ready'", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      await ctx.db.insert("documents", makeDoc({ title: "Ready Doc", status: "ready" }));
      await ctx.db.insert("documents", makeDoc({ title: "Processing Doc", status: "processing" }));
      await ctx.db.insert("documents", makeDoc({ title: "Error Doc", status: "error" }));
    });

    const readyDocs = await t.query(internal.documents.getForLaminar, {
      userId: "user_test123",
    });
    expect(readyDocs.length).toBe(1);
    expect(readyDocs[0]!.title).toBe("Ready Doc");
  });

  it("filters by userId", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      await ctx.db.insert("documents", makeDoc({ userId: "user_A", title: "A Doc" }));
      await ctx.db.insert("documents", makeDoc({ userId: "user_B", title: "B Doc" }));
    });

    const docsA = await t.query(internal.documents.getForLaminar, { userId: "user_A" });
    expect(docsA.length).toBe(1);
    expect(docsA[0]!.title).toBe("A Doc");

    const docsB = await t.query(internal.documents.getForLaminar, { userId: "user_B" });
    expect(docsB.length).toBe(1);
    expect(docsB[0]!.title).toBe("B Doc");
  });

  it("returns empty array when no ready documents exist", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      await ctx.db.insert("documents", makeDoc({ status: "processing" }));
    });

    const docs = await t.query(internal.documents.getForLaminar, {
      userId: "user_test123",
    });
    expect(docs).toEqual([]);
  });

  it("does not require authentication (internal query)", async () => {
    const t = convexTest(schema, modules);

    await t.run(async (ctx) => {
      await ctx.db.insert("documents", makeDoc());
    });

    // Called without identity — should still work (internal queries bypass auth)
    const docs = await t.query(internal.documents.getForLaminar, {
      userId: "user_test123",
    });
    expect(docs.length).toBe(1);
  });
});
