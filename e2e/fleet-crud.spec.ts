import { test, expect } from "@playwright/test";

test.describe("Fleet CRUD Operations", () => {
  const mockComputers = [
    {
      hostname: "DC-01",
      groupName: "Domain Controllers",
      status: "Ready",
      targetType: "Server",
      pingMs: 1,
      osName: "Windows Server 2022",
      cpu: "Intel Xeon 4-Core",
      ramGb: 32,
      diskFreePct: 45,
      lastScan: "2026-06-29T12:00:00Z",
    },
    {
      hostname: "WS-01",
      groupName: "Workstations",
      status: "Ready",
      targetType: "Workstation",
      pingMs: 3,
      osName: "Windows 11 Pro",
      cpu: "AMD Ryzen 9",
      ramGb: 64,
      diskFreePct: 72,
      lastScan: "2026-06-29T11:30:00Z",
    },
    {
      hostname: "EXCH-01",
      groupName: "Exchange",
      status: "Offline",
      targetType: "Server",
      pingMs: null,
      osName: "Windows Server 2019",
      cpu: "Intel Xeon 8-Core",
      ramGb: 128,
      diskFreePct: 30,
      lastScan: "2026-06-28T08:00:00Z",
    },
  ];

  test("should load and display fleet computers", async ({ page }) => {
    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, _args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd);
          if (cmd === "fleet_get_computers") {
            return [
              {
                hostname: "DC-01",
                groupName: "Domain Controllers",
                status: "Ready",
                targetType: "Server",
                pingMs: 1,
                osName: "Windows Server 2022",
                cpu: "Intel Xeon 4-Core",
                ramGb: 32,
                diskFreePct: 45,
                lastScan: "2026-06-29T12:00:00Z",
              },
              {
                hostname: "WS-01",
                groupName: "Workstations",
                status: "Ready",
                targetType: "Workstation",
                pingMs: 3,
                osName: "Windows 11 Pro",
                cpu: "AMD Ryzen 9",
                ramGb: 64,
                diskFreePct: 72,
                lastScan: "2026-06-29T11:30:00Z",
              },
              {
                hostname: "EXCH-01",
                groupName: "Exchange",
                status: "Offline",
                targetType: "Server",
                pingMs: null,
                osName: "Windows Server 2019",
                cpu: "Intel Xeon 8-Core",
                ramGb: 128,
                diskFreePct: 30,
                lastScan: "2026-06-28T08:00:00Z",
              },
            ];
          }
          if (cmd === "fleet_get_summary") {
            return { total: 3, ready: 2, offline: 1, accessDenied: 0, groups: 3 };
          }
          if (cmd === "load_config") {
            return { labSimulationMode: false };
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/fleet");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    // Should show the fleet management header
    await expect(page.locator("text=Fleet Management View").first()).toBeVisible({
      timeout: 10000,
    });

    // Should show summary stats
    await expect(page.locator("text=3").first()).toBeVisible({ timeout: 5000 });
    await expect(page.locator("text=Ready").first()).toBeVisible({ timeout: 5000 });

    // Should show computer names in the table
    await expect(page.locator("text=DC-01").first()).toBeVisible({ timeout: 5000 });
    await expect(page.locator("text=WS-01").first()).toBeVisible({ timeout: 5000 });
    await expect(page.locator("text=EXCH-01").first()).toBeVisible({ timeout: 5000 });
  });

  test("should add a new computer via onboard dialog", async ({ page }) => {
    await page.addInitScript(() => {
      let computers: Array<Record<string, unknown>> = [];
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd, args);
          if (cmd === "fleet_get_computers") {
            return computers;
          }
          if (cmd === "fleet_get_summary") {
            return { total: computers.length, ready: 0, offline: 0, accessDenied: 0, groups: 1 };
          }
          if (cmd === "load_config") {
            return { labSimulationMode: false };
          }
          if (cmd === "fleet_add_computer") {
            computers.push({
              hostname: args?.computer?.hostname || "Unknown",
              groupName: args?.computer?.groupName || "Default Group",
              status: "Idle",
              targetType: "Unknown",
            });
            return;
          }
          if (cmd === "fleet_scan_computer") {
            const hostname = args?.hostname as string;
            const idx = computers.findIndex(
              (c: Record<string, unknown>) => c.hostname === hostname
            );
            if (idx >= 0) {
              computers[idx] = {
                ...computers[idx],
                status: "Ready",
                targetType: "Workstation",
                pingMs: 2,
                osName: "Windows 11 Pro",
                cpu: "Intel Core i7",
                ramGb: 16,
                diskFreePct: 60,
                lastScan: new Date().toISOString(),
              };
              return computers[idx];
            }
            return null;
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/fleet");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    // Should show "Add Computer" button
    const addButton = page.locator('button:has-text("Add Computer")').first();
    await expect(addButton).toBeVisible({ timeout: 5000 });
    await addButton.click();

    // The onboard dialog should appear with "Onboard System to Fleet" heading
    await expect(page.locator("text=Onboard System to Fleet").first()).toBeVisible({ timeout: 5000 });

    // Fill in hostname — the first input has placeholder "e.g. pc-lab-10"
    const hostnameInput = page.locator('input[placeholder*="pc-lab-10"]').first();
    await hostnameInput.fill("NEW-PC-01");

    // Fill in group — the second input has placeholder "e.g. QA Lab, Standalone PCs"
    const groupInput = page.locator('input[placeholder*="QA Lab"]').first();
    await groupInput.fill("Workstations");

    // Click "Onboard & Scan" submit button
    await page.locator('button:has-text("Onboard & Scan")').first().click();

    // Wait a moment for the add to process
    await page.waitForTimeout(1000);

    // If successful, the computer should appear in the list
    // The fleet may have reloaded — check for the new computer name
    await expect(page.locator("text=NEW-PC-01").first()).toBeVisible({
      timeout: 8000,
    });
  });

  test("should delete a computer from the fleet", async ({ page }) => {
    let computers = [
      {
        hostname: "DC-01",
        groupName: "Domain Controllers",
        status: "Ready",
        targetType: "Server",
      },
    ];

    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd, args);
          if (cmd === "fleet_get_computers") {
            return computers;
          }
          if (cmd === "fleet_get_summary") {
            return { total: (computers).length, ready: (computers).length, offline: 0, accessDenied: 0, groups: 1 };
          }
          if (cmd === "load_config") {
            return { labSimulationMode: false };
          }
          if (cmd === "fleet_remove_computer") {
            const hostname = args?.hostname as string;
            computers = (computers).filter(
              (c: Record<string, unknown>) => c.hostname !== hostname
            );
            return;
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/fleet");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    // Should show DC-01
    await expect(page.locator("text=DC-01").first()).toBeVisible({
      timeout: 5000,
    });

    // Click the delete button for DC-01 (the ✕ button)
    const deleteButton = page.locator('button:has-text("✕")').first();
    await expect(deleteButton).toBeVisible({ timeout: 5000 });

    // Handle the confirm dialog
    page.on("dialog", async (dialog) => {
      await dialog.accept();
    });

    await deleteButton.click();

    // After deletion, DC-01 should no longer be visible
    await page.waitForTimeout(1000);
    await expect(page.locator("text=DC-01")).toHaveCount(0, { timeout: 5000 });
  });

  test("should scan a computer and see updated status", async ({ page }) => {
    let computers = [
      {
        hostname: "NEW-SCANNED-PC",
        groupName: "Default Group",
        status: "Idle",
        targetType: "Unknown",
      },
    ];

    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd, args);
          if (cmd === "fleet_get_computers") {
            return computers;
          }
          if (cmd === "fleet_get_summary") {
            return { total: (computers).length, ready: 0, offline: 0, accessDenied: 0, groups: 1 };
          }
          if (cmd === "load_config") {
            return { labSimulationMode: false };
          }
          if (cmd === "fleet_scan_computer") {
            const hostname = args?.hostname as string;
            const idx = (computers).findIndex(
              (c: Record<string, unknown>) => c.hostname === hostname
            );
            if (idx >= 0) {
              computers[idx] = {
                ...computers[idx],
                status: "Ready",
                targetType: "Workstation",
                pingMs: 3,
                osName: "Windows 11 Pro",
                cpu: "Intel Core i5",
                ramGb: 16,
                diskFreePct: 55,
                lastScan: new Date().toISOString(),
              };
              return computers[idx];
            }
            return null;
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/fleet");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    // Should show the computer in Idle state initially
    await expect(page.locator("text=NEW-SCANNED-PC").first()).toBeVisible({
      timeout: 5000,
    });

    // Click the Scan button for that computer
    const scanButton = page
      .locator("table button:has-text('Scan')")
      .first();
    await expect(scanButton).toBeVisible({ timeout: 5000 });
    await scanButton.click();

    // Wait for the scan to complete
    await page.waitForTimeout(1500);

    // After scan, the status should now show "Ready" instead of "Idle"
    await expect(page.locator('text=Ready').first()).toBeVisible({ timeout: 5000 });
  });
});