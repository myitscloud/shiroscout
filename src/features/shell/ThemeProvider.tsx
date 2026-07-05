// src/features/shell/ThemeProvider.tsx
//
// SIMPLIFIED THEME PROVIDER
// No more 8-preset system or CSS var overrides. Just applies the
// selected theme class to <html> and provides a toggle context.
//
// Theme state is managed by theme.ts. localStorage persistence.
// MUI is also configured here for backward compat.
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { type ThemeName, getTheme, initTheme, setTheme } from "./theme";

// ─── Types ────────────────────────────────────────────────────
export interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (name: ThemeName) => void;
  cycleTheme: () => void;
}
const ThemeControlContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(() => {
    initTheme();
    return getTheme();
  });

  // Re-read theme when it changes externally
  const handleSetTheme = useCallback((name: ThemeName) => {
    setTheme(name);
    setThemeState(getTheme());
  }, []);

  const cycleTheme = useCallback(() => {
    const names: ThemeName[] = [
      "shiroscout-dark",
      "shiroscout-light",
      "github-dark",
      "nord",
      "dracula",
      "horizon",
      "tokyo-night",
    ];
    const idx = names.indexOf(theme);
    const next = names[(idx + 1) % names.length];
    handleSetTheme(next);
  }, [theme, handleSetTheme]);
  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme: handleSetTheme, cycleTheme }),
    [theme, handleSetTheme, cycleTheme]
  );

  return (
    <ThemeControlContext.Provider value={value}>
      {children}
    </ThemeControlContext.Provider>
  );
}

export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeControlContext);
  if (!ctx) {
    throw new Error("useThemeContext() must be used within a <ThemeProvider>");
  }
  return ctx;
}

