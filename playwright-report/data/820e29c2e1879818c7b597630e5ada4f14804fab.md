# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: fleet-crud.spec.ts >> Fleet CRUD Operations >> should add a new computer via onboard dialog
- Location: e2e\fleet-crud.spec.ts:119:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('button:has-text("Add Computer")').first()
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for locator('button:has-text("Add Computer")').first()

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
  105 |     await expect(page.locator("text=Fleet Management View").first()).toBeVisible({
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
> 176 |     await expect(addButton).toBeVisible({ timeout: 5000 });
      |                             ^ Error: expect(locator).toBeVisible() failed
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
  206 |         hostname: "DC-01",
  207 |         groupName: "Domain Controllers",
  208 |         status: "Ready",
  209 |         targetType: "Server",
  210 |       },
  211 |     ];
  212 | 
  213 |     await page.addInitScript(() => {
  214 |       window.__TAURI_INTERNALS__ = {
  215 |         invoke: async (cmd: string, args?: Record<string, unknown>) => {
  216 |           console.log("[E2E MOCK] invoke called:", cmd, args);
  217 |           if (cmd === "fleet_get_computers") {
  218 |             return computers;
  219 |           }
  220 |           if (cmd === "fleet_get_summary") {
  221 |             return { total: (computers).length, ready: (computers).length, offline: 0, accessDenied: 0, groups: 1 };
  222 |           }
  223 |           if (cmd === "load_config") {
  224 |             return { labSimulationMode: false };
  225 |           }
  226 |           if (cmd === "fleet_remove_computer") {
  227 |             const hostname = args?.hostname as string;
  228 |             computers = (computers).filter(
  229 |               (c: Record<string, unknown>) => c.hostname !== hostname
  230 |             );
  231 |             return;
  232 |           }
  233 |           return null;
  234 |         },
  235 |         convertFileSrc: (path: string) => path,
  236 |       };
  237 |     });
  238 | 
  239 |     await page.goto("/fleet");
  240 |     await page.waitForLoadState("networkidle");
  241 |     await page.waitForTimeout(2000);
  242 | 
  243 |     // Should show DC-01
  244 |     await expect(page.locator("text=DC-01").first()).toBeVisible({
  245 |       timeout: 5000,
  246 |     });
  247 | 
  248 |     // Click the delete button for DC-01 (the ✕ button)
  249 |     const deleteButton = page.locator('button:has-text("✕")').first();
  250 |     await expect(deleteButton).toBeVisible({ timeout: 5000 });
  251 | 
  252 |     // Handle the confirm dialog
  253 |     page.on("dialog", async (dialog) => {
  254 |       await dialog.accept();
  255 |     });
  256 | 
  257 |     await deleteButton.click();
  258 | 
  259 |     // After deletion, DC-01 should no longer be visible
  260 |     await page.waitForTimeout(1000);
  261 |     await expect(page.locator("text=DC-01")).toHaveCount(0, { timeout: 5000 });
  262 |   });
  263 | 
  264 |   test("should scan a computer and see updated status", async ({ page }) => {
  265 |     let computers = [
  266 |       {
  267 |         hostname: "NEW-SCANNED-PC",
  268 |         groupName: "Default Group",
  269 |         status: "Idle",
  270 |         targetType: "Unknown",
  271 |       },
  272 |     ];
  273 | 
  274 |     await page.addInitScript(() => {
  275 |       window.__TAURI_INTERNALS__ = {
  276 |         invoke: async (cmd: string, args?: Record<string, unknown>) => {
```