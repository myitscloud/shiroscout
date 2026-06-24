// src/features/fleet/types.ts

export interface FleetComputer {
  hostname: string;
  groupName?: string | null;
  status: "Ready" | "AccessDenied" | "Offline" | "Scanning" | "Idle" | string;
  targetType: "Local" | "Domain" | "Workgroup" | "Unknown" | string;
  pingMs?: number | null;
  osName?: string | null;
  cpu?: string | null;
  ramGb?: number | null;
  diskFreePct?: number | null;
  lastScan?: string | null; // ISO timestamp
}
