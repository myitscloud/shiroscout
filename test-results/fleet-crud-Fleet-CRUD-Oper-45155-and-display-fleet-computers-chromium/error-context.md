# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: fleet-crud.spec.ts >> Fleet CRUD Operations >> should load and display fleet computers
- Location: e2e\fleet-crud.spec.ts:43:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('text=Fleet Management View').first()
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for locator('text=Fleet Management View').first()

```

```yaml
- main:
  - paragraph: Error
  - heading "Page not found" [level=1]
  - paragraph: Sorry, we couldn’t find the page you’re looking for.
  - button "Go back"
  - button "Contact support"
```

# Test source

```ts
  5   |     {
  6   |       hostname: "DC-01",
  7   |       groupName: "Domain Controllers",
  8   |       status: "Ready",
  9   |       targetType: "Server",
  10  |       pingMs: 1,
  11  |       osName: "Windows Server 2022",
  12  |       cpu: "Intel Xeon 4-Core",
  13  |       ramGb: 32,
  14  |       diskFreePct: 45,
  15  |       lastScan: "2026-06-29T12:00:00Z",
  16  |     },
  17  |     {
  18  |       hostname: "WS-01",
  19  |       groupName: "Workstations",
  20  |       status: "Ready",
  21  |       targetType: "Workstation",
  22  |       pingMs: 3,
  23  |       osName: "Windows 11 Pro",
  24  |       cpu: "AMD Ryzen 9",
  25  |       ramGb: 64,
  26  |       diskFreePct: 72,
  27  |       lastScan: "2026-06-29T11:30:00Z",
  28  |     },
  29  |     {
  30  |       hostname: "EXCH-01",
  31  |       groupName: "Exchange",
  32  |       status: "Offline",
  33  |       targetType: "Server",
  34  |       pingMs: null,
  35  |       osName: "Windows Server 2019",
  36  |       cpu: "Intel Xeon 8-Core",
  37  |       ramGb: 128,
  38  |       diskFreePct: 30,
  39  |       lastScan: "2026-06-28T08:00:00Z",
  40  |     },
  41  |   ];
  42  | 
  43  |   test("should load and display fleet computers", async ({ page }) => {
  44  |     await page.addInitScript(() => {
  45  |       window.__TAURI_INTERNALS__ = {
  46  |         invoke: async (cmd: string, _args?: Record<string, unknown>) => {
  47  |           console.log("[E2E MOCK] invoke called:", cmd);
  48  |           if (cmd === "fleet_get_computers") {
  49  |             return [
  50  |               {
  51  |                 hostname: "DC-01",
  52  |                 groupName: "Domain Controllers",
  53  |                 status: "Ready",
  54  |                 targetType: "Server",
  55  |                 pingMs: 1,
  56  |                 osName: "Windows Server 2022",
  57  |                 cpu: "Intel Xeon 4-Core",
  58  |                 ramGb: 32,
  59  |                 diskFreePct: 45,
  60  |                 lastScan: "2026-06-29T12:00:00Z",
  61  |               },
  62  |               {
  63  |                 hostname: "WS-01",
  64  |                 groupName: "Workstations",
  65  |                 status: "Ready",
  66  |                 targetType: "Workstation",
  67  |                 pingMs: 3,
  68  |                 osName: "Windows 11 Pro",
  69  |                 cpu: "AMD Ryzen 9",
  70  |                 ramGb: 64,
  71  |                 diskFreePct: 72,
  72  |                 lastScan: "2026-06-29T11:30:00Z",
  73  |               },
  74  |               {
  75  |                 hostname: "EXCH-01",
  76  |                 groupName: "Exchange",
  77  |                 status: "Offline",
  78  |                 targetType: "Server",
  79  |                 pingMs: null,
  80  |                 osName: "Windows Server 2019",
  81  |                 cpu: "Intel Xeon 8-Core",
  82  |                 ramGb: 128,
  83  |                 diskFreePct: 30,
  84  |                 lastScan: "2026-06-28T08:00:00Z",
  85  |               },
  86  |             ];
  87  |           }
  88  |           if (cmd === "fleet_get_summary") {
  89  |             return { total: 3, ready: 2, offline: 1, accessDenied: 0, groups: 3 };
  90  |           }
  91  |           if (cmd === "load_config") {
  92  |             return { labSimulationMode: false };
  93  |           }
  94  |           return null;
  95  |         },
  96  |         convertFileSrc: (path: string) => path,
  97  |       };
  98  |     });
  99  | 
  100 |     await page.goto("/fleet");
  101 |     await page.waitForLoadState("networkidle");
  102 |     await page.waitForTimeout(2000);
  103 | 
  104 |     // Should show the fleet management header
> 105 |     await expect(page.locator("text=Fleet Management View").first()).toBeVisible({
      |                                                                      ^ Error: expect(locator).toBeVisible() failed
  106 |       timeout: 10000,
  107 |     });
  108 | 
  109 |     // Should show summary stats
  110 |     await expect(page.locator("text=3").first()).toBeVisible({ timeout: 5000 });
  111 |     await expect(page.locator("text=Ready").first()).toBeVisible({ timeout: 5000 });
  112 | 
  113 |     // Should show computer names in the table
  114 |     await expect(page.locator("text=DC-01").first()).toBeVisible({ timeout: 5000 });
  115 |     await expect(page.locator("text=WS-01").first()).toBeVisible({ timeout: 5000 });
  116 |     await expect(page.locator("text=EXCH-01").first()).toBeVisible({ timeout: 5000 });
  117 |   });
  118 | 
  119 |   test("should add a new computer via onboard dialog", async ({ page }) => {
  120 |     await page.addInitScript(() => {
  121 |       let computers: Array<Record<string, unknown>> = [];
  122 |       window.__TAURI_INTERNALS__ = {
  123 |         invoke: async (cmd: string, args?: Record<string, unknown>) => {
  124 |           console.log("[E2E MOCK] invoke called:", cmd, args);
  125 |           if (cmd === "fleet_get_computers") {
  126 |             return computers;
  127 |           }
  128 |           if (cmd === "fleet_get_summary") {
  129 |             return { total: computers.length, ready: 0, offline: 0, accessDenied: 0, groups: 1 };
  130 |           }
  131 |           if (cmd === "load_config") {
  132 |             return { labSimulationMode: false };
  133 |           }
  134 |           if (cmd === "fleet_add_computer") {
  135 |             computers.push({
  136 |               hostname: args?.computer?.hostname || "Unknown",
  137 |               groupName: args?.computer?.groupName || "Default Group",
  138 |               status: "Idle",
  139 |               targetType: "Unknown",
  140 |             });
  141 |             return;
  142 |           }
  143 |           if (cmd === "fleet_scan_computer") {
  144 |             const hostname = args?.hostname as string;
  145 |             const idx = computers.findIndex(
  146 |               (c: Record<string, unknown>) => c.hostname === hostname
  147 |             );
  148 |             if (idx >= 0) {
  149 |               computers[idx] = {
  150 |                 ...computers[idx],
  151 |                 status: "Ready",
  152 |                 targetType: "Workstation",
  153 |                 pingMs: 2,
  154 |                 osName: "Windows 11 Pro",
  155 |                 cpu: "Intel Core i7",
  156 |                 ramGb: 16,
  157 |                 diskFreePct: 60,
  158 |                 lastScan: new Date().toISOString(),
  159 |               };
  160 |               return computers[idx];
  161 |             }
  162 |             return null;
  163 |           }
  164 |           return null;
  165 |         },
  166 |         convertFileSrc: (path: string) => path,
  167 |       };
  168 |     });
  169 | 
  170 |     await page.goto("/fleet");
  171 |     await page.waitForLoadState("networkidle");
  172 |     await page.waitForTimeout(2000);
  173 | 
  174 |     // Should show "Add Computer" button
  175 |     const addButton = page.locator('button:has-text("Add Computer")').first();
  176 |     await expect(addButton).toBeVisible({ timeout: 5000 });
  177 |     await addButton.click();
  178 | 
  179 |     // The onboard dialog should appear with "Onboard System to Fleet" heading
  180 |     await expect(page.locator("text=Onboard System to Fleet").first()).toBeVisible({ timeout: 5000 });
  181 | 
  182 |     // Fill in hostname — the first input has placeholder "e.g. pc-lab-10"
  183 |     const hostnameInput = page.locator('input[placeholder*="pc-lab-10"]').first();
  184 |     await hostnameInput.fill("NEW-PC-01");
  185 | 
  186 |     // Fill in group — the second input has placeholder "e.g. QA Lab, Standalone PCs"
  187 |     const groupInput = page.locator('input[placeholder*="QA Lab"]').first();
  188 |     await groupInput.fill("Workstations");
  189 | 
  190 |     // Click "Onboard & Scan" submit button
  191 |     await page.locator('button:has-text("Onboard & Scan")').first().click();
  192 | 
  193 |     // Wait a moment for the add to process
  194 |     await page.waitForTimeout(1000);
  195 | 
  196 |     // If successful, the computer should appear in the list
  197 |     // The fleet may have reloaded — check for the new computer name
  198 |     await expect(page.locator("text=NEW-PC-01").first()).toBeVisible({
  199 |       timeout: 8000,
  200 |     });
  201 |   });
  202 | 
  203 |   test("should delete a computer from the fleet", async ({ page }) => {
  204 |     let computers = [
  205 |       {
```