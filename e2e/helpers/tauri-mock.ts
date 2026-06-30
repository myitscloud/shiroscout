/**
 * Test helper to mock Tauri IPC commands during Playwright tests.
 * Injects an `__TAURI_INTERNALS__` mock into the page context before
 * the app mounts, so frontend components receive controlled responses.
 *
 * Usage:
 *   await mockTauriCommand(page, "get_system_info", { cpu: "AMD", ram: 32 });
 *   await mockTauriCommand(page, "fleet_list", [{ id: 1, name: "PC-1" }]);
 */
import type { Page } from "@playwright/test";

/**
 * Register a mock response for a Tauri invoke command.
 * Call BEFORE navigating to the page that uses it.
 */
export async function mockTauriCommand<T>(
  page: Page,
  command: string,
  response: T,
): Promise<void> {
  await page.addInitScript(`
    (() => {
      // Ensure __TAURI_INTERNALS__ mock exists
      if (!window.__TAURI_INTERNALS__) {
        window.__TAURI_INTERNALS__ = {};
      }
      if (!window.__TAURI_INTERNALS__.invoke) {
        window.__TAURI_INTERNALS__.invoke = async (cmd, args) => {
          console.warn('[TAURI MOCK] Unhandled command:', cmd, args);
          return null;
        };
      }
      const originalInvoke = window.__TAURI_INTERNALS__.invoke;
      window.__TAURI_INTERNALS__.invoke = async (cmd, args) => {
        if (cmd === '${command}') {
          console.log('[TAURI MOCK] Intercepted:', cmd, '->', ${JSON.stringify(response)});
          return ${JSON.stringify(response)};
        }
        return originalInvoke(cmd, args);
      };
    })();
  `);
}

/**
 * Mock multiple Tauri commands at once.
 */
export async function mockTauriCommands(
  page: Page,
  mocks: Record<string, unknown>,
): Promise<void> {
  const serialized = JSON.stringify(mocks);
  await page.addInitScript(`
    (() => {
      if (!window.__TAURI_INTERNALS__) {
        window.__TAURI_INTERNALS__ = {};
      }
      if (!window.__TAURI_INTERNALS__.invoke) {
        window.__TAURI_INTERNALS__.invoke = async (cmd, args) => {
          console.warn('[TAURI MOCK] Unhandled command:', cmd, args);
          return null;
        };
      }
      const originalInvoke = window.__TAURI_INTERNALS__.invoke;
      const mocks = ${serialized};
      window.__TAURI_INTERNALS__.invoke = async (cmd, args) => {
        if (cmd in mocks) {
          console.log('[TAURI MOCK] Intercepted:', cmd, '->', mocks[cmd]);
          return mocks[cmd];
        }
        return originalInvoke(cmd, args);
      };
    })();
  `);
}