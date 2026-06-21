import type { RdpHistoryEntry, RdpProfile } from "./rdm-types";

export const STORAGE_KEY_PROFILES = "shiroscout_rdp_profiles";
export const STORAGE_KEY_HISTORY = "shiroscout_rdp_history";

export const DEFAULT_PROFILE: Omit<
  RdpProfile,
  "id" | "createdAt" | "lastUsed"
> = {
  name: "",
  hostname: "",
  port: 3389,
  multiMonitor: false,
  adminSession: false,
  gatewayHost: "",
  gatewayPort: 443,
  username: "",
  domain: "",
  fullScreen: false,
  desktopWidth: 1280,
  desktopHeight: 720,
};

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function loadProfiles(): RdpProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROFILES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveProfiles(profiles: RdpProfile[]) {
  localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(profiles));
}

export function loadHistory(): RdpHistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveHistory(history: RdpHistoryEntry[]) {
  const trimmed = history.slice(0, 50);
  localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(trimmed));
}
