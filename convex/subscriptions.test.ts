/// <reference types="vite/client" />
/**
 * Step 2a — webhook moved to Convex HTTP action.
 *
 * Tests cover the three assertions from the delegation:
 *   (a) api.subscriptions.updateUserTier (and getUserByStripeCustomer) no
 *       longer exist in the public api namespace.
 *   (b) Unsigned or badly-signed requests to /stripe/webhook are rejected.
 *   (c) Each handled event writes the correct subscription value, both through
 *       the internal functions and through signed requests to the webhook.
 */

import { createHmac } from "node:crypto";
import { fileURLToPath } from "node:url";
// Intentionally the esbuild that comes with convex (not a direct dependency
// in package.json), so this resolves stripe with the same bundler Convex uses.
import { build } from "esbuild";
import { convexTest } from "convex-test";
import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import schema from "./schema";
import { internal, api } from "./_generated/api";
// Convex bundles with platform "browser", which resolves `stripe` to its web
// build. Vitest runs in Node and would load the Node build, where synchronous
// signature verification works, so it would hide a failure in production.
// Load the web build here instead. The build check below proves this is the
// file Convex's bundler settings resolve to.
const { STRIPE_WEB_BUILD } = vi.hoisted(() => ({
  STRIPE_WEB_BUILD: "node_modules/stripe/esm/stripe.esm.worker.js",
}));
vi.mock("stripe", () => vi.importActual(`../${STRIPE_WEB_BUILD}`));

// convex-test needs the modules map that import.meta.glob provides (see documents.test.ts).
const modules = import.meta.glob("./**/*.ts");

// Made-up value, never a real endpoint secret.
const TEST_WEBHOOK_SECRET =
  "whsec_test_" + "a".repeat(32);

function stubStripeEnv(): void {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fakefakefakefakefakefakefake");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", TEST_WEBHOOK_SECRET);
  vi.stubEnv("STRIPE_PRICE_INDIVIDUAL", "price_individual_test");
  vi.stubEnv("STRIPE_PRICE_TEAM", "price_team_test");
}

/** Build a webhook request signed the way Stripe signs it, without the SDK. */
function signedRequest(
  type: string,
  object: Record<string, unknown>,
  secret: string = TEST_WEBHOOK_SECRET,
): { method: string; body: string; headers: Record<string, string> } {
  const body = JSON.stringify({
    id: "evt_test",
    object: "event",
    type,
    data: { object },
  });
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": `t=${timestamp},v1=${digest}`,
    },
  };
}

describe("subscriptions — public API surface (test a)", () => {
  // Type-only: `api` is a runtime proxy that returns a reference for any name,
  // so absence can only be checked by tsc. If either function becomes public
  // again, the directive is unused and `npx tsc --noEmit` fails.
  test("type-level: updateUserTier is absent from the public api (enforced by tsc)", () => {
    // @ts-expect-error — updateUserTier is an internalMutation; this line MUST fail typecheck
    type _Absent = typeof api.subscriptions.updateUserTier;
    expect(true).toBe(true);
  });

  test("type-level: getUserByStripeCustomer is absent from the public api (enforced by tsc)", () => {
    // @ts-expect-error — getUserByStripeCustomer is an internalQuery; this line MUST fail typecheck
    type _Absent = typeof api.subscriptions.getUserByStripeCustomer;
    expect(true).toBe(true);
  });

  test("getUserTier remains in the public API", () => {
    // Positive control — still public, so this must typecheck cleanly
    expect(api.subscriptions.getUserTier).toBeDefined();
  });

  test("getUserLimits remains in the public API", () => {
    expect(api.subscriptions.getUserLimits).toBeDefined();
  });

  test("updateUserTier is accessible via the internal namespace", () => {
    expect(internal.subscriptions.updateUserTier).toBeDefined();
  });

  test("getUserByStripeCustomer is accessible via the internal namespace", () => {
    expect(internal.subscriptions.getUserByStripeCustomer).toBeDefined();
  });
});

const CLERK_ID = "user_hook_123";
const CUSTOMER_ID = "cus_hook_123";
const PERIOD_END_SECONDS = 1_900_000_000;

function newTest() {
  return convexTest(schema, modules);
}
type TestConvex = ReturnType<typeof newTest>;

async function seedUser(
  t: TestConvex,
  fields: {
    subscription: "free" | "pro" | "enterprise";
    stripeCustomerId?: string;
  },
): Promise<void> {
  await t.run(async (ctx) => {
    await ctx.db.insert("users", {
      clerkId: CLERK_ID,
      email: "hook@example.com",
      name: "Hook User",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...fields,
    });
  });
}

async function readUser(t: TestConvex) {
  return await t.run(async (ctx) =>
    ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", CLERK_ID))
      .first(),
  );
}

describe("subscriptions — webhook signature rejection (test b)", () => {
  beforeEach(stubStripeEnv);
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("missing stripe-signature header returns 400", async () => {
    const t = convexTest(schema, modules);
    const response = await t.fetch("/stripe/webhook", {
      method: "POST",
      body: JSON.stringify({ type: "checkout.session.completed" }),
      headers: { "Content-Type": "application/json" },
    });
    expect(response.status).toBe(400);
  });

  test("signature made with the wrong secret returns 400 and writes nothing", async () => {
    const t = convexTest(schema, modules);
    await seedUser(t, { subscription: "free" });
    const response = await t.fetch(
      "/stripe/webhook",
      signedRequest(
        "checkout.session.completed",
        { metadata: { clerkId: CLERK_ID, tier: "pro" } },
        "whsec_test_wrong",
      ),
    );
    expect(response.status).toBe(400);
    expect((await readUser(t))?.subscription).toBe("free");
  });

  test("bad signature returns 400 even when the price vars are unset", async () => {
    vi.stubEnv("STRIPE_PRICE_INDIVIDUAL", undefined);
    vi.stubEnv("STRIPE_PRICE_TEAM", undefined);
    const t = convexTest(schema, modules);
    await seedUser(t, { subscription: "free" });
    const response = await t.fetch(
      "/stripe/webhook",
      signedRequest(
        "checkout.session.completed",
        { metadata: { clerkId: CLERK_ID, tier: "pro" } },
        "whsec_test_wrong",
      ),
    );
    expect(response.status).toBe(400);
    expect((await readUser(t))?.subscription).toBe("free");
  });

  test("empty stripe-signature returns 400", async () => {
    const t = convexTest(schema, modules);
    const response = await t.fetch("/stripe/webhook", {
      method: "POST",
      body: JSON.stringify({ type: "checkout.session.completed" }),
      headers: {
        "Content-Type": "application/json",
        "stripe-signature": "",
      },
    });
    expect(response.status).toBe(400);
  });
});

describe("subscriptions — event → subscription mapping (test c)", () => {
  // These tests exercise the internal functions directly — the same ones
  // http.ts calls after signature verification. The suite below covers the
  // same events through signed requests to the webhook itself.

  test("checkout.session.completed with tier='pro' writes subscription='pro'", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        clerkId: "user_pro_123",
        email: "pro@example.com",
        name: "Pro User",
        subscription: "free",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const result = await t.mutation(internal.subscriptions.updateUserTier, {
      clerkId: "user_pro_123",
      tier: "pro",
      stripeCustomerId: "cus_pro_123",
      stripeSubscriptionId: "sub_pro_123",
      currentPeriodEnd: Date.now() + 30 * 86_400_000,
    });
    expect(result).toBe(true);

    const user = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_clerk_id", (q) => q.eq("clerkId", "user_pro_123"))
        .first();
    });
    expect(user?.subscription).toBe("pro");
    expect(user?.stripeCustomerId).toBe("cus_pro_123");
    expect(user?.stripeSubscriptionId).toBe("sub_pro_123");
  });

  test("checkout.session.completed with tier='enterprise' writes subscription='enterprise'", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        clerkId: "user_ent_123",
        email: "ent@example.com",
        name: "Enterprise User",
        subscription: "free",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    await t.mutation(internal.subscriptions.updateUserTier, {
      clerkId: "user_ent_123",
      tier: "enterprise",
    });

    const user = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_clerk_id", (q) => q.eq("clerkId", "user_ent_123"))
        .first();
    });
    expect(user?.subscription).toBe("enterprise");
  });

  test("customer.subscription.deleted flow writes subscription='free'", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        clerkId: "user_del_123",
        email: "del@example.com",
        name: "Deleted User",
        subscription: "pro",
        stripeCustomerId: "cus_del_123",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const user = await t.query(
      internal.subscriptions.getUserByStripeCustomer,
      { stripeCustomerId: "cus_del_123" },
    );
    expect(user).not.toBeNull();
    expect(user?.clerkId).toBe("user_del_123");

    if (user) {
      await t.mutation(internal.subscriptions.updateUserTier, {
        clerkId: user.clerkId,
        tier: "free",
      });
    }

    const updated = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_clerk_id", (q) => q.eq("clerkId", "user_del_123"))
        .first();
    });
    expect(updated?.subscription).toBe("free");
  });

  test("customer.subscription.updated flow preserves tier for known customer", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        clerkId: "user_upd_123",
        email: "upd@example.com",
        name: "Updated User",
        subscription: "pro",
        stripeCustomerId: "cus_upd_123",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    // Simulates subscription.updated → lookup user, re-write tier + period end
    const user = await t.query(
      internal.subscriptions.getUserByStripeCustomer,
      { stripeCustomerId: "cus_upd_123" },
    );
    expect(user).not.toBeNull();

    if (user) {
      await t.mutation(internal.subscriptions.updateUserTier, {
        clerkId: user.clerkId,
        tier: "enterprise",
        currentPeriodEnd: Date.now() + 60 * 86_400_000,
      });
    }

    const updated = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_clerk_id", (q) => q.eq("clerkId", "user_upd_123"))
        .first();
    });
    expect(updated?.subscription).toBe("enterprise");
    expect(updated?.currentPeriodEnd).toBeGreaterThan(Date.now());
  });

  test("getUserByStripeCustomer returns null for unknown customer", async () => {
    const t = convexTest(schema, modules);
    const user = await t.query(
      internal.subscriptions.getUserByStripeCustomer,
      { stripeCustomerId: "cus_does_not_exist" },
    );
    expect(user).toBeNull();
  });

  test("updateUserTier returns false for unknown clerkId (and creates no row)", async () => {
    const t = convexTest(schema, modules);
    const result = await t.mutation(internal.subscriptions.updateUserTier, {
      clerkId: "user_ghost_123",
      tier: "pro",
    });
    expect(result).toBe(false);

    const rows = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_clerk_id", (q) =>
          q.eq("clerkId", "user_ghost_123"),
        )
        .collect();
    });
    expect(rows.length).toBe(0);
  });
});

describe("subscriptions — signed events through /stripe/webhook (test c)", () => {
  beforeEach(stubStripeEnv);
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("the mocked stripe module is the file Convex's bundler resolves", async () => {
    // Same platform and conditions as convex/src/bundler (innerEsbuild).
    const repoRoot = fileURLToPath(new URL("..", import.meta.url));
    const result = await build({
      stdin: { contents: 'import "stripe";', resolveDir: repoRoot },
      absWorkingDir: repoRoot,
      bundle: true,
      write: false,
      metafile: true,
      logLevel: "silent",
      platform: "browser",
      conditions: ["convex", "module"],
    });
    const stripeEntries = Object.keys(result.metafile.inputs).filter((file) =>
      /^node_modules\/stripe\/(esm|cjs)\/stripe\.(esm|cjs)\.[^/]+\.js$/.test(file),
    );
    expect(stripeEntries).toEqual([STRIPE_WEB_BUILD]);

    // And the module the handler imports really is that build.
    const { default: Stripe } = await import("stripe");
    expect(() => Stripe.createNodeCryptoProvider()).toThrow(
      /not available in non-Node environments/,
    );
  }, 30_000);

  test("checkout.session.completed writes tier, Stripe ids and period end", async () => {
    // The handler fetches the subscription from Stripe; answer it locally.
    const fetchStub = vi.fn(async () =>
      Response.json({
        id: "sub_hook_123",
        object: "subscription",
        items: { data: [{ current_period_end: PERIOD_END_SECONDS }] },
      }),
    );
    vi.stubGlobal("fetch", fetchStub);

    const t = newTest();
    await seedUser(t, { subscription: "free" });
    const response = await t.fetch(
      "/stripe/webhook",
      signedRequest("checkout.session.completed", {
        metadata: { clerkId: CLERK_ID, tier: "enterprise" },
        customer: CUSTOMER_ID,
        subscription: "sub_hook_123",
      }),
    );

    expect(response.status).toBe(200);
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(await readUser(t)).toMatchObject({
      subscription: "enterprise",
      stripeCustomerId: CUSTOMER_ID,
      stripeSubscriptionId: "sub_hook_123",
      currentPeriodEnd: PERIOD_END_SECONDS * 1000,
    });
  });

  test("customer.subscription.updated writes the tier for the new price", async () => {
    const t = newTest();
    await seedUser(t, { subscription: "pro", stripeCustomerId: CUSTOMER_ID });
    const response = await t.fetch(
      "/stripe/webhook",
      signedRequest("customer.subscription.updated", {
        customer: CUSTOMER_ID,
        items: {
          data: [
            {
              price: { id: "price_team_test" },
              current_period_end: PERIOD_END_SECONDS,
            },
          ],
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(await readUser(t)).toMatchObject({
      subscription: "enterprise",
      currentPeriodEnd: PERIOD_END_SECONDS * 1000,
    });
  });

  test("customer.subscription.deleted writes subscription='free'", async () => {
    const t = newTest();
    await seedUser(t, { subscription: "pro", stripeCustomerId: CUSTOMER_ID });
    const response = await t.fetch(
      "/stripe/webhook",
      signedRequest("customer.subscription.deleted", { customer: CUSTOMER_ID }),
    );

    expect(response.status).toBe(200);
    expect((await readUser(t))?.subscription).toBe("free");
  });
});

describe("subscriptions — failed writes return 500 so Stripe retries", () => {
  beforeEach(stubStripeEnv);
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("updateUserTier returning false (user not found) returns 500, and a retry succeeds", async () => {
    const t = newTest();
    const request = signedRequest("checkout.session.completed", {
      metadata: { clerkId: CLERK_ID, tier: "pro" },
      customer: CUSTOMER_ID,
    });

    const first = await t.fetch("/stripe/webhook", request);
    expect(first.status).toBe(500);
    expect(await readUser(t)).toBeNull();

    await seedUser(t, { subscription: "free" });
    const retry = await t.fetch("/stripe/webhook", request);
    expect(retry.status).toBe(200);
    expect((await readUser(t))?.subscription).toBe("pro");
  });

  test("subscription.updated with an unrecognized price returns 500 and leaves the tier unchanged", async () => {
    const t = newTest();
    await seedUser(t, {
      subscription: "enterprise",
      stripeCustomerId: CUSTOMER_ID,
    });
    const response = await t.fetch(
      "/stripe/webhook",
      signedRequest("customer.subscription.updated", {
        customer: CUSTOMER_ID,
        items: {
          data: [
            {
              price: { id: "price_not_configured" },
              current_period_end: PERIOD_END_SECONDS,
            },
          ],
        },
      }),
    );
    expect(response.status).toBe(500);
    const user = await readUser(t);
    expect(user?.subscription).toBe("enterprise");
    expect(user?.currentPeriodEnd).toBeUndefined();
  });

  test.each(["STRIPE_PRICE_INDIVIDUAL", "STRIPE_PRICE_TEAM"])(
    "%s unset returns 500 before any write",
    async (name) => {
      vi.stubEnv(name, undefined);
      const t = newTest();
      await seedUser(t, { subscription: "free" });
      const response = await t.fetch(
        "/stripe/webhook",
        signedRequest("checkout.session.completed", {
          metadata: { clerkId: CLERK_ID, tier: "pro" },
          customer: CUSTOMER_ID,
        }),
      );
      expect(response.status).toBe(500);
      expect((await readUser(t))?.subscription).toBe("free");
    },
  );

  test("a write that throws returns 500 and leaves the tier unchanged", async () => {
    const t = newTest();
    await seedUser(t, { subscription: "free" });
    // "platinum" fails updateUserTier's argument validator, so the write throws.
    const response = await t.fetch(
      "/stripe/webhook",
      signedRequest("checkout.session.completed", {
        metadata: { clerkId: CLERK_ID, tier: "platinum" },
        customer: CUSTOMER_ID,
      }),
    );
    expect(response.status).toBe(500);
    expect((await readUser(t))?.subscription).toBe("free");
  });
});
