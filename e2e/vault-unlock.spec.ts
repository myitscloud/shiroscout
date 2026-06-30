import { test, expect } from "@playwright/test";

test.describe("Vault Unlock Flow", () => {
  test("should show vault locked state and unlock with correct password", async ({
    page,
  }) => {
    // Inject a stateful mock that returns locked then unlocked
    await page.addInitScript(() => {
      let vaultState = "locked";
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd, args);
          if (cmd === "vault_status") {
            if (vaultState === "locked") {
              return {
                status: "locked",
                secretKeys: [],
                secretCount: 0,
              };
            }
            return {
              status: "unlocked",
              secretKeys: ["smtp_password", "snow_password"],
              secretCount: 2,
            };
          }
          if (cmd === "vault_unlock") {
            if (args?.masterPassword === "TestMasterP@ss1") {
              vaultState = "unlocked";
              return ["smtp_password", "snow_password"];
            }
            throw new Error("Invalid master password");
          }
          if (cmd === "vault_lock") {
            vaultState = "locked";
            return;
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/settings");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);

    // Should show the vault section — look for "Credential Vault" heading
    await expect(page.locator("text=Credential Vault").first()).toBeVisible({
      timeout: 10000,
    });

    // Since vault is mocked as locked, we should see unlock-related UI
    // The settings page renders VaultUnlockScreen inline when locked
    // Check for the password field and Unlock button
    const passwordField = page.locator('input[type="password"]').first();
    await expect(passwordField).toBeVisible({ timeout: 8000 });

    const unlockButton = page.locator('button:has-text("Unlock Vault")').first();
    await expect(unlockButton).toBeVisible({ timeout: 8000 });

    // Type the correct master password
    await passwordField.fill("TestMasterP@ss1");
    await unlockButton.click();

    // After successful unlock, vault status changes to unlocked
    // We should see "Unlocked" chip and vault management controls
    await expect(page.locator("text=Unlocked").first()).toBeVisible({
      timeout: 10000,
    });

    // Should show "Lock Vault" button now that we're unlocked
    const lockButton = page.locator('button:has-text("Lock Vault")').first();
    await expect(lockButton).toBeVisible({ timeout: 5000 });

    // Should show secret count info
    await expect(page.locator("text=secret(s) decrypted").first()).toBeVisible({
      timeout: 5000,
    });
  });

  test("should show error on wrong vault password", async ({ page }) => {
    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd, args);
          if (cmd === "vault_status") {
            return { status: "locked", secretKeys: [], secretCount: 0 };
          }
          if (cmd === "vault_unlock") {
            // Simulate wrong password — always throw
            throw new Error("Invalid master password");
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/settings");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);

    // Should show the vault unlock screen
    const passwordField = page.locator('input[type="password"]').first();
    await expect(passwordField).toBeVisible({ timeout: 8000 });

    // Type wrong password
    await passwordField.fill("WrongPassword123!");
    const unlockButton = page.locator('button:has-text("Unlock Vault")').first();
    await unlockButton.click();

    // Should show an error message
    await expect(page.locator('[role="alert"]').first()).toBeVisible({
      timeout: 8000,
    });

    // Should still be on the unlock screen (vault remains locked)
    await expect(passwordField).toBeVisible({ timeout: 5000 });
  });

  test("should show vault setup when vault is uninitialized", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd, args);
          if (cmd === "vault_status") {
            // Simulate first-launch: vault not yet initialized
            throw new Error("Vault not initialized");
          }
          if (cmd === "vault_setup") {
            return ["smtp_password", "snow_password", "jira_token"];
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/settings");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);

    // Should show "Initialize Credential Vault" prompt
    await expect(
      page.locator("text=Initialize Credential Vault").first()
    ).toBeVisible({ timeout: 10000 });

    // Click to initialize
    await page
      .locator('button:has-text("Initialize Credential Vault")')
      .first()
      .click();

    // Should show the vault setup dialog
    await expect(page.locator("text=Set Up Credential Vault").first()).toBeVisible({
      timeout: 8000,
    });

    // Verify password fields are present
    const passwordFields = page.locator('input[type="password"]');
    await expect(passwordFields.first()).toBeVisible({ timeout: 5000 });
    // There should be two password fields (password + confirm)
    await expect(passwordFields).toHaveCount(2, { timeout: 5000 });
  });
});