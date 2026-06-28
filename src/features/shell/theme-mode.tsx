// src/features/shell/theme-mode.tsx
//
// Theme mode context — manages dark/light/system mode toggle with localStorage persistence.
// "system" mode follows the OS preference via matchMedia and updates in real-time.
// Exposes both the user's selected mode and the resolved (actual) dark/light value.

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type ThemeMode = "dark" | "light" | "system" | "horizon";

interface ThemeModeContextValue {
  /** The user's selected mode — "dark", "light", or "system" */
  mode: ThemeMode;
  /** The actual resolved mode — always "dark" or "light" */
  resolvedMode: "dark" | "light";
  /** Set a specific mode */
  setMode: (mode: ThemeMode) => void;
  /** Cycle through dark → light → system → horizon → dark */
  toggleMode: () => void;
}

const STORAGE_KEY = "shiroscout-theme-mode";

function getInitialMode(): ThemeMode {
  // NOTE: Locked to dark mode. The light theme needs significant color tuning
  // across all 37 feature components. Re-enable localStorage when ready.
  // User can select "horizon" for the Shiro Horizon theme variant.
  return "dark";
}

/** Resolve "system" to actual dark/light based on OS preference */
function resolveSystemMode(): "dark" | "light" {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } catch {
    return "dark";
  }
}

/** Apply or remove the `.dark` class on <html> for Tailwind CSS variables */
function applyHtmlClass(resolved: "dark" | "light") {
  try {
    if (resolved === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  } catch {
    // SSR / document unavailable
  }
}

const ThemeModeContext = createContext<ThemeModeContextValue | null>(null);

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(getInitialMode);

  // Resolve the current mode to actual dark/light
  // "horizon" is a dark variant — resolved to "dark" for CSS class purposes
  const resolvedMode: "dark" | "light" =
    mode === "system" ? resolveSystemMode()
    : mode === "horizon" ? "dark"
    : mode;

  // Apply .dark class whenever resolved mode changes
  useEffect(() => {
    applyHtmlClass(resolvedMode);
  }, [resolvedMode]);

  // Listen for OS theme changes when in "system" mode
  useEffect(() => {
    if (mode !== "system") {
      return;
    }

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => {
      // Force re-render by toggling state
      setModeState("system");
    };

    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [mode]);

  const setMode = useCallback((newMode: ThemeMode) => {
    setModeState(newMode);
    try {
      localStorage.setItem(STORAGE_KEY, newMode);
    } catch {
      // localStorage unavailable
    }
  }, []);

  const toggleMode = useCallback(() => {
    setModeState((prev) => {
      const next: ThemeMode =
        prev === "dark" ? "light"
        : prev === "light" ? "system"
        : prev === "system" ? "horizon"
        : "dark";
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // localStorage unavailable
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ mode, resolvedMode, toggleMode, setMode }),
    [mode, resolvedMode, toggleMode, setMode]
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
