// ShiroScout design tokens — shared across all shell components
//
// Provides both dark and light token sets, plus a React hook `useSs()`
// that returns the correct tokens based on the current theme mode.
//
// Usage:
//   import { useSs } from "@/features/shell/theme";
//   function MyComponent() {
//     const ss = useSs();
//     return <div style={{ background: ss.bgSurface }}>...</div>;
//   }

import { useContext } from "react";
import { ThemeContext } from "./ThemeContext_shim";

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

// ─── Dark tokens (GitHub-dark inspired) ────────────────────────
const DARK: ThemeTokens = {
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

// Named exports for theme files
export { DARK };

// ─── Static export for files that cannot use hooks ─────────────
// Defaults to dark. Components should use useSs() for reactivity.
export const ss: ThemeTokens = DARK;

// ─── React hook — returns tokens from ThemeProvider or DARK ────
export function useSs(): ThemeTokens {
  try {
    const ctx = useContext(ThemeContext);
    if (ctx) {
      return ctx.tokens;
    }
  } catch {
    // Fallback if context not available
  }
  return DARK;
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