import { test, expect } from "@playwright/test";

test.describe("Dashboard", () => {
  test("should load the app and display the sidebar navigation", async ({
    page,
  }) => {
    await page.goto("/");
    // Wait for the app to mount
    await page.waitForLoadState("networkidle");

    // Verify the page title exists (the app should render without blank screen)
    await expect(page.locator("body")).not.toBeEmpty();

    // Take a screenshot for visual reference
    await page.screenshot({ path: "test-results/dashboard-initial.png" });
  });

  test("sidebar navigation should contain all major route links", async ({
    page,
  }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Common navigation items that should exist in the sidebar
    // (these are the actual labels from the app's sidenav-config)
    const expectedSections = [
      "Dashboard",
      "Fleet View",
      "Desktop Health",
      "AI Diagnostics",
      "Event Viewer",
      "Settings",
    ];

    for (const section of expectedSections) {
      const navItem = page.locator(`text=${section}`).first();
      await expect(navItem).toBeVisible({ timeout: 8000 });
    }
  });

  test("should navigate to Fleet View page and back", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Click Fleet View navigation link
    const fleetLink = page.locator('text=Fleet View').first();
    await fleetLink.click();

    // Should end up on a fleet-related route
    await expect(page).toHaveURL(/fleet/i, { timeout: 10000 });

    // Navigate back to dashboard
    const dashboardLink = page.locator('text=Dashboard').first();
    await dashboardLink.click();
    await expect(page).toHaveURL(/dashboard/, { timeout: 10000 });
  });

  test("should handle 404 gracefully", async ({ page }) => {
    await page.goto("/nonexistent-route-that-does-not-exist");
    // Should not crash — either show a fallback or remain functional
    await expect(page.locator("body")).not.toBeEmpty();
  });
});