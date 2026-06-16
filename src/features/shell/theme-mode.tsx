// src/features/shell/theme-mode.tsx
//
// Theme mode context — manages dark/light/system mode toggle with localStorage persistence.
// "system" mode follows the OS preference via matchMedia and updates in real-time.
// Exposes both the user's selected mode and the resolved (actual) dark/light value.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ThemeMode = "dark" | "light" | "system";

interface ThemeModeContextValue {
  /** The user's selected mode — "dark", "light", or "system" */
  mode: ThemeMode;
  /** The actual resolved mode — always "dark" or "light" */
  resolvedMode: "dark" | "light";
  /** Cycle through dark → light → system → dark */
  toggleMode: () => void;
  /** Set a specific mode */
  setMode: (mode: ThemeMode) => void;
}

const STORAGE_KEY = "shiroscout-theme-mode";

function getInitialMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "dark" || stored === "light" || stored === "system")
      return stored;
  } catch {
    // localStorage unavailable
  }
  return "dark"; // default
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
  const resolvedMode: "dark" | "light" =
    mode === "system" ? resolveSystemMode() : mode;

  // Apply .dark class whenever resolved mode changes
  useEffect(() => {
    applyHtmlClass(resolvedMode);
  }, [resolvedMode]);

  // Listen for OS theme changes when in "system" mode
  useEffect(() => {
    if (mode !== "system") return;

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
        prev === "dark" ? "light" : prev === "light" ? "system" : "dark";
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
    [mode, resolvedMode, toggleMode, setMode],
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
