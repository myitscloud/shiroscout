# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: fleet-crud.spec.ts >> Fleet CRUD Operations >> should delete a computer from the fleet
- Location: e2e\fleet-crud.spec.ts:203:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('text=DC-01').first()
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for locator('text=DC-01').first()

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
> 244 |     await expect(page.locator("text=DC-01").first()).toBeVisible({
      |                                                      ^ Error: expect(locator).toBeVisible() failed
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
  277 |           console.log("[E2E MOCK] invoke called:", cmd, args);
  278 |           if (cmd === "fleet_get_computers") {
  279 |             return computers;
  280 |           }
  281 |           if (cmd === "fleet_get_summary") {
  282 |             return { total: (computers).length, ready: 0, offline: 0, accessDenied: 0, groups: 1 };
  283 |           }
  284 |           if (cmd === "load_config") {
  285 |             return { labSimulationMode: false };
  286 |           }
  287 |           if (cmd === "fleet_scan_computer") {
  288 |             const hostname = args?.hostname as string;
  289 |             const idx = (computers).findIndex(
  290 |               (c: Record<string, unknown>) => c.hostname === hostname
  291 |             );
  292 |             if (idx >= 0) {
  293 |               computers[idx] = {
  294 |                 ...computers[idx],
  295 |                 status: "Ready",
  296 |                 targetType: "Workstation",
  297 |                 pingMs: 3,
  298 |                 osName: "Windows 11 Pro",
  299 |                 cpu: "Intel Core i5",
  300 |                 ramGb: 16,
  301 |                 diskFreePct: 55,
  302 |                 lastScan: new Date().toISOString(),
  303 |               };
  304 |               return computers[idx];
  305 |             }
  306 |             return null;
  307 |           }
  308 |           return null;
  309 |         },
  310 |         convertFileSrc: (path: string) => path,
  311 |       };
  312 |     });
  313 | 
  314 |     await page.goto("/fleet");
  315 |     await page.waitForLoadState("networkidle");
  316 |     await page.waitForTimeout(2000);
  317 | 
  318 |     // Should show the computer in Idle state initially
  319 |     await expect(page.locator("text=NEW-SCANNED-PC").first()).toBeVisible({
  320 |       timeout: 5000,
  321 |     });
  322 | 
  323 |     // Click the Scan button for that computer
  324 |     const scanButton = page
  325 |       .locator("table button:has-text('Scan')")
  326 |       .first();
  327 |     await expect(scanButton).toBeVisible({ timeout: 5000 });
  328 |     await scanButton.click();
  329 | 
  330 |     // Wait for the scan to complete
  331 |     await page.waitForTimeout(1500);
  332 | 
  333 |     // After scan, the status should now show "Ready" instead of "Idle"
  334 |     await expect(page.locator('text=Ready').first()).toBeVisible({ timeout: 5000 });
  335 |   });
  336 | });
```