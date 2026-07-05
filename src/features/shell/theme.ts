// ─── ShiroScout Theme System (Simplified) ─────────────────────────
//
// This is the SIMPLIFIED theme system. Instead of a complex multi-agent
// theme provider with 8 presets and CSS custom property overrides, we
// now use Tailwind CSS classes plus CSS variables defined in global.css.
//
// Theme switching: applies/removes a class on <html> (e.g. ".ss-light")
// which cascades all CSS variables to that theme's values.
//
// Components should use Tailwind utility classes (bg-ss-surface,
// text-ss-primary, etc.) instead of inline ss.* tokens.
//
// For the ~100 components still using the old `ss.*` and `useSs()` pattern,
// this file provides backward-compatible exports that read from CSS vars
// so both old and new code works during migration.

import { useSyncExternalStore } from "react";

// ─── Theme names ─────────────────────────────────────────────────
// Order matters for cycle
export const THEME_NAMES = [
  "shiroscout-dark",
  "shiroscout-light",
  "github-dark",
  "nord",
  "dracula",
  "horizon",
  "tokyo-night",
] as const;

export type ThemeName = (typeof THEME_NAMES)[number];

/** Maps theme name to CSS class on <html> */
function themeToClass(name: ThemeName): string {
  switch (name) {
    case "shiroscout-dark":
      return ""; // default — no class
    case "shiroscout-light":
      return "ss-light";
    case "github-dark":
      return "ss-github-dark";
    case "nord":
      return "ss-nord";
    case "dracula":
      return "ss-dracula";
    case "horizon":
      return "ss-horizon";
    case "tokyo-night":
      return "ss-tokyo-night";
  }
}

// ─── Theme persistence ──────────────────────────────────────────
const STORAGE_KEY = "shiroscout-theme";

function loadThemeName(): ThemeName {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && THEME_NAMES.includes(saved as ThemeName)) {
      return saved as ThemeName;
    }
  } catch {
    // ignore
  }
  return "shiroscout-dark";
}

function saveThemeName(name: ThemeName): void {
  try {
    localStorage.setItem(STORAGE_KEY, name);
  } catch {
    // ignore
  }
}

// ─── Apply theme to <html> ─────────────────────────────────────
function applyTheme(name: ThemeName): void {
  const root = document.documentElement;
  // Remove all ss-* theme classes
  for (const cls of root.classList) {
    if (cls.startsWith("ss-")) {
      root.classList.remove(cls);
    }
  }
  const className = themeToClass(name);
  if (className) {
    root.classList.add(className);
  }
  saveThemeName(name);
  bumpThemeVersion();
}

// ─── State & subscription system ────────────────────────────────
let currentTheme: ThemeName = "shiroscout-dark";
let version = 0;
const listeners = new Set<() => void>();

function bumpThemeVersion(): void {
  version++;
  for (const cb of listeners) {
    cb();
  }
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getSnapshot(): number {
  return version;
}

// ─── Public API ─────────────────────────────────────────────────

/** Get the current theme name */
export function getTheme(): ThemeName {
  return currentTheme;
}

/** Set the current theme (applies immediately) */
export function setTheme(name: ThemeName): void {
  if (name === currentTheme) return;
  currentTheme = name;
  applyTheme(name);
}

/** Initialize theme from localStorage */
export function initTheme(): void {
  const name = loadThemeName();
  currentTheme = name;
  applyTheme(name);
}

/** Cycle to the next theme in the list */
export function cycleTheme(): ThemeName {
  const idx = THEME_NAMES.indexOf(currentTheme);
  const next = THEME_NAMES[(idx + 1) % THEME_NAMES.length];
  setTheme(next);
  return next;
}

// ─── BACKWARD COMPATIBILITY EXPORTS ─────────────────────────────
// These allow old code using `ss.*` and `useSs()` to keep working
// while components are migrated to Tailwind classes.

export interface ThemeTokens {
  accentBlue: string;
  accentBlueBg: string;
  accentBlueBorder: string;
  badgeErr: string;
  badgeErrBg: string;
  badgeInfo: string;
  badgeInfoBg: string;
  badgeOk: string;
  badgeOkBg: string;
  badgePurple: string;
  badgePurpleBg: string;
  badgeWarn: string;
  badgeWarnBg: string;
  bgActive: string;
  bgBase: string;
  bgHover: string;
  bgRaised: string;
  bgSurface: string;
  border: string;
  borderSubtle: string;
  fontMono: string;
  fontUI: string;
  ledGreen: string;
  ledGreenGlow: string;
  ledGrey: string;
  ledRed: string;
  ledRedGlow: string;
  ledYellow: string;
  ledYellowGlow: string;
  logBarExp: number;
  logBarH: number;
  navbarH: number;
  navWidth: number;
  textMuted: string;
  textPrimary: string;
  textSecondary: string;
}

// Map from old token names to CSS var names
const TOKEN_MAP: Record<keyof ThemeTokens, string> = {
  bgBase: "--ss-base",
  bgSurface: "--ss-surface",
  bgRaised: "--ss-raised",
  bgHover: "--ss-hover",
  bgActive: "--ss-active",
  border: "--ss-border",
  borderSubtle: "--ss-border-subtle",
  textPrimary: "--ss-text-primary",
  textSecondary: "--ss-text-secondary",
  textMuted: "--ss-text-muted",
  accentBlue: "--ss-accent",
  accentBlueBg: "--ss-accent-bg",
  accentBlueBorder: "--ss-accent-border",
  ledGreen: "--ss-led-green",
  ledGreenGlow: "--ss-led-green-glow",
  ledYellow: "--ss-led-yellow",
  ledYellowGlow: "--ss-led-yellow-glow",
  ledRed: "--ss-led-red",
  ledRedGlow: "--ss-led-red-glow",
  ledGrey: "--ss-led-grey",
  badgeOkBg: "--ss-badge-ok-bg",
  badgeOk: "--ss-badge-ok",
  badgeWarnBg: "--ss-badge-warn-bg",
  badgeWarn: "--ss-badge-warn",
  badgeErrBg: "--ss-badge-err-bg",
  badgeErr: "--ss-badge-err",
  badgeInfoBg: "--ss-badge-info-bg",
  badgeInfo: "--ss-badge-info",
  badgePurpleBg: "--ss-badge-purple-bg",
  badgePurple: "--ss-badge-purple",
  navWidth: "--ss-nav-width",
  navbarH: "--ss-navbar-h",
  logBarH: "--ss-logbar-h",
  logBarExp: "--ss-logbar-exp",
  fontUI: "--ss-font-ui",
  fontMono: "--ss-font-mono",
};

const NUMERIC_KEYS: (keyof ThemeTokens)[] = ["navWidth", "navbarH", "logBarH", "logBarExp"];

function readCssVar(key: keyof ThemeTokens): string {
  const varName = TOKEN_MAP[key];
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  if (raw) return raw;
  // Known fallbacks
  const FALLBACKS: Partial<Record<keyof ThemeTokens, string>> = {
    bgBase: "#0d1117",
    bgSurface: "#161b22",
    textPrimary: "#e5e5e6",
    textSecondary: "#cacaca",
    textMuted: "#888888",
    border: "#30363d",
    accentBlue: "#58a6ff",
  };
  return FALLBACKS[key] ?? "#000";
}

function readNumericCssVar(key: keyof ThemeTokens): number {
  const raw = readCssVar(key);
  const num = Number.parseInt(raw, 10);
  return Number.isNaN(num) ? 0 : num;
}

/** Static export for files that cannot use hooks (backward compat) */
function buildTokens(): ThemeTokens {
  const tokens: Record<string, unknown> = {};
  for (const key of Object.keys(TOKEN_MAP) as (keyof ThemeTokens)[]) {
    if (NUMERIC_KEYS.includes(key)) {
      tokens[key] = readNumericCssVar(key);
    } else {
      tokens[key] = readCssVar(key);
    }
  }
  return tokens as unknown as ThemeTokens;
}

/** Backward-compat: read-only static snapshot (reads from CSS vars each call) */
export const ss: ThemeTokens = new Proxy({} as ThemeTokens, {
  get(_target, prop: string | symbol) {
    const key = prop as keyof ThemeTokens;
    if (TOKEN_MAP[key]) {
      if (NUMERIC_KEYS.includes(key)) {
        return readNumericCssVar(key);
      }
      return readCssVar(key);
    }
    return undefined;
  },
});

/** Backward-compat hook — reads tokens from CSS vars */
export function useSs(): ThemeTokens {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return buildTokens();
}

// ─── Legacy types (backward compat) ────────────────────────────
export type EnvType = "checking" | "workgroup" | "domain" | "azure";
export type SccmStatus = "checking" | "missing" | "stopped" | "running";
export type OnlineStatus = "checking" | "offline" | "slow" | "online";

export interface EnvState {
  domainName: string;
  envType: EnvType;
  latency: number;
  online: OnlineStatus;
  sccm: SccmStatus;
}

export const defaultEnvState: EnvState = {
  online: "checking",
  latency: 0,
  envType: "checking",
  domainName: "",
  sccm: "checking",
};
