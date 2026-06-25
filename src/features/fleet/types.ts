// src/features/fleet/types.ts

export interface FleetComputer {
  cpu?: string | null;
  diskFreePct?: number | null;
  groupName?: string | null;
  hostname: string;
  lastScan?: string | null; // ISO timestamp
  osName?: string | null;
  pingMs?: number | null;
  ramGb?: number | null;
  status: "Ready" | "AccessDenied" | "Offline" | "Scanning" | "Idle" | string;
  targetType: "Local" | "Domain" | "Workgroup" | "Unknown" | string;
}
