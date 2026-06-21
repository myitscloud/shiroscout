// src/features/shell/ThemeContext_shim.ts
//
// Thin shim to break the circular dependency between theme.ts and ThemeProvider.tsx.
// Defines the context locally without importing theme.ts.
// Both theme.ts and ThemeProvider.tsx import this file.

import { createContext } from "react";

// Local copy of ThemeTokens to avoid circular import from theme.ts
export interface ShimeTokens {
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

export interface ThemeContextValue {
  tokens: ShimeTokens;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);