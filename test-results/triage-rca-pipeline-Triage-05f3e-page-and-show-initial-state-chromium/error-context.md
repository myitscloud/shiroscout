# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: triage-rca-pipeline.spec.ts >> Triage → RCA Pipeline Simulation >> should navigate to AI Diagnostics page and show initial state
- Location: e2e\triage-rca-pipeline.spec.ts:41:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('textarea, input[type="text"]').first()
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for locator('textarea, input[type="text"]').first()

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
  - text: "Session: 00:06"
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
- 'button "Terminal Activity Log [ 22:37:13 ] Local hostname detected: null ▲"':
  - img "Terminal"
  - text: "Activity Log [ 22:37:13 ] Local hostname detected: null ▲"
```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | 
  3   | test.describe("Triage → RCA Pipeline Simulation", () => {
  4   |   const mockFindings = [
  5   |     {
  6   |       id: "finding-1",
  7   |       title: "High Memory Usage on DC-01",
  8   |       description: "Domain controller DC-01 is running at 92% memory utilization. This may indicate a memory leak or insufficient capacity.",
  9   |       severity: "high",
  10  |       level: "L2",
  11  |       confidence: 87,
  12  |       category: "Performance",
  13  |       suggestedFix: {
  14  |         command: "Get-Process | Sort-Object WorkingSet -Desc | Select-Object -First 10",
  15  |         description: "Run diagnostics to identify top memory consumers",
  16  |         level: "L1",
  17  |         autoRun: false,
  18  |       },
  19  |       source: "triage",
  20  |       timestamp: "2026-06-29T12:00:00Z",
  21  |     },
  22  |     {
  23  |       id: "finding-2",
  24  |       title: "DNS Resolution Failures",
  25  |       description: "Multiple DNS query timeouts detected on DC-01. Check DNS server health and forwarder configuration.",
  26  |       severity: "critical",
  27  |       level: "L2",
  28  |       confidence: 94,
  29  |       category: "Network",
  30  |       suggestedFix: {
  31  |         command: "dcdiag /test:dns /s:DC-01",
  32  |         description: "Run DNS diagnostics on the domain controller",
  33  |         level: "L2",
  34  |         autoRun: false,
  35  |       },
  36  |       source: "triage",
  37  |       timestamp: "2026-06-29T12:00:00Z",
  38  |     },
  39  |   ];
  40  | 
  41  |   test("should navigate to AI Diagnostics page and show initial state", async ({
  42  |     page,
  43  |   }) => {
  44  |     await page.addInitScript(() => {
  45  |       window.__TAURI_INTERNALS__ = {
  46  |         invoke: async (cmd: string, _args?: Record<string, unknown>) => {
  47  |           console.log("[E2E MOCK] invoke called:", cmd);
  48  |           if (cmd === "get_system_info") {
  49  |             return {
  50  |               os: "Windows 11 Pro",
  51  |               cpu: "AMD Ryzen 9 7950X",
  52  |               ram_gb: 64,
  53  |               hostname: "SHIROSCOUT-DEV",
  54  |               uptime_seconds: 72000,
  55  |             };
  56  |           }
  57  |           if (cmd === "vault_status") {
  58  |             return { status: "unlocked", secretKeys: ["anthropic_key"], secretCount: 1 };
  59  |           }
  60  |           return null;
  61  |         },
  62  |         convertFileSrc: (path: string) => path,
  63  |       };
  64  |     });
  65  | 
  66  |     await page.goto("/ai/diagnostics");
  67  |     await page.waitForLoadState("networkidle");
  68  |     await page.waitForTimeout(2000);
  69  | 
  70  |     // Should show the AI Diagnostics page
  71  |     await expect(page.locator("text=AI Diagnostics").first()).toBeVisible({
  72  |       timeout: 10000,
  73  |     });
  74  | 
  75  |     // Should show the chat input area
  76  |     const chatInput = page.locator('textarea, input[type="text"]').first();
> 77  |     await expect(chatInput).toBeVisible({ timeout: 5000 });
      |                             ^ Error: expect(locator).toBeVisible() failed
  78  |   });
  79  | 
  80  |   test("should run triage analysis and display findings", async ({ page }) => {
  81  |     let triageRunCount = 0;
  82  | 
  83  |     await page.addInitScript(() => {
  84  |       window.__TAURI_INTERNALS__ = {
  85  |         invoke: async (cmd: string, args?: Record<string, unknown>) => {
  86  |           console.log("[E2E MOCK] invoke called:", cmd, args);
  87  |           if (cmd === "get_system_info") {
  88  |             return {
  89  |               os: "Windows 11 Pro",
  90  |               cpu: "AMD Ryzen 9",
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
```