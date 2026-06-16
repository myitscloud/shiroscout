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

// ─── Theme tokens interface ────────────────────────────────────
export interface ThemeTokens {
  bgBase: string;
  bgSurface: string;
  bgRaised: string;
  bgHover: string;
  bgActive: string;
  border: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentBlue: string;
  accentBlueBg: string;
  accentBlueBorder: string;
  ledGreen: string;
  ledGreenGlow: string;
  ledYellow: string;
  ledYellowGlow: string;
  ledRed: string;
  ledRedGlow: string;
  ledGrey: string;
  badgeOkBg: string;
  badgeOk: string;
  badgeWarnBg: string;
  badgeWarn: string;
  badgeErrBg: string;
  badgeErr: string;
  badgeInfoBg: string;
  badgeInfo: string;
  badgePurpleBg: string;
  badgePurple: string;
  navWidth: number;
  navbarH: number;
  logBarH: number;
  logBarExp: number;
  fontUI: string;
  fontMono: string;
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

// ─── Static export for files that cannot use hooks ─────────────
// Defaults to dark. Components should use useSs() for reactivity.
export const ss: ThemeTokens = DARK;

// ─── React hook — returns tokens for the current theme mode ────
// NOTE: Currently locked to dark mode. Light/system mode was disabled
// because the light theme needs significant color tuning across all
// 37 feature components. Re-enable when light theme is fully polished.
export function useSs(): ThemeTokens {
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
