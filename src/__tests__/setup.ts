import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Clean up after each test
afterEach(() => {
  cleanup();
});

// Mock Tauri invoke globally for component tests
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((cmd: string, _args?: Record<string, unknown>) => {
    console.warn(`[MOCK TAURI] invoke called: ${cmd}`, _args);
    return Promise.resolve(null);
  }),
  convertFileSrc: vi.fn((path: string) => path),
}));

// Mock Tauri event system
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(() => Promise.resolve(() => {})),
  emit: vi.fn(() => Promise.resolve()),
}));

// Mock window.__TAURI_INTERNALS__ for components that check it directly
Object.defineProperty(window, "__TAURI_INTERNALS__", {
  value: {
    invoke: vi.fn((cmd: string, _args?: Record<string, unknown>) => {
      console.warn(`[MOCK TAURI INTERNALS] invoke: ${cmd}`);
      return Promise.resolve(null);
    }),
  },
  writable: true,
});