// src/features/shell/ThemeProvider.tsx
//
// Dynamic Theme Provider — manages theme presets + overrides.
// When the theme changes, it calls applyTokensAsCssVars() to set --ss-* CSS
// custom properties on <html>. Components read these via useSs() which uses
// getComputedStyle() — no React context needed for token values.
//
// localStorage key: "shiroduck-theme"
// CSS var naming:  --ss-{camelCaseKey} (e.g., --ss-accentBlue, --ss-bgBase)

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ThemeTokens } from "./theme";
import { applyTokensAsCssVars, bumpThemeVersion, DARK } from "./theme";
import {
  DRACULA,
  GITHUB_DARK,
  HORIZON,
  LIGHT,
  NORD,
  SOLARIZED_DARK,
  TOKYO_NIGHT,
} from "./themePresets";

// ─── Types ──────────────────────────────────────────────────────
export type ThemePresetName =
  | "shiroscout-dark"
  | "shiroscout-light"
  | "github-dark"
  | "nord"
  | "dracula"
  | "solarized-dark"
  | "tokyo-night"
  | "horizon";

export interface ThemeContextValue {
  /** Apply specific overrides on top of current tokens */
  applyOverrides: (overrides: Partial<ThemeTokens>) => void;
  /** Apply a preset theme (applies immediately as CSS vars) */
  applyPreset: (name: ThemePresetName) => void;
  /** Export current theme overrides as JSON for download */
  exportTheme: () => string;
  /** Import theme overrides from a JSON string */
  importTheme: (json: string) => boolean;
  /** Whether the current theme has been customized */
  isCustomized: boolean;
  /** Current preset name (or "custom" if user-modified) */
  preset: ThemePresetName | "custom";
  /** Reset all overrides back to the default dark theme */
  resetToDefaults: () => void;
}

const STORAGE_KEY = "shiroduck-theme";

// ─── Preset map ──────────────────────────────────────────────────
const PRESETS: Record<ThemePresetName, ThemeTokens> = {
  "shiroscout-dark": DARK,
  "shiroscout-light": LIGHT,
  "github-dark": GITHUB_DARK,
  nord: NORD,
  dracula: DRACULA,
  "solarized-dark": SOLARIZED_DARK,
  "tokyo-night": TOKYO_NIGHT,
  horizon: HORIZON,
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

// ─── Merge helper: apply overrides on top of a preset ────────────
function mergeTokens(
  base: ThemeTokens,
  overrides: Partial<ThemeTokens>
): ThemeTokens {
  return { ...base, ...overrides };
}

// ─── Storage helpers ─────────────────────────────────────────────
interface SavedTheme {
  overrides: Partial<ThemeTokens>;
  preset: ThemePresetName | "custom";
}

function loadTheme(): SavedTheme | null {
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

function saveTheme(data: SavedTheme): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function deleteTheme(): void {
  localStorage.removeItem(STORAGE_KEY);
}

// ─── Compute effective tokens from saved state ──────────────────
function computeTokens(saved: SavedTheme | null): {
  tokens: ThemeTokens;
  preset: ThemePresetName | "custom";
  isCustomized: boolean;
} {
  if (saved) {
    const base = PRESETS[saved.preset as ThemePresetName] ?? DARK;
    const merged = mergeTokens(base, saved.overrides);
    const customized =
      saved.preset !== "shiroscout-dark" ||
      Object.keys(saved.overrides).length > 0;
    return { tokens: merged, preset: saved.preset, isCustomized: customized };
  }
  return { tokens: DARK, preset: "shiroscout-dark", isCustomized: false };
}

// ─── Context (only for imperative control methods, NOT tokens) ──
const ThemeControlContext = createContext<ThemeContextValue | null>(null);

// ─── Provider ────────────────────────────────────────────────────
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  // Compute tokens from saved state and apply as CSS vars
  const { tokens, preset, isCustomized } = useMemo(() => {
    const saved = loadTheme();
    return computeTokens(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  // Apply CSS vars to <html> whenever tokens change
  useEffect(() => {
    applyTokensAsCssVars(tokens);
    bumpThemeVersion();
  }, [tokens]);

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
    [refresh]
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
    [refresh]
  );

  const resetToDefaults = useCallback(() => {
    deleteTheme();
    refresh();
  }, [refresh]);

  const exportTheme = useCallback(() => {
    const saved = loadTheme();
    return JSON.stringify(
      saved ?? { preset: "shiroscout-dark", overrides: {} },
      null,
      2
    );
  }, []);

  const importTheme = useCallback(
    (json: string): boolean => {
      try {
        const data = JSON.parse(json) as SavedTheme;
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
    [refresh]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      preset,
      applyPreset,
      applyOverrides,
      resetToDefaults,
      exportTheme,
      importTheme,
      isCustomized,
    }),
    [
      preset,
      applyPreset,
      applyOverrides,
      resetToDefaults,
      exportTheme,
      importTheme,
      isCustomized,
    ]
  );

  return (
    <ThemeControlContext.Provider value={value}>
      {children}
    </ThemeControlContext.Provider>
  );
}

// ─── Hook ────────────────────────────────────────────────────────
export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeControlContext);
  if (!ctx) {
    throw new Error("useThemeContext() must be used within a <ThemeProvider>");
  }
  return ctx;
}
