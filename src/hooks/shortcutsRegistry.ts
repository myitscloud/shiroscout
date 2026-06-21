// src/hooks/shortcutsRegistry.ts
//
// Centralized keyboard shortcuts registry with user-configurable overrides.
// Provides:
//   - useShortcuts()       — Registers all shortcuts on mount, fires actions
//   - useShortcutList()    — Returns current shortcuts list for settings UI
//   - saveShortcutOverrides() — Persist user overrides to localStorage
//   - resetShortcutOverrides() — Clear overrides back to defaults
//
// localStorage key: "shiroduck-shortcuts"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

// ─── Types ──────────────────────────────────────────────────────
export interface ShortcutDef {
  id: string;
  label: string;
  description: string;
  /** Default key combinations e.g. ["Ctrl+K", "Cmd+K"] */
  defaultKeys: string[];
  /** Current effective keys (may be overridden) */
  currentKeys: string[];
  category: "Navigation" | "Actions" | "Global";
  action: () => void;
  disabled?: boolean;
}

interface ShortcutOverride {
  [shortcutId: string]: string[];
}

function parseKeyCombo(combo: string): {
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
} {
  const parts = combo.split("+").map((p) => p.trim().toLowerCase());
  return {
    ctrl: parts.includes("ctrl"),
    meta: parts.includes("cmd") || parts.includes("meta"),
    shift: parts.includes("shift"),
    alt: parts.includes("alt"),
    key: parts.filter(
      (p) => !["ctrl", "cmd", "meta", "shift", "alt"].includes(p),
    )[0] || "",
  };
}

function matchCombo(
  combo: string,
  event: KeyboardEvent,
): boolean {
  const parsed = parseKeyCombo(combo);
  const pressed = event.key.toLowerCase();
  return (
    event.ctrlKey === parsed.ctrl &&
    event.metaKey === parsed.meta &&
    event.shiftKey === parsed.shift &&
    event.altKey === parsed.alt &&
    pressed === parsed.key
  );
}

// ─── Storage helpers ────────────────────────────────────────────
const STORAGE_KEY = "shiroduck-shortcuts";

function loadOverrides(): ShortcutOverride {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as ShortcutOverride;
    }
  } catch {
    // ignore parse errors
  }
  return {};
}

function persistOverrides(overrides: ShortcutOverride): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
}

function deleteOverrides(): void {
  localStorage.removeItem(STORAGE_KEY);
}

// ─── Create default shortcut list ───────────────────────────────
export function createDefaultShortcuts(
  dispatch: (eventName: string, ...args: unknown[]) => void,
): ShortcutDef[] {
  return [
    // ── Navigation ──────────────────────────────────────────
    {
      id: "toggle-palette",
      label: "Toggle Command Palette",
      description: "Open or close the command palette overlay",
      defaultKeys: ["Ctrl+K", "Cmd+K"],
      currentKeys: ["Ctrl+K", "Cmd+K"],
      category: "Navigation",
      action: () => dispatch("ss:toggle-palette"),
    },
    {
      id: "go-dashboard",
      label: "Go to Dashboard",
      description: "Navigate to the main dashboard",
      defaultKeys: ["Ctrl+D"],
      currentKeys: ["Ctrl+D"],
      category: "Navigation",
      action: () => dispatch("ss:navigate", "/"),
    },
    {
      id: "go-fix-library",
      label: "Open Fix Library",
      description: "Navigate to the quick fixes / fix library",
      defaultKeys: ["Ctrl+Shift+F"],
      currentKeys: ["Ctrl+Shift+F"],
      category: "Navigation",
      action: () => dispatch("ss:navigate", "/fix/quick-fixes"),
    },
    {
      id: "go-desktop-health",
      label: "Open Desktop Health",
      description: "Navigate to desktop health scan",
      defaultKeys: ["Ctrl+Shift+D"],
      currentKeys: ["Ctrl+Shift+D"],
      category: "Navigation",
      action: () => dispatch("ss:navigate", "/fix/desktop-health"),
    },
    {
      id: "open-settings",
      label: "Open Settings",
      description: "Navigate to the settings page",
      defaultKeys: ["Ctrl+,"],
      currentKeys: ["Ctrl+,"],
      category: "Navigation",
      action: () => dispatch("ss:navigate", "/settings"),
    },
    // ── Actions ──────────────────────────────────────────────
    {
      id: "toggle-quick-actions",
      label: "Toggle Quick Actions",
      description: "Open or close the quick actions toolbar",
      defaultKeys: ["Shift+Q"],
      currentKeys: ["Shift+Q"],
      category: "Actions",
      action: () => dispatch("ss:toggle-quick-actions"),
    },
    {
      id: "recheck-env",
      label: "Re-check Environment",
      description: "Re-run environment detection",
      defaultKeys: ["Ctrl+R"],
      currentKeys: ["Ctrl+R"],
      category: "Actions",
      action: () => dispatch("ss:recheck"),
    },
    {
      id: "screenshot",
      label: "Take Screenshot",
      description: "Capture a screenshot of the main content area",
      defaultKeys: ["Ctrl+Shift+S"],
      currentKeys: ["Ctrl+Shift+S"],
      category: "Actions",
      action: () => dispatch("ss:screenshot"),
    },
    {
      id: "export-report",
      label: "Export Report",
      description: "Export current session report",
      defaultKeys: ["Ctrl+Shift+E"],
      currentKeys: ["Ctrl+Shift+E"],
      category: "Actions",
      action: () => dispatch("ss:export-report"),
    },
    {
      id: "clear-log",
      label: "Clear Activity Log",
      description: "Clear the activity log bar",
      defaultKeys: ["Ctrl+Shift+L"],
      currentKeys: ["Ctrl+Shift+L"],
      category: "Actions",
      action: () => dispatch("ss:clear-log"),
    },
    {
      id: "scroll-top",
      label: "Scroll to Top",
      description: "Scroll the main content area to the top",
      defaultKeys: ["Ctrl+Shift+T"],
      currentKeys: ["Ctrl+Shift+T"],
      category: "Actions",
      action: () => dispatch("ss:scroll-top"),
    },
    // ── Global ───────────────────────────────────────────────
    {
      id: "close-overlay",
      label: "Close Overlay",
      description: "Close any open overlay or dialog",
      defaultKeys: ["Escape"],
      currentKeys: ["Escape"],
      category: "Global",
      action: () => dispatch("ss:close-overlay"),
    },
  ];
}

// ─── Apply overrides to shortcuts ───────────────────────────────
function applyOverrides(
  defaults: ShortcutDef[],
  overrides: ShortcutOverride,
): ShortcutDef[] {
  return defaults.map((s) => {
    const override = overrides[s.id];
    if (override && Array.isArray(override) && override.length > 0) {
      return { ...s, currentKeys: override };
    }
    return s;
  });
}

// ─── Validate no duplicate keys across shortcuts ────────────────
export function findDuplicateKeys(
  shortcuts: ShortcutDef[],
): Map<string, string[]> {
  const keyToIds = new Map<string, string[]>();
  for (const s of shortcuts) {
    for (const key of s.currentKeys) {
      const existing = keyToIds.get(key) || [];
      existing.push(s.id);
      keyToIds.set(key, existing);
    }
  }
  const duplicates = new Map<string, string[]>();
  for (const [key, ids] of keyToIds) {
    if (ids.length > 1) {
      duplicates.set(key, ids);
    }
  }
  return duplicates;
}

// ─── React hooks ────────────────────────────────────────────────

/**
 * Returns the current list of shortcuts (with overrides applied).
 * Useful for the settings UI to display and modify shortcuts.
 */
export function getShortcutList(): {
  shortcuts: ShortcutDef[];
  overrides: ShortcutOverride;
} {
  const overrides = loadOverrides();
  const defaults = createDefaultShortcuts(() => {});
  const shortcuts = applyOverrides(defaults, overrides);
  return { shortcuts, overrides };
}

/**
 * Persist user keybinding overrides for a specific shortcut.
 */
export function saveShortcutOverride(
  shortcutId: string,
  keys: string[],
): void {
  const overrides = loadOverrides();
  overrides[shortcutId] = keys;
  persistOverrides(overrides);
}

/**
 * Reset a single shortcut to its default keys.
 */
export function resetShortcutOverride(shortcutId: string): void {
  const overrides = loadOverrides();
  delete overrides[shortcutId];
  persistOverrides(overrides);
}

/**
 * Reset ALL shortcuts to defaults.
 */
export function resetAllShortcutOverrides(): void {
  deleteOverrides();
}

/**
 * Check if a shortcut has been overridden from its default.
 */
export function isShortcutOverridden(shortcutId: string): boolean {
  const overrides = loadOverrides();
  return shortcutId in overrides;
}

/**
 * Main hook: registers all shortcuts on mount and fires actions.
 * Dispatches custom DOM events that other components can listen for.
 */
export function useShortcuts(): void {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) {
      return;
    }
    initialized.current = true;

    // Dispatcher function — fires custom events on document
    // Other components listen for these events to perform actions.
    const dispatch = (eventName: string, ...args: unknown[]) => {
      if (args.length > 0) {
        document.dispatchEvent(
          new CustomEvent(eventName, { detail: args[0] }),
        );
      } else {
        document.dispatchEvent(new CustomEvent(eventName));
      }
    };

    // Build the effective shortcut list
    const overrides = loadOverrides();
    const defaults = createDefaultShortcuts(dispatch);
    const shortcuts = applyOverrides(defaults, overrides);

    // Keyboard listener
    const handler = (e: KeyboardEvent) => {
      // Don't intercept when user is typing in input/textarea/select
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isInputField =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        (e.target as HTMLElement)?.isContentEditable;

      for (const s of shortcuts) {
        if (s.disabled) {
          continue;
        }
        // Skip Global category shortcuts that are just Escape when in input fields
        if (isInputField && s.category === "Global" && s.currentKeys[0] === "Escape") {
          s.action(); // Escape always works to close overlays
          e.preventDefault();
          return;
        }
        if (isInputField) {
          continue; // Skip non-global shortcuts when in input fields
        }
        for (const combo of s.currentKeys) {
          if (matchCombo(combo, e)) {
            e.preventDefault();
            e.stopPropagation();
            s.action();
            return;
          }
        }
      }
    };

    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);
}

/**
 * Hook for the Settings UI to get the live shortcut list and manage it.
 * Provides refresh, save, reset, and duplicate detection.
 */
export function useShortcutList() {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const { shortcuts } = useMemo(() => {
    const ov = loadOverrides();
    const defaults = createDefaultShortcuts(() => {});
    const applied = applyOverrides(defaults, ov);
    return { shortcuts: applied, overrides: ov };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const duplicates = useMemo(() => findDuplicateKeys(shortcuts), [shortcuts]);

  const saveOverride = useCallback(
    (shortcutId: string, keys: string[]) => {
      saveShortcutOverride(shortcutId, keys);
      refresh();
    },
    [refresh],
  );

  const resetOverride = useCallback(
    (shortcutId: string) => {
      resetShortcutOverride(shortcutId);
      refresh();
    },
    [refresh],
  );

  const resetAll = useCallback(() => {
    resetAllShortcutOverrides();
    refresh();
  }, [refresh]);

  return {
    shortcuts,
    duplicates,
    saveOverride,
    resetOverride,
    resetAll,
    refresh,
  };
}