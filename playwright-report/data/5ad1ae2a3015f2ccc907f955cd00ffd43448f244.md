# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: triage-rca-pipeline.spec.ts >> Triage → RCA Pipeline Simulation >> should perform RCA scan and show root cause analysis
- Location: e2e\triage-rca-pipeline.spec.ts:206:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('text=DNS Forwarder Misconfiguration').first()
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 15000ms
  - waiting for locator('text=DNS Forwarder Misconfiguration').first()

```

```yaml
- banner:
  - img
  - text: ShiroScout
  - img
  - textbox "PC Name or IP"
  - button "View network info":
    - img
  - tooltip "ONLINE"
  - tooltip "DOMAIN"
  - tooltip "SCCM"
  - tooltip "WKSTA"
  - tooltip "RDP"
  - tooltip "PSREM"
  - button "Re-check":
    - img
    - text: Re-check
  - button "No new notifications": "0"
  - button "⌘K":
    - img
    - text: ⌘K
  - button "RDP":
    - img
    - text: RDP
  - button "Snap":
    - img
    - text: Snap
  - button "Export Report" [disabled]
  - button "Settings":
    - img
  - text: "Session: 00:16"
- img
- text: Remote Host
- combobox "Hostname or IP..."
- button "Discover" [disabled]
- navigation:
  - text: Overview
  - link "Dashboard":
    - img
    - text: Dashboard
  - link "Fleet View":
    - img
    - text: Fleet View New
  - link "Desktop Health":
    - img
    - text: Desktop Health
  - text: Run
  - link "Fix Library":
    - img
    - text: Fix Library
  - link "Disk":
    - img
    - text: Disk
  - link "Network":
    - img
    - text: Network
  - link "PS Console":
    - img
    - text: PS Console New
  - text: AI Assistant
  - link "AI Diagnostics":
    - img
    - text: AI Diagnostics LLM
  - link "Fix History":
    - img
    - text: Fix History
  - text: Tools
  - link "Playbooks":
    - img
    - text: Playbooks
  - link "Session Playback":
    - img
    - text: Session Playback New
  - link "Remote Tools":
    - img
    - text: Remote Tools
  - link "RDM":
    - img
    - text: RDM New
  - link "File Explorer":
    - img
    - text: File Explorer New
  - link "Batch Ops":
    - img
    - text: Batch Ops New
  - link "Network Monitor":
    - img
    - text: Network Monitor New
  - link "Agent Orchestrator":
    - img
    - text: Agent Orchestrator New
  - link "Triage Board":
    - img
    - text: Triage Board New
  - link "Telemetry Noise Filter":
    - img
    - text: Telemetry Noise Filter New
  - text: System
  - link "KPI Dashboard":
    - img
    - text: KPI Dashboard New
  - link "Users":
    - img
    - text: Users
  - link "Services":
    - img
    - text: Services 1
  - link "Processes":
    - img
    - text: Processes
  - link "Software":
    - img
    - text: Software
  - link "Startup":
    - img
    - text: Startup
  - link "Windows Update":
    - img
    - text: Windows Update
  - text: DOMAIN TOOLS
  - link "Group Policy":
    - img
    - text: Group Policy AD
  - link "AD Users":
    - img
    - text: AD Users AD
  - link "Entra & Intune":
    - img
    - text: Entra & Intune Cloud
  - link "SCCM Updates":
    - img
    - text: SCCM Updates !
  - link "Action Items":
    - img
    - text: Action Items
  - link "Software Center":
    - img
    - text: Software Center
  - text: Logs
  - link "Event Viewer":
    - img
    - text: Event Viewer
  - link "Security":
    - img
    - text: Security 2
  - link "Application":
    - img
    - text: Application
  - link "Network Logs":
    - img
    - text: Network Logs
  - text: Integrations
  - link "Integrations":
    - img
    - text: Integrations
  - link "Custom Webhooks":
    - img
    - text: Custom Webhooks
  - link "Tickets":
    - img
    - text: Tickets
  - text: Settings
  - link "Settings":
    - img
    - text: Settings
  - button "Collapse sidebar":
    - text: Collapse Sidenav
    - img "Collapse"
- main:
  - text: Conversations 0 saved No saved conversations yet
  - img
  - text: Findings
  - button "⏸ Watch"
  - text: Run an analysis to see findings
  - button "Raw Logs":
    - img
    - text: Raw Logs
    - img
  - button:
    - img
  - img
  - text: ShiroAI Diagnostics
  - button "Upload Log":
    - img
    - text: Upload Log
  - button "New":
    - img
    - text: New
  - button "Usage":
    - img
    - text: Usage
  - img
  - text: ShiroAI Diagnostics Enter a symptom description below and click
  - strong: Analyze
  - text: to run the two-agent pipeline (Log Triage → RCA Analysis). Or just ask a question directly.
  - textbox "Describe the issue (e.g., 'PC is slow, event ID 1001 errors')…"
  - textbox "Type a message or describe the issue…"
  - button "Analyze":
    - img
    - text: Analyze
- toolbar "Quick actions toolbar":
  - button "Open quick actions":
    - img
- img
- text: Terminal ▲ expand
- 'button "Terminal Activity Log [ 22:37:17 ] Local hostname detected: null ▲"':
  - img "Terminal"
  - text: "Activity Log [ 22:37:17 ] Local hostname detected: null ▲"
```

# Test source

```ts
  194 | 
  195 |     // The critical DNS finding should also be visible
  196 |     await expect(page.locator("text=DNS Resolution").first()).toBeVisible({
  197 |       timeout: 5000,
  198 |     });
  199 | 
  200 |     // Summary text should appear
  201 |     await expect(page.locator("text=Found 2 issues").first()).toBeVisible({
  202 |       timeout: 5000,
  203 |     });
  204 |   });
  205 | 
  206 |   test("should perform RCA scan and show root cause analysis", async ({ page }) => {
  207 |     await page.addInitScript(() => {
  208 |       window.__TAURI_INTERNALS__ = {
  209 |         invoke: async (cmd: string, args?: Record<string, unknown>) => {
  210 |           console.log("[E2E MOCK] invoke called:", cmd, args);
  211 |           if (cmd === "get_system_info") {
  212 |             return { os: "Windows 11 Pro", cpu: "AMD Ryzen 9", ram_gb: 64, hostname: "DC-01", uptime_seconds: 3600 };
  213 |           }
  214 |           if (cmd === "vault_status") {
  215 |             return { status: "unlocked", secretKeys: ["anthropic_key"], secretCount: 1 };
  216 |           }
  217 |           if (cmd === "ai_analyze_session") {
  218 |             return {
  219 |               sessionId: "sim-rca-session",
  220 |               findings: [
  221 |                 {
  222 |                   id: "rca-finding-1",
  223 |                   title: "DNS Forwarder Misconfiguration",
  224 |                   description: "Root cause identified: DNS forwarder pointing to stale internal server.",
  225 |                   severity: "critical",
  226 |                   level: "L2",
  227 |                   confidence: 96,
  228 |                   category: "Network",
  229 |                   suggestedFix: {
  230 |                     command: "Set-DnsServerForwarder -IPAddress 8.8.8.8,1.1.1.1 -PassThru",
  231 |                     description: "Update DNS forwarders",
  232 |                     level: "L2",
  233 |                     autoRun: false,
  234 |                   },
  235 |                   source: "rca",
  236 |                   timestamp: "2026-06-29T13:00:00Z",
  237 |                 },
  238 |               ],
  239 |               summary: "RCA complete: DNS forwarder misconfiguration identified as root cause.",
  240 |               recommendations: ["Update DNS forwarders", "Clear DNS cache"],
  241 |             };
  242 |           }
  243 |           if (cmd === "rca_quick_scan") {
  244 |             return {
  245 |               rootCause: "DNS forwarder misconfiguration — stale internal DNS server 10.0.0.1 was causing query timeouts.",
  246 |               affectedServices: ["DNS Client", "Group Policy"],
  247 |               impactedUsers: "All domain users",
  248 |               timeline: "Issue started after the network team decommissioned 10.0.0.1 last week.",
  249 |               severity: "critical",
  250 |               confidence: 96,
  251 |               suggestedActions: [
  252 |                 "Update DNS forwarders to 8.8.8.8 and 1.1.1.1",
  253 |                 "Run dcdiag /test:dns to verify resolution",
  254 |                 "Monitor DNS event logs for 24 hours",
  255 |               ],
  256 |             };
  257 |           }
  258 |           if (cmd === "get_machine_fix_history") {
  259 |             return [];
  260 |           }
  261 |           if (cmd === "run_health_snapshot") {
  262 |             return [];
  263 |           }
  264 |           return null;
  265 |         },
  266 |         convertFileSrc: (path: string) => path,
  267 |       };
  268 |     });
  269 | 
  270 |     await page.goto("/ai/diagnostics");
  271 |     await page.waitForLoadState("networkidle");
  272 |     await page.waitForTimeout(2000);
  273 | 
  274 |     // Look for RCA-related text or buttons
  275 |     await expect(page.locator("text=AI Diagnostics").first()).toBeVisible({
  276 |       timeout: 10000,
  277 |     });
  278 | 
  279 |     // Try to click a "Deep Scan" or "RCA Quick Scan" button if available
  280 |     const rcaButton = page.locator('button:has-text("Deep Scan"), button:has-text("RCA")').first();
  281 |     if (await rcaButton.isVisible({ timeout: 3000 }).catch(() => false)) {
  282 |       await rcaButton.click();
  283 |       await page.waitForTimeout(2000);
  284 |     }
  285 | 
  286 |     // Check for RCA result content
  287 |     const rootCauseText = page.locator(
  288 |       'text=DNS forwarder misconfiguration, text=root cause, text=Root Cause'
  289 |     ).first();
  290 |     const isRcaResultVisible = await rootCauseText.isVisible({ timeout: 15000 }).catch(() => false);
  291 | 
  292 |     if (!isRcaResultVisible) {
  293 |       // The RCA results may appear as findings — check for the finding title
> 294 |       await expect(page.locator("text=DNS Forwarder Misconfiguration").first()).toBeVisible({
      |                                                                                 ^ Error: expect(locator).toBeVisible() failed
  295 |         timeout: 15000,
  296 |       });
  297 |     }
  298 | 
  299 |     // Should show affected services or suggested actions
  300 |     const serviceText = page.locator(
  301 |       'text=affected, text=Affected, text=suggested, text=Suggested'
  302 |     ).first();
  303 |     await expect(serviceText).toBeVisible({ timeout: 5000 });
  304 |   });
  305 | });
```