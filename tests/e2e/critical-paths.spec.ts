import { test, expect } from "@playwright/test";

/**
 * Critical user flow E2E tests for VELA.
 *
 * These tests require:
 * 1. A running dev server (or PLAYWRIGHT_BASE_URL pointing to a preview deployment)
 * 2. Authenticated state saved at tests/.auth/user.json (run auth.setup.ts first)
 * 3. Clerk test user credentials in env vars
 *
 * To run locally:
 *   npx playwright test --headed
 *
 * To run against a preview deployment:
 *   PLAYWRIGHT_BASE_URL=https://your-preview.vercel.app npx playwright test
 */

test.describe("Marketing Landing Page", () => {
  test("loads and shows hero section", async ({ page }) => {
    await page.goto("/");
    // VELA branding should be visible
    await expect(page.getByText(/VELA/)).toBeVisible();
    // CTA button should exist
    await expect(
      page.getByRole("link", { name: /start.*free|get.*started/i })
    ).toBeVisible();
  });

  test("navigation links work", async ({ page }) => {
    await page.goto("/");
    // Pricing section anchor should be on the page
    const pricingLink = page.getByRole("link", { name: /pricing/i }).first();
    if (await pricingLink.isVisible()) {
      await pricingLink.click();
      // Should scroll to pricing section or navigate
      await expect(page.locator("#pricing, [data-section='pricing']")).toBeVisible();
    }
  });
});

test.describe("Authentication Flow", () => {
  test("redirects unauthenticated users from dashboard", async ({ page }) => {
    await page.goto("/dashboard");
    // Should redirect to sign-in
    await page.waitForURL(/sign-in/, { timeout: 10000 });
  });
});

test.describe("Authenticated Flows", () => {
  // Skip these tests if auth state doesn't exist
  test.use({ storageState: "tests/.auth/user.json" });

  test("HELM dashboard loads", async ({ page }) => {
    await page.goto("/dashboard");
    // Should show the dashboard with VELA branding
    await expect(page.getByText(/HELM|dashboard/i)).toBeVisible({
      timeout: 10000,
    });
  });

  test("PORT document upload page accessible", async ({ page }) => {
    await page.goto("/documents/new");
    // Should show upload UI
    await expect(
      page.getByText(/upload|drag.*drop|PORT/i)
    ).toBeVisible({ timeout: 10000 });
  });

  test("COMPASS search is functional", async ({ page }) => {
    await page.goto("/search");
    const searchInput = page.getByPlaceholder(/search|navigate/i);
    if (await searchInput.isVisible()) {
      await searchInput.fill("test");
      await searchInput.press("Enter");
      // Should show results or "still waters" empty state
      await expect(
        page.getByText(/result|still waters|no.*found/i)
      ).toBeVisible({ timeout: 10000 });
    }
  });

  test("ARCHIPELAGOS page loads", async ({ page }) => {
    await page.goto("/archipelagos");
    // Should show clusters or empty state
    await expect(
      page.getByText(/archipelago|cluster|still waters|upload.*document/i)
    ).toBeVisible({ timeout: 10000 });
  });

  test("help page loads", async ({ page }) => {
    await page.goto("/help");
    await expect(
      page.getByText(/help|getting started|FAQ/i)
    ).toBeVisible({ timeout: 10000 });
  });
});
