import { test, expect } from "@playwright/test";

test.describe("Tauri IPC Command Integration", () => {
  test("should handle page navigation without Tauri backend", async ({
    page,
  }) => {
    // In dev mode (npm run dev), Tauri backend is not available.
    // The app should gracefully handle missing invoke and still render.
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // The body should exist — no white screen of death
    await expect(page.locator("body")).not.toBeEmpty();
  });

  test("should navigate to Settings without crashing", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Use the sidebar Settings link (exact label from sidenav-config)
    const settingsLink = page.locator('text=Settings').last();
    await settingsLink.click();
    await page.waitForTimeout(2000);

    // Should be on settings page without crash
    await expect(page).toHaveURL(/settings/i, { timeout: 10000 });
  });

  test("should gracefully handle missing Tauri backend with mocked invoke", async ({
    page,
  }) => {
    // Inject a mock __TAURI_INTERNALS__ that simulates an error response
    await page.addInitScript(`
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd, args) => {
          console.log('[E2E MOCK] invoke called:', cmd);
          if (cmd === 'get_system_info') {
            return {
              os: "Windows 11 Pro",
              cpu: "AMD Ryzen 9 7950X",
              ram_gb: 64,
              hostname: "SHIROSCOUT-TEST",
              uptime_seconds: 3600,
            };
          }
          return null;
        },
        convertFileSrc: (path) => path,
      };
    `);

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // The app should still be functional (no crash from invoke errors)
    await expect(page.locator("body")).not.toBeEmpty();

    // Navigate to verify routing still works with mocked backend
    const fleetLink = page.locator('text=Fleet View').first();
    await fleetLink.click();
    await expect(page).toHaveURL(/fleet/i, { timeout: 10000 });
  });

  test("should not crash on console errors", async ({ page }) => {
    // Capture console errors during the test
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Check for common fatal patterns but accept some errors
    const fatalErrors = consoleErrors.filter(
      (e) =>
        e.includes("fatal") ||
        e.includes("Cannot read property") ||
        e.includes("undefined is not")
    );

    // No fatal errors should occur on initial load
    expect(fatalErrors.length).toBe(0);
  });
});