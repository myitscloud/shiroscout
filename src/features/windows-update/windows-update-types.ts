export type UpdateStatus = "Installed" | "Pending" | "Failed" | "Downloading";
export type ToolStatus = "idle" | "running" | "done" | "error";

export interface WindowsUpdate {
  category: string;
  installedOn: string;
  kb: string;
  severity: "Critical" | "Important" | "Optional" | "Low";
  size: string;
  status: UpdateStatus;
  title: string;
}

export interface WuSettings {
  activeHours: string;
  autoUpdate: string;
  deliveryOpt: string;
  lastCheck: string;
  lastInstall: string;
}
