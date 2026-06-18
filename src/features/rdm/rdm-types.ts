export interface RdpProfile {
  id: string;
  name: string;
  hostname: string;
  port: number;
  multiMonitor: boolean;
  adminSession: boolean;
  gatewayHost?: string;
  gatewayPort?: number;
  username?: string;
  domain?: string;
  fullScreen: boolean;
  desktopWidth: number;
  desktopHeight: number;
  createdAt: string;
  lastUsed: string | null;
}

export interface RdpHistoryEntry {
  hostname: string;
  timestamp: string;
}

export type ActionStatus = "idle" | "running" | "done" | "error";