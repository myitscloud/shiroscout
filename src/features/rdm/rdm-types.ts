export interface RdpProfile {
  adminSession: boolean;
  createdAt: string;
  desktopHeight: number;
  desktopWidth: number;
  domain?: string;
  fullScreen: boolean;
  gatewayHost?: string;
  gatewayPort?: number;
  hostname: string;
  id: string;
  lastUsed: string | null;
  multiMonitor: boolean;
  name: string;
  port: number;
  username?: string;
}

export interface RdpHistoryEntry {
  hostname: string;
  timestamp: string;
}

export type ActionStatus = "idle" | "running" | "done" | "error";
