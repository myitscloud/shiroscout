# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: vault-unlock.spec.ts >> Vault Unlock Flow >> should show error on wrong vault password
- Location: e2e\vault-unlock.spec.ts:82:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('input[type="password"]').first()
Expected: visible
Timeout: 8000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 8000ms
  - waiting for locator('input[type="password"]').first()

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
  - text: "Session: 00:09"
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
  - img "Settings"
  - text: Settings Configure AI provider, detection behavior, display, and integrations
  - tablist:
    - tab "General General" [selected]:
      - img "General"
      - text: General
    - tab "AI AI Providers":
      - img "AI"
      - text: AI Providers
    - tab "Integrations Integrations":
      - img "Integrations"
      - text: Integrations
    - tab "Security Security":
      - img "Security"
      - text: Security
    - tab "Shortcuts Shortcuts":
      - img "Shortcuts"
      - text: Shortcuts
    - tab "Theme Theme":
      - img "Theme"
      - text: Theme
    - tab "About About":
      - img "About"
      - text: About
  - img "Detection"
  - text: Detection Settings Auto-detect on launch Run environment detection when app starts
  - button
  - text: Re-check on PC name change Auto re-detect when a new PC name is entered
  - button
  - text: Heartbeat ping interval (sec) How often to check if the PC is online
  - spinbutton: "30"
  - text: Yellow LED latency threshold (ms) Ping above this value turns LED yellow
  - spinbutton: "100"
  - text: Lab Simulation Mode (Entra/Intune/AD Mock) Bypass standalone system gates & simulate domain environment
  - button
  - button "Save Settings"
- toolbar "Quick actions toolbar":
  - button "Open quick actions":
    - img
- img
- text: Terminal ▲ expand
- 'button "Terminal Activity Log [ 22:37:26 ] Failed to load config: TypeError: Cannot read properties of null (reading ''autoDetect'') ▲"':
  - img "Terminal"
  - text: "Activity Log [ 22:37:26 ] Failed to load config: TypeError: Cannot read properties of null (reading 'autoDetect') ▲"
```

# Test source

```ts
  6   |   }) => {
  7   |     // Inject a stateful mock that returns locked then unlocked
  8   |     await page.addInitScript(() => {
  9   |       let vaultState = "locked";
  10  |       window.__TAURI_INTERNALS__ = {
  11  |         invoke: async (cmd: string, args?: Record<string, unknown>) => {
  12  |           console.log("[E2E MOCK] invoke called:", cmd, args);
  13  |           if (cmd === "vault_status") {
  14  |             if (vaultState === "locked") {
  15  |               return {
  16  |                 status: "locked",
  17  |                 secretKeys: [],
  18  |                 secretCount: 0,
  19  |               };
  20  |             }
  21  |             return {
  22  |               status: "unlocked",
  23  |               secretKeys: ["smtp_password", "snow_password"],
  24  |               secretCount: 2,
  25  |             };
  26  |           }
  27  |           if (cmd === "vault_unlock") {
  28  |             if (args?.masterPassword === "TestMasterP@ss1") {
  29  |               vaultState = "unlocked";
  30  |               return ["smtp_password", "snow_password"];
  31  |             }
  32  |             throw new Error("Invalid master password");
  33  |           }
  34  |           if (cmd === "vault_lock") {
  35  |             vaultState = "locked";
  36  |             return;
  37  |           }
  38  |           return null;
  39  |         },
  40  |         convertFileSrc: (path: string) => path,
  41  |       };
  42  |     });
  43  | 
  44  |     await page.goto("/settings");
  45  |     await page.waitForLoadState("networkidle");
  46  |     await page.waitForTimeout(1500);
  47  | 
  48  |     // Should show the vault section — look for "Credential Vault" heading
  49  |     await expect(page.locator("text=Credential Vault").first()).toBeVisible({
  50  |       timeout: 10000,
  51  |     });
  52  | 
  53  |     // Since vault is mocked as locked, we should see unlock-related UI
  54  |     // The settings page renders VaultUnlockScreen inline when locked
  55  |     // Check for the password field and Unlock button
  56  |     const passwordField = page.locator('input[type="password"]').first();
  57  |     await expect(passwordField).toBeVisible({ timeout: 8000 });
  58  | 
  59  |     const unlockButton = page.locator('button:has-text("Unlock Vault")').first();
  60  |     await expect(unlockButton).toBeVisible({ timeout: 8000 });
  61  | 
  62  |     // Type the correct master password
  63  |     await passwordField.fill("TestMasterP@ss1");
  64  |     await unlockButton.click();
  65  | 
  66  |     // After successful unlock, vault status changes to unlocked
  67  |     // We should see "Unlocked" chip and vault management controls
  68  |     await expect(page.locator("text=Unlocked").first()).toBeVisible({
  69  |       timeout: 10000,
  70  |     });
  71  | 
  72  |     // Should show "Lock Vault" button now that we're unlocked
  73  |     const lockButton = page.locator('button:has-text("Lock Vault")').first();
  74  |     await expect(lockButton).toBeVisible({ timeout: 5000 });
  75  | 
  76  |     // Should show secret count info
  77  |     await expect(page.locator("text=secret(s) decrypted").first()).toBeVisible({
  78  |       timeout: 5000,
  79  |     });
  80  |   });
  81  | 
  82  |   test("should show error on wrong vault password", async ({ page }) => {
  83  |     await page.addInitScript(() => {
  84  |       window.__TAURI_INTERNALS__ = {
  85  |         invoke: async (cmd: string, args?: Record<string, unknown>) => {
  86  |           console.log("[E2E MOCK] invoke called:", cmd, args);
  87  |           if (cmd === "vault_status") {
  88  |             return { status: "locked", secretKeys: [], secretCount: 0 };
  89  |           }
  90  |           if (cmd === "vault_unlock") {
  91  |             // Simulate wrong password — always throw
  92  |             throw new Error("Invalid master password");
  93  |           }
  94  |           return null;
  95  |         },
  96  |         convertFileSrc: (path: string) => path,
  97  |       };
  98  |     });
  99  | 
  100 |     await page.goto("/settings");
  101 |     await page.waitForLoadState("networkidle");
  102 |     await page.waitForTimeout(1500);
  103 | 
  104 |     // Should show the vault unlock screen
  105 |     const passwordField = page.locator('input[type="password"]').first();
> 106 |     await expect(passwordField).toBeVisible({ timeout: 8000 });
      |                                 ^ Error: expect(locator).toBeVisible() failed
  107 | 
  108 |     // Type wrong password
  109 |     await passwordField.fill("WrongPassword123!");
  110 |     const unlockButton = page.locator('button:has-text("Unlock Vault")').first();
  111 |     await unlockButton.click();
  112 | 
  113 |     // Should show an error message
  114 |     await expect(page.locator('[role="alert"]').first()).toBeVisible({
  115 |       timeout: 8000,
  116 |     });
  117 | 
  118 |     // Should still be on the unlock screen (vault remains locked)
  119 |     await expect(passwordField).toBeVisible({ timeout: 5000 });
  120 |   });
  121 | 
  122 |   test("should show vault setup when vault is uninitialized", async ({
  123 |     page,
  124 |   }) => {
  125 |     await page.addInitScript(() => {
  126 |       window.__TAURI_INTERNALS__ = {
  127 |         invoke: async (cmd: string, args?: Record<string, unknown>) => {
  128 |           console.log("[E2E MOCK] invoke called:", cmd, args);
  129 |           if (cmd === "vault_status") {
  130 |             // Simulate first-launch: vault not yet initialized
  131 |             throw new Error("Vault not initialized");
  132 |           }
  133 |           if (cmd === "vault_setup") {
  134 |             return ["smtp_password", "snow_password", "jira_token"];
  135 |           }
  136 |           return null;
  137 |         },
  138 |         convertFileSrc: (path: string) => path,
  139 |       };
  140 |     });
  141 | 
  142 |     await page.goto("/settings");
  143 |     await page.waitForLoadState("networkidle");
  144 |     await page.waitForTimeout(1500);
  145 | 
  146 |     // Should show "Initialize Credential Vault" prompt
  147 |     await expect(
  148 |       page.locator("text=Initialize Credential Vault").first()
  149 |     ).toBeVisible({ timeout: 10000 });
  150 | 
  151 |     // Click to initialize
  152 |     await page
  153 |       .locator('button:has-text("Initialize Credential Vault")')
  154 |       .first()
  155 |       .click();
  156 | 
  157 |     // Should show the vault setup dialog
  158 |     await expect(page.locator("text=Set Up Credential Vault").first()).toBeVisible({
  159 |       timeout: 8000,
  160 |     });
  161 | 
  162 |     // Verify password fields are present
  163 |     const passwordFields = page.locator('input[type="password"]');
  164 |     await expect(passwordFields.first()).toBeVisible({ timeout: 5000 });
  165 |     // There should be two password fields (password + confirm)
  166 |     await expect(passwordFields).toHaveCount(2, { timeout: 5000 });
  167 |   });
  168 | });
```