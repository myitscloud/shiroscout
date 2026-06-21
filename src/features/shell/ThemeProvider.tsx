// src/features/shell/ThemeProvider.tsx
//
// Dynamic Theme Provider — wraps the app with a theme context that supports
// overrides loaded from localStorage. useSs() reads from this context to
// return the merged token set (defaults + user overrides).
//
// localStorage key: "shiroduck-theme"

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { ThemeTokens } from "./theme";
import { DARK } from "./theme";
import { LIGHT, GITHUB_DARK, NORD, DRACULA } from "./themePresets";

// ─── Types ──────────────────────────────────────────────────────
export type ThemePresetName =
  | "shiroscout-dark"
  | "shiroscout-light"
  | "github-dark"
  | "nord"
  | "dracula";

export interface ThemeContextValue {
  /** The merged token set (overrides applied on top of defaults) */
  tokens: ThemeTokens;
  /** Current preset name (or "custom" if user-modified) */
  preset: ThemePresetName | "custom";
  /** Apply a preset theme */
  applyPreset: (name: ThemePresetName) => void;
  /** Apply specific overrides on top of current tokens */
  applyOverrides: (overrides: Partial<ThemeTokens>) => void;
  /** Reset all overrides back to the default dark theme */
  resetToDefaults: () => void;
  /** Export current theme overrides as JSON for download */
  exportTheme: () => string;
  /** Import theme overrides from a JSON string */
  importTheme: (json: string) => boolean;
  /** Whether the current theme has been customized */
  isCustomized: boolean;
}

const STORAGE_KEY = "shiroduck-theme";

// ─── Preset map ──────────────────────────────────────────────────
const PRESETS: Record<ThemePresetName, ThemeTokens> = {
  "shiroscout-dark": DARK,
  "shiroscout-light": LIGHT,
  "github-dark": GITHUB_DARK,
  nord: NORD,
  dracula: DRACULA,
};

// ─── Diff helper: returns only keys that differ from DARK ────────
function diffFromDark(tokens: ThemeTokens): Partial<ThemeTokens> {
  const diff: Partial<ThemeTokens> = {};
  for (const key of Object.keys(DARK) as (keyof ThemeTokens)[]) {
    if (tokens[key] !== DARK[key]) {
      (diff as Record<string, unknown>)[key] = tokens[key];
    }
  }
  return diff;
}

// ─── Storage helpers ─────────────────────────────────────────────
function loadTheme(): {
  preset: ThemePresetName | "custom";
  overrides: Partial<ThemeTokens>;
} | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore
  }
  return null;
}

function saveTheme(data: {
  preset: ThemePresetName | "custom";
  overrides: Partial<ThemeTokens>;
}): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function deleteTheme(): void {
  localStorage.removeItem(STORAGE_KEY);
}

// ─── Context ─────────────────────────────────────────────────────
const ThemeContext = createContext<ThemeContextValue | null>(null);

// ─── Provider ────────────────────────────────────────────────────
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const { tokens, preset, isCustomized } = useMemo(() => {
    const saved = loadTheme();
    if (saved) {
      // Merge defaults + overrides
      const base = PRESETS[saved.preset as ThemePresetName] ?? DARK;
      const merged = { ...base, ...saved.overrides };
      return {
        tokens: merged,
        preset: saved.preset,
        isCustomized:
          saved.preset !== "shiroscout-dark" ||
          Object.keys(saved.overrides).length > 0,
      };
    }
    return { tokens: DARK, preset: "shiroscout-dark" as const, isCustomized: false };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const applyPreset = useCallback(
    (name: ThemePresetName) => {
      const presetTokens = PRESETS[name];
      if (!presetTokens) {
        return;
      }
      const overrides = diffFromDark(presetTokens);
      saveTheme({ preset: name, overrides });
      refresh();
    },
    [refresh],
  );

  const applyOverrides = useCallback(
    (overrides: Partial<ThemeTokens>) => {
      const saved = loadTheme();
      const currentPreset = saved?.preset ?? "shiroscout-dark";
      const existingOverrides = saved?.overrides ?? {};
      const mergedOverrides = { ...existingOverrides, ...overrides };
      saveTheme({ preset: currentPreset, overrides: mergedOverrides });
      refresh();
    },
    [refresh],
  );

  const resetToDefaults = useCallback(() => {
    deleteTheme();
    refresh();
  }, [refresh]);

  const exportTheme = useCallback(() => {
    const saved = loadTheme();
    return JSON.stringify(saved ?? { preset: "shiroscout-dark", overrides: {} }, null, 2);
  }, []);

  const importTheme = useCallback(
    (json: string): boolean => {
      try {
        const data = JSON.parse(json);
        if (!data.preset || typeof data.overrides !== "object") {
          return false;
        }
        saveTheme(data);
        refresh();
        return true;
      } catch {
        return false;
      }
    },
    [refresh],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      tokens,
      preset,
      applyPreset,
      applyOverrides,
      resetToDefaults,
      exportTheme,
      importTheme,
      isCustomized,
    }),
    [tokens, preset, applyPreset, applyOverrides, resetToDefaults, exportTheme, importTheme, isCustomized],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

// ─── Hook ────────────────────────────────────────────────────────
export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useThemeContext() must be used within a <ThemeProvider>");
  }
  return ctx;
}