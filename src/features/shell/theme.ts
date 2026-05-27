// ShiroScout design tokens — shared across all shell components
export const ss = {
  // Backgrounds
  bgBase:    "#0d1117",
  bgSurface: "#161b22",
  bgRaised:  "#1c2128",
  bgHover:   "#21262d",
  bgActive:  "#2d333b",

  // Borders
  border:       "#30363d",
  borderSubtle: "#21262d",

  // Text
  textPrimary:   "#e5e5e6",   // was #e6edf3
  textSecondary: "#cacaca",   // was #8b949e
  textMuted:     "#888888",

  // Accent
  accentBlue:   "#58a6ff",
  accentBlueBg: "#0d2748",
  accentBlueBorder: "#1f4068",

  // LED / status colors
  ledGreen:      "#3fb950",
  ledGreenGlow:  "rgba(63,185,80,0.45)",
  ledYellow:     "#d29922",
  ledYellowGlow: "rgba(210,153,34,0.45)",
  ledRed:        "#f85149",
  ledRedGlow:    "rgba(248,81,73,0.45)",
  ledGrey:       "#484f58",

  // Badge backgrounds + text
  badgeOkBg:     "#0f2d17",
  badgeOk:       "#3fb950",
  badgeWarnBg:   "#2d1f00",
  badgeWarn:     "#d29922",
  badgeErrBg:    "#2d0f0f",
  badgeErr:      "#f85149",
  badgeInfoBg:   "#0d2748",
  badgeInfo:     "#58a6ff",
  badgePurpleBg: "#1f1535",
  badgePurple:   "#a371f7",

  // Dimensions
  navWidth:  220,
  navbarH:   46,
  logBarH:   34,
  logBarExp: 160,

  // Fonts
  fontUI:   "'IBM Plex Sans', system-ui, sans-serif",
  fontMono: "'JetBrains Mono', monospace",
} as const;

export type EnvType    = "checking" | "workgroup" | "domain" | "azure";
export type SccmStatus = "checking" | "missing"   | "stopped" | "running";
export type OnlineStatus = "checking" | "offline"  | "slow"    | "online";

export interface EnvState {
  online:    OnlineStatus;
  latency:   number;
  envType:   EnvType;
  domainName: string;
  sccm:      SccmStatus;
}

export const defaultEnvState: EnvState = {
  online:     "checking",
  latency:    0,
  envType:    "checking",
  domainName: "",
  sccm:       "checking",
};
