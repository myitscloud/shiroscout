// src/features/shell/theme-mode.tsx
//
// Simplified theme mode context — wraps the core theme system for
// backward compatibility. Exposes the resolved dark/light mode
// and a toggle function.
//
// The actual theme switching is done by applying a CSS class on
// <html> (e.g. "ss-light", "ss-github-dark"), defined in global.css.
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  type ThemeName,
  getTheme,
  initTheme,
  setTheme,
} from "./theme";

export type ThemeMode = ThemeName;
interface ThemeModeContextValue {
  mode: ThemeName;
  resolvedMode: "dark" | "light";
  setMode: (mode: ThemeName) => void;
  toggleMode: () => void;
}

/** Resolve any theme to "dark" or "light" based on known light themes */
function resolveMode(name: ThemeName): "dark" | "light" {
  if (name === "shiroscout-light") return "light";
  return "dark"; // All others are dark variants
}
const ThemeModeContext = createContext<ThemeModeContextValue | null>(null);

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeName>(() => {
    initTheme();
    return getTheme();
  });

  // Listen for theme changes from other sources
  useEffect(() => {
    const interval = setInterval(() => {
      const current = getTheme();
      if (current !== mode) {
        setModeState(current);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [mode]);

  const resolvedMode = resolveMode(mode);
  const handleSetMode = useCallback((newMode: ThemeName) => {
    setTheme(newMode);
    setModeState(newMode);
  }, []);

  const toggleMode = useCallback(() => {
    // Cycle: dark → light → github-dark → dark
    const order: ThemeName[] = [
      "shiroscout-dark",
      "shiroscout-light",
      "github-dark",
    ];
    const idx = order.indexOf(mode);
    const next = order[(idx + 1) % order.length];
    handleSetMode(next);
  }, [mode, handleSetMode]);
  const value = useMemo(
    () => ({ mode, resolvedMode, setMode: handleSetMode, toggleMode }),
    [mode, resolvedMode, handleSetMode, toggleMode]
  );

  return (
    <ThemeModeContext.Provider value={value}>
      {children}
    </ThemeModeContext.Provider>
  );
}

export function useThemeMode(): ThemeModeContextValue {
  const context = useContext(ThemeModeContext);
  if (!context) {
    throw new Error("useThemeMode must be used within a ThemeModeProvider");
  }
  return context;
}

export default ThemeModeProvider;

