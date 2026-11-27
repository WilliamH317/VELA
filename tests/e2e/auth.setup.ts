import { test as setup, expect } from "@playwright/test";

/**
 * Authentication setup for E2E tests.
 *
 * Prerequisites:
 * 1. Create a test user in Clerk dashboard
 * 2. Set E2E_CLERK_USER_EMAIL and E2E_CLERK_USER_PASSWORD env vars
 * 3. Enable Clerk testing mode (optional, bypasses bot detection)
 *
 * This file saves authenticated browser state to tests/.auth/user.json
 * so subsequent tests can reuse the session without re-authenticating.
 */
setup("authenticate", async ({ page }) => {
  const email = process.env.E2E_CLERK_USER_EMAIL;
  const password = process.env.E2E_CLERK_USER_PASSWORD;

  if (!email || !password) {
    setup.skip();
    return;
  }

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: /continue/i }).click();
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /continue/i }).click();
  await page.waitForURL("/dashboard", { timeout: 15000 });

  // Verify we landed on the dashboard
  await expect(page).toHaveURL(/dashboard/);

  // Save authenticated state for reuse
  await page.context().storageState({ path: "tests/.auth/user.json" });
});
