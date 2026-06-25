// ShiroScout design tokens — shared across all shell components
//
// Uses CSS custom properties for reactive theme switching.
// ThemeProvider sets --ss-* CSS vars on <html>, and useSs() reads them via
// getComputedStyle(). This eliminates React context for tokens and prevents
// circular dependency issues.
//
// Usage:
//   import { useSs } from "@/features/shell/theme";
//   function MyComponent() {
//     const ss = useSs();
//     return <div style={{ background: ss.bgSurface }}>...</div>;
//   }

import { useSyncExternalStore } from "react";

// ─── Theme tokens interface ────────────────────────────────────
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

// ─── CSS var name helper ────────────────────────────────────────
function cssVar(key: string): string {
  return `--ss-${key}`;
}

// ─── Dark tokens (GitHub-dark inspired) ────────────────────────
export const DARK: ThemeTokens = {
  bgBase: "#0d1117",
  bgSurface: "#161b22",
  bgRaised: "#1c2128",
  bgHover: "#21262d",
  bgActive: "#2d333b",
  border: "#30363d",
  borderSubtle: "#21262d",
  textPrimary: "#e5e5e6",
  textSecondary: "#cacaca",
  textMuted: "#888888",
  accentBlue: "#58a6ff",
  accentBlueBg: "#0d2748",
  accentBlueBorder: "#1f4068",
  ledGreen: "#3fb950",
  ledGreenGlow: "rgba(63,185,80,0.45)",
  ledYellow: "#d29922",
  ledYellowGlow: "rgba(210,153,34,0.45)",
  ledRed: "#f85149",
  ledRedGlow: "rgba(248,81,73,0.45)",
  ledGrey: "#484f58",
  badgeOkBg: "#0f2d17",
  badgeOk: "#3fb950",
  badgeWarnBg: "#2d1f00",
  badgeWarn: "#d29922",
  badgeErrBg: "#2d0f0f",
  badgeErr: "#f85149",
  badgeInfoBg: "#0d2748",
  badgeInfo: "#58a6ff",
  badgePurpleBg: "#1f1535",
  badgePurple: "#a371f7",
  navWidth: 220,
  navbarH: 46,
  logBarH: 34,
  logBarExp: 160,
  fontUI: "'IBM Plex Sans', system-ui, sans-serif",
  fontMono: "'JetBrains Mono', monospace",
};

// ─── Static export for files that cannot use hooks ─────────────
export const ss: ThemeTokens = DARK;

// ─── Helper: apply a token set as CSS vars on documentElement ───
export function applyTokensAsCssVars(tokens: ThemeTokens): void {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(tokens)) {
    root.style.setProperty(cssVar(key), String(value));
  }
}

// ─── Helper: read a single CSS var ─────────────────────────────
function getCssVar(key: keyof ThemeTokens): string {
  const root = document.documentElement;
  const raw = getComputedStyle(root).getPropertyValue(cssVar(key)).trim();
  if (raw) {
    return raw;
  }
  // Fallback to DARK
  return String(DARK[key]);
}

// ─── Subscription system for useSyncExternalStore ──────────────
let version = 0;
const listeners = new Set<() => void>();

function subscribeToCssVars(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getCssVarsSnapshot(): number {
  return version;
}

/** Call this after setting CSS vars to trigger re-renders */
export function bumpThemeVersion(): void {
  version++;
  for (const cb of listeners) {
    cb();
  }
}

// ─── React hook — reads tokens from CSS custom properties ─────
export function useSs(): ThemeTokens {
  // Subscribe to version bumps so component re-renders when vars change
  useSyncExternalStore(
    subscribeToCssVars,
    getCssVarsSnapshot,
    getCssVarsSnapshot
  );

  // Read each token from CSS vars (with DARK fallback)
  const keys = Object.keys(DARK) as (keyof ThemeTokens)[];
  const tokens: Partial<ThemeTokens> = {};
  for (const key of keys) {
    (tokens as Record<string, unknown>)[key] = getCssVar(key);
  }
  return tokens as ThemeTokens;
}

// ─── Types ─────────────────────────────────────────────────────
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
