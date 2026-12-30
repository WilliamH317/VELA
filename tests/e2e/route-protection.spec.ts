import { test, expect } from "@playwright/test";

/**
 * Step 3b — every route requires sign-in unless it is on the public list in
 * src/middleware.ts. All requests here are signed out (no storageState).
 *
 * Runs against the real middleware and Clerk, so it needs the dev server
 * (Playwright starts `npm run dev` if nothing is listening on :3000).
 */

// Every page under src/app/(dashboard). The [id] route takes any value;
// middleware runs before the page looks the document up.
const DASHBOARD_ROUTES = [
  "/dashboard",
  "/documents",
  "/documents/new",
  "/documents/some-document-id",
  "/upload",
  "/search",
  "/lighthouse",
  "/archipelagos",
  "/connections",
  "/cascade",
  "/upgrade",
  "/help",
];

// First compile of each route in `next dev` can be slow.
test.describe.configure({ timeout: 90_000 });

test.describe("signed-out: dashboard routes redirect to sign-in", () => {
  for (const route of DASHBOARD_ROUTES) {
    test(`${route} redirects to sign-in`, async ({ page }) => {
      // "commit" = stop at the first response; we only care where the
      // redirect chain lands, not about loading the sign-in page itself.
      await page.goto(route, { waitUntil: "commit" });
      await page.waitForURL(/sign-in/, { timeout: 60_000, waitUntil: "commit" });
      expect(page.url()).toMatch(/sign-in/);
    });
  }
});

test.describe("signed-out: public routes load", () => {
  test("/ loads", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe("/");
  });

  for (const route of ["/sign-in", "/sign-up"]) {
    test(`${route} loads`, async ({ page }) => {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      expect(new URL(page.url()).pathname).toBe(route);
    });
  }

  test("/demo is not sent to sign-in (page arrives in step 5)", async ({
    page,
  }) => {
    await page.goto("/demo");
    // No page yet, so Next.js answers 404, but the URL must stay on /demo.
    expect(new URL(page.url()).pathname).toBe("/demo");
  });

  test("static files are served without sign-in", async ({ request }) => {
    for (const file of ["/favicon.ico", "/next.svg"]) {
      const response = await request.get(file, { maxRedirects: 0 });
      expect(response.status(), file).toBe(200);
    }
  });
});

test.describe("signed-out: checkout API", () => {
  test("POST /api/stripe/checkout is refused and creates no session", async ({
    request,
  }) => {
    const response = await request.post("/api/stripe/checkout", {
      data: { priceId: "price_test" },
      maxRedirects: 0,
    });
    // 401 from the route's own auth() check, or 404 from auth.protect()
    // in middleware (Clerk answers non-page requests with 404).
    expect([401, 404]).toContain(response.status());
    expect(await response.text()).not.toContain("checkoutUrl");
  });
});
