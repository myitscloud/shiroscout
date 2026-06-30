import { test, expect } from "@playwright/test";

test.describe("Triage → RCA Pipeline Simulation", () => {
  const mockFindings = [
    {
      id: "finding-1",
      title: "High Memory Usage on DC-01",
      description: "Domain controller DC-01 is running at 92% memory utilization. This may indicate a memory leak or insufficient capacity.",
      severity: "high",
      level: "L2",
      confidence: 87,
      category: "Performance",
      suggestedFix: {
        command: "Get-Process | Sort-Object WorkingSet -Desc | Select-Object -First 10",
        description: "Run diagnostics to identify top memory consumers",
        level: "L1",
        autoRun: false,
      },
      source: "triage",
      timestamp: "2026-06-29T12:00:00Z",
    },
    {
      id: "finding-2",
      title: "DNS Resolution Failures",
      description: "Multiple DNS query timeouts detected on DC-01. Check DNS server health and forwarder configuration.",
      severity: "critical",
      level: "L2",
      confidence: 94,
      category: "Network",
      suggestedFix: {
        command: "dcdiag /test:dns /s:DC-01",
        description: "Run DNS diagnostics on the domain controller",
        level: "L2",
        autoRun: false,
      },
      source: "triage",
      timestamp: "2026-06-29T12:00:00Z",
    },
  ];

  test("should navigate to AI Diagnostics page and show initial state", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, _args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd);
          if (cmd === "get_system_info") {
            return {
              os: "Windows 11 Pro",
              cpu: "AMD Ryzen 9 7950X",
              ram_gb: 64,
              hostname: "SHIROSCOUT-DEV",
              uptime_seconds: 72000,
            };
          }
          if (cmd === "vault_status") {
            return { status: "unlocked", secretKeys: ["anthropic_key"], secretCount: 1 };
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/ai/diagnostics");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    // Should show the AI Diagnostics page
    await expect(page.locator("text=AI Diagnostics").first()).toBeVisible({
      timeout: 10000,
    });

    // Should show the chat input area
    const chatInput = page.locator('textarea, input[type="text"]').first();
    await expect(chatInput).toBeVisible({ timeout: 5000 });
  });

  test("should run triage analysis and display findings", async ({ page }) => {
    let triageRunCount = 0;

    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd, args);
          if (cmd === "get_system_info") {
            return {
              os: "Windows 11 Pro",
              cpu: "AMD Ryzen 9",
              ram_gb: 64,
              hostname: "DC-01",
              uptime_seconds: 3600,
            };
          }
          if (cmd === "vault_status") {
            return { status: "unlocked", secretKeys: ["anthropic_key"], secretCount: 1 };
          }
          if (cmd === "ai_analyze_session") {
            triageRunCount++;
            return {
              sessionId: "sim-session-001",
              findings: [
                {
                  id: "finding-1",
                  title: "High Memory Usage on DC-01",
                  description: "Domain controller DC-01 is running at 92% memory utilization.",
                  severity: "high",
                  level: "L2",
                  confidence: 87,
                  category: "Performance",
                  suggestedFix: {
                    command: "Get-Process | Sort-Object WorkingSet -Desc | Select-Object -First 10",
                    description: "Identify top memory consumers",
                    level: "L1",
                    autoRun: false,
                  },
                  source: "triage",
                  timestamp: "2026-06-29T12:00:00Z",
                },
                {
                  id: "finding-2",
                  title: "DNS Resolution Failures",
                  description: "Multiple DNS query timeouts detected on DC-01.",
                  severity: "critical",
                  level: "L2",
                  confidence: 94,
                  category: "Network",
                  suggestedFix: {
                    command: "dcdiag /test:dns /s:DC-01",
                    description: "Run DNS diagnostics",
                    level: "L2",
                    autoRun: false,
                  },
                  source: "triage",
                  timestamp: "2026-06-29T12:00:00Z",
                },
              ],
              summary: "Found 2 issues on DC-01: high memory usage and DNS failures.",
              recommendations: ["Check running processes for memory leaks", "Verify DNS forwarder configuration"],
            };
          }
          if (cmd === "rca_quick_scan") {
            return {
              rootCause: "DNS forwarder misconfiguration combined with excessive memory consumption from a third-party backup agent.",
              affectedServices: ["DNS Client", "Group Policy", "DFS Replication"],
              impactedUsers: "All domain users during peak hours",
              timeline: "Conditions observed over the past 24 hours. Memory usage escalated after the 02:00 backup window.",
              severity: "high",
              confidence: 89,
              suggestedActions: [
                "Reconfigure DNS forwarders to point to ISP DNS as secondary",
                "Update backup agent to latest version or adjust memory throttle",
                "Monitor DC-01 memory usage for next 48 hours",
              ],
            };
          }
          if (cmd === "get_machine_fix_history") {
            return [];
          }
          if (cmd === "run_health_snapshot") {
            return [];
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/ai/diagnostics");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    // Should show AI Diagnostics page
    await expect(page.locator("text=AI Diagnostics").first()).toBeVisible({
      timeout: 10000,
    });

    // Look for analysis trigger — there may be a "Run Analysis" or similar button
    // The page has quick action buttons; find the one that triggers analysis
    // If the first run hasn't auto-triggered, look for prompts/buttons
    const analyzeButton = page.locator('button:has-text("Run Analysis"), button:has-text("Analyze")').first();
    if (await analyzeButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await analyzeButton.click();
      await page.waitForTimeout(2000);
    }

    // After analysis completion, findings should appear
    // The page renders FindingCard components for each finding
    // Look for the severity badges or finding titles
    await expect(page.locator("text=High Memory Usage").first()).toBeVisible({
      timeout: 15000,
    });

    // The critical DNS finding should also be visible
    await expect(page.locator("text=DNS Resolution").first()).toBeVisible({
      timeout: 5000,
    });

    // Summary text should appear
    await expect(page.locator("text=Found 2 issues").first()).toBeVisible({
      timeout: 5000,
    });
  });

  test("should perform RCA scan and show root cause analysis", async ({ page }) => {
    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd: string, args?: Record<string, unknown>) => {
          console.log("[E2E MOCK] invoke called:", cmd, args);
          if (cmd === "get_system_info") {
            return { os: "Windows 11 Pro", cpu: "AMD Ryzen 9", ram_gb: 64, hostname: "DC-01", uptime_seconds: 3600 };
          }
          if (cmd === "vault_status") {
            return { status: "unlocked", secretKeys: ["anthropic_key"], secretCount: 1 };
          }
          if (cmd === "ai_analyze_session") {
            return {
              sessionId: "sim-rca-session",
              findings: [
                {
                  id: "rca-finding-1",
                  title: "DNS Forwarder Misconfiguration",
                  description: "Root cause identified: DNS forwarder pointing to stale internal server.",
                  severity: "critical",
                  level: "L2",
                  confidence: 96,
                  category: "Network",
                  suggestedFix: {
                    command: "Set-DnsServerForwarder -IPAddress 8.8.8.8,1.1.1.1 -PassThru",
                    description: "Update DNS forwarders",
                    level: "L2",
                    autoRun: false,
                  },
                  source: "rca",
                  timestamp: "2026-06-29T13:00:00Z",
                },
              ],
              summary: "RCA complete: DNS forwarder misconfiguration identified as root cause.",
              recommendations: ["Update DNS forwarders", "Clear DNS cache"],
            };
          }
          if (cmd === "rca_quick_scan") {
            return {
              rootCause: "DNS forwarder misconfiguration — stale internal DNS server 10.0.0.1 was causing query timeouts.",
              affectedServices: ["DNS Client", "Group Policy"],
              impactedUsers: "All domain users",
              timeline: "Issue started after the network team decommissioned 10.0.0.1 last week.",
              severity: "critical",
              confidence: 96,
              suggestedActions: [
                "Update DNS forwarders to 8.8.8.8 and 1.1.1.1",
                "Run dcdiag /test:dns to verify resolution",
                "Monitor DNS event logs for 24 hours",
              ],
            };
          }
          if (cmd === "get_machine_fix_history") {
            return [];
          }
          if (cmd === "run_health_snapshot") {
            return [];
          }
          return null;
        },
        convertFileSrc: (path: string) => path,
      };
    });

    await page.goto("/ai/diagnostics");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    // Look for RCA-related text or buttons
    await expect(page.locator("text=AI Diagnostics").first()).toBeVisible({
      timeout: 10000,
    });

    // Try to click a "Deep Scan" or "RCA Quick Scan" button if available
    const rcaButton = page.locator('button:has-text("Deep Scan"), button:has-text("RCA")').first();
    if (await rcaButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await rcaButton.click();
      await page.waitForTimeout(2000);
    }

    // Check for RCA result content
    const rootCauseText = page.locator(
      'text=DNS forwarder misconfiguration, text=root cause, text=Root Cause'
    ).first();
    const isRcaResultVisible = await rootCauseText.isVisible({ timeout: 15000 }).catch(() => false);

    if (!isRcaResultVisible) {
      // The RCA results may appear as findings — check for the finding title
      await expect(page.locator("text=DNS Forwarder Misconfiguration").first()).toBeVisible({
        timeout: 15000,
      });
    }

    // Should show affected services or suggested actions
    const serviceText = page.locator(
      'text=affected, text=Affected, text=suggested, text=Suggested'
    ).first();
    await expect(serviceText).toBeVisible({ timeout: 5000 });
  });
});