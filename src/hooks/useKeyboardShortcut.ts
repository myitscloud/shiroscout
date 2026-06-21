import { useCallback, useEffect, useRef } from "react";

type KeyCombo = string[];

interface ShortcutRegistration {
  callback: (e: KeyboardEvent) => void;
  description: string;
  enabled?: boolean;
  keys: KeyCombo;
}

const registeredShortcuts: Map<string, ShortcutRegistration> = new Map();

/**
 * Hook to register a keyboard shortcut.
 *
 * @param keys - Array of key names (e.g., ["Ctrl", "K"])
 * @param description - Human-readable description of what the shortcut does
 * @param callback - Function to call when the shortcut is triggered
 * @param enabled - Whether the shortcut is enabled (default: true)
 *
 * @example
 * ```tsx
 * useKeyboardShortcut(["Ctrl", "K"], "Open command palette", () => {
 *   setCommandPaletteOpen(true);
 * });
 * ```
 */
export function useKeyboardShortcut(
  keys: KeyCombo,
  description: string,
  callback: (e: KeyboardEvent) => void,
  enabled = true
): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  const stableCallback = useCallback(
    (e: KeyboardEvent) => {
      if (!enabled) {
        return;
      }

      const normalizedKeys = keys.map((k) => k.toLowerCase());
      const pressedKeys: string[] = [];

      if (e.ctrlKey || e.metaKey) {
        pressedKeys.push("ctrl");
      }
      if (e.altKey) {
        pressedKeys.push("alt");
      }
      if (e.shiftKey) {
        pressedKeys.push("shift");
      }

      const key = e.key.toLowerCase();
      if (!["control", "alt", "shift", "meta"].includes(key)) {
        pressedKeys.push(key);
      }

      const match =
        normalizedKeys.length === pressedKeys.length &&
        normalizedKeys.every((k) => pressedKeys.includes(k));

      if (match) {
        e.preventDefault();
        e.stopPropagation();
        callbackRef.current(e);
      }
    },
    [keys, enabled]
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const id = `${keys.join("+")}-${description}`;
    registeredShortcuts.set(id, {
      keys,
      description,
      callback: stableCallback,
    });

    document.addEventListener("keydown", stableCallback);

    return () => {
      document.removeEventListener("keydown", stableCallback);
      registeredShortcuts.delete(id);
    };
  }, [keys, description, stableCallback, enabled]);
}

/**
 * Get all registered keyboard shortcuts (useful for a shortcuts help dialog).
 */
export function getAllShortcuts(): Array<{
  keys: KeyCombo;
  description: string;
}> {
  return Array.from(registeredShortcuts.values()).map(
    ({ keys, description }) => ({
      keys,
      description,
    })
  );
}

export default useKeyboardShortcut;
