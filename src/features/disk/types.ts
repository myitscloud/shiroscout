// ─── Disk Types ────────────────────────────────────────────────

export type ToolStatus = "idle" | "running" | "done" | "error";

export interface DriveInfo {
  filesystem: string;
  health: "Healthy" | "Warning" | "Critical";
  label: string;
  letter: string;
  totalGB: number;
  type: "SSD" | "HDD" | "USB" | "Network";
  usedGB: number;
}

export interface SmartData {
  powerOnHours: number | null;
  readErrorsTotal: number | null;
  readLatencyMax: number | null;
  startStopCycleCount: number | null;
  temperature: number | null;
  wear: number | null;
  writeErrorsTotal: number | null;
  writeLatencyMax: number | null;
}

export type HoverVariant = "default" | "success" | "warning" | "danger";

export const NO_DRIVES: DriveInfo[] = [];
