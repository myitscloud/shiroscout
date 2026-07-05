// src/features/shell/themePresets.ts
//
// Preset theme definitions for the Theme Studio.
// Each preset defines a complete set of ThemeTokens.
//
// Imported by ThemeProvider.tsx and ThemeStudio.tsx.

import type { ThemeTokens } from "./theme";

// Legacy DARK constant for backward compat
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

// Legacy preset exports — retained for backward compat
export const LIGHT: Partial<ThemeTokens> = {};
export const GITHUB_DARK: Partial<ThemeTokens> = {};
export const NORD: Partial<ThemeTokens> = {};
export const DRACULA: Partial<ThemeTokens> = {};
export const SOLARIZED_DARK: Partial<ThemeTokens> = {};
export const HORIZON: Partial<ThemeTokens> = {};
export const TOKYO_NIGHT: Partial<ThemeTokens> = {};
