# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: triage-rca-pipeline.spec.ts >> Triage → RCA Pipeline Simulation >> should run triage analysis and display findings
- Location: e2e\triage-rca-pipeline.spec.ts:80:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('text=High Memory Usage').first()
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 15000ms
  - waiting for locator('text=High Memory Usage').first()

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
  - text: "Session: 00:18"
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
  - strong: "Error:"
  - text: rcaResult.findings is not iterable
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
  - text: Starting AI diagnostic scan on null no symptom specified…
  - article "assistant message":
    - text: "Running two-agent pipeline: Log Triage → RCA Analysis on null…"
    - time: 22:37:16
  - text: "Error: rcaResult.findings is not iterable"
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
- 'button "Terminal Activity Log [ 22:37:16 ] RCA pipeline failed: TypeError: rcaResult.findings is not iterable ▲"':
  - img "Terminal"
  - text: "Activity Log [ 22:37:16 ] RCA pipeline failed: TypeError: rcaResult.findings is not iterable ▲"
```

# Test source

```ts
  91  |               ram_gb: 64,
  92  |               hostname: "DC-01",
  93  |               uptime_seconds: 3600,
  94  |             };
  95  |           }
  96  |           if (cmd === "vault_status") {
  97  |             return { status: "unlocked", secretKeys: ["anthropic_key"], secretCount: 1 };
  98  |           }
  99  |           if (cmd === "ai_analyze_session") {
  100 |             triageRunCount++;
  101 |             return {
  102 |               sessionId: "sim-session-001",
  103 |               findings: [
  104 |                 {
  105 |                   id: "finding-1",
  106 |                   title: "High Memory Usage on DC-01",
  107 |                   description: "Domain controller DC-01 is running at 92% memory utilization.",
  108 |                   severity: "high",
  109 |                   level: "L2",
  110 |                   confidence: 87,
  111 |                   category: "Performance",
  112 |                   suggestedFix: {
  113 |                     command: "Get-Process | Sort-Object WorkingSet -Desc | Select-Object -First 10",
  114 |                     description: "Identify top memory consumers",
  115 |                     level: "L1",
  116 |                     autoRun: false,
  117 |                   },
  118 |                   source: "triage",
  119 |                   timestamp: "2026-06-29T12:00:00Z",
  120 |                 },
  121 |                 {
  122 |                   id: "finding-2",
  123 |                   title: "DNS Resolution Failures",
  124 |                   description: "Multiple DNS query timeouts detected on DC-01.",
  125 |                   severity: "critical",
  126 |                   level: "L2",
  127 |                   confidence: 94,
  128 |                   category: "Network",
  129 |                   suggestedFix: {
  130 |                     command: "dcdiag /test:dns /s:DC-01",
  131 |                     description: "Run DNS diagnostics",
  132 |                     level: "L2",
  133 |                     autoRun: false,
  134 |                   },
  135 |                   source: "triage",
  136 |                   timestamp: "2026-06-29T12:00:00Z",
  137 |                 },
  138 |               ],
  139 |               summary: "Found 2 issues on DC-01: high memory usage and DNS failures.",
  140 |               recommendations: ["Check running processes for memory leaks", "Verify DNS forwarder configuration"],
  141 |             };
  142 |           }
  143 |           if (cmd === "rca_quick_scan") {
  144 |             return {
  145 |               rootCause: "DNS forwarder misconfiguration combined with excessive memory consumption from a third-party backup agent.",
  146 |               affectedServices: ["DNS Client", "Group Policy", "DFS Replication"],
  147 |               impactedUsers: "All domain users during peak hours",
  148 |               timeline: "Conditions observed over the past 24 hours. Memory usage escalated after the 02:00 backup window.",
  149 |               severity: "high",
  150 |               confidence: 89,
  151 |               suggestedActions: [
  152 |                 "Reconfigure DNS forwarders to point to ISP DNS as secondary",
  153 |                 "Update backup agent to latest version or adjust memory throttle",
  154 |                 "Monitor DC-01 memory usage for next 48 hours",
  155 |               ],
  156 |             };
  157 |           }
  158 |           if (cmd === "get_machine_fix_history") {
  159 |             return [];
  160 |           }
  161 |           if (cmd === "run_health_snapshot") {
  162 |             return [];
  163 |           }
  164 |           return null;
  165 |         },
  166 |         convertFileSrc: (path: string) => path,
  167 |       };
  168 |     });
  169 | 
  170 |     await page.goto("/ai/diagnostics");
  171 |     await page.waitForLoadState("networkidle");
  172 |     await page.waitForTimeout(2000);
  173 | 
  174 |     // Should show AI Diagnostics page
  175 |     await expect(page.locator("text=AI Diagnostics").first()).toBeVisible({
  176 |       timeout: 10000,
  177 |     });
  178 | 
  179 |     // Look for analysis trigger — there may be a "Run Analysis" or similar button
  180 |     // The page has quick action buttons; find the one that triggers analysis
  181 |     // If the first run hasn't auto-triggered, look for prompts/buttons
  182 |     const analyzeButton = page.locator('button:has-text("Run Analysis"), button:has-text("Analyze")').first();
  183 |     if (await analyzeButton.isVisible({ timeout: 3000 }).catch(() => false)) {
  184 |       await analyzeButton.click();
  185 |       await page.waitForTimeout(2000);
  186 |     }
  187 | 
  188 |     // After analysis completion, findings should appear
  189 |     // The page renders FindingCard components for each finding
  190 |     // Look for the severity badges or finding titles
> 191 |     await expect(page.locator("text=High Memory Usage").first()).toBeVisible({
      |                                                                  ^ Error: expect(locator).toBeVisible() failed
  192 |       timeout: 15000,
  193 |     });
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
```