/// <reference types="vite/client" />
/**
 * Step 2b — createOrSync takes the user from identity.subject.
 *
 *   - Unauthenticated callers are refused and nothing is written.
 *   - A caller can only create or update their own record.
 *   - users.create is gone from the public api.
 */

import { convexTest } from "convex-test";
import { describe, test, expect } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

// convex-test needs the modules map that import.meta.glob provides (see documents.test.ts).
const modules = import.meta.glob("./**/*.ts");

const PROFILE = { email: "a@example.com", name: "Captain A" };

function newTest() {
  return convexTest(schema, modules);
}
type TestConvex = ReturnType<typeof newTest>;

async function allUsers(t: TestConvex) {
  return await t.run(async (ctx) => ctx.db.query("users").collect());
}

describe("users.createOrSync", () => {
  test("unauthenticated caller is refused and nothing is written", async () => {
    const t = newTest();
    await expect(t.mutation(api.users.createOrSync, PROFILE)).rejects.toThrow(
      /Not authenticated/,
    );
    expect(await allUsers(t)).toEqual([]);
  });

  test("creates the caller's record keyed by identity.subject", async () => {
    const t = newTest();
    const asA = t.withIdentity({ subject: "user_A" });
    await asA.mutation(api.users.createOrSync, PROFILE);

    const users = await allUsers(t);
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({
      clerkId: "user_A",
      email: "a@example.com",
      name: "Captain A",
      subscription: "free",
    });
  });

  test("a clerkId argument is rejected, so no other user's record can be named", async () => {
    const t = newTest();
    const asA = t.withIdentity({ subject: "user_A" });
    await expect(
      asA.mutation(api.users.createOrSync, {
        ...PROFILE,
        // @ts-expect-error — clerkId is no longer an argument
        clerkId: "user_B",
      }),
    ).rejects.toThrow(/clerkId/);
    expect(await allUsers(t)).toEqual([]);
  });

  test("leaves another user's record untouched", async () => {
    const t = newTest();
    await t.run(async (ctx) => {
      await ctx.db.insert("users", {
        clerkId: "user_B",
        email: "b@example.com",
        name: "Captain B",
        subscription: "pro",
        createdAt: 1,
        updatedAt: 1,
      });
    });

    const asA = t.withIdentity({ subject: "user_A" });
    await asA.mutation(api.users.createOrSync, {
      email: "b@example.com",
      name: "Captain B (renamed by A)",
    });

    const users = await allUsers(t);
    const b = users.find((u) => u.clerkId === "user_B");
    expect(b).toMatchObject({
      email: "b@example.com",
      name: "Captain B",
      subscription: "pro",
      updatedAt: 1,
    });
    // A got their own new record instead.
    expect(users.filter((u) => u.clerkId === "user_A")).toHaveLength(1);
  });

  test("a second call syncs the caller's own profile without creating a duplicate", async () => {
    const t = newTest();
    const asA = t.withIdentity({ subject: "user_A" });
    const firstId = await asA.mutation(api.users.createOrSync, PROFILE);
    const secondId = await asA.mutation(api.users.createOrSync, {
      ...PROFILE,
      name: "Captain A, renamed",
    });

    expect(secondId).toBe(firstId);
    const users = await allUsers(t);
    expect(users).toHaveLength(1);
    expect(users[0]?.name).toBe("Captain A, renamed");
  });
});

describe("users public api surface", () => {
  // Type-only: `api` is a runtime proxy, so absence can only be checked by tsc.
  test("type-level: users.create is absent from the public api (enforced by tsc)", () => {
    // @ts-expect-error — users.create was deleted; this line MUST fail typecheck
    type _Absent = typeof api.users.create;
    expect(true).toBe(true);
  });
});
