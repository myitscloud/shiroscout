// ─── Remote Service Manager Types ─────────────────────────────

export type ServiceStatus =
  | "Running"
  | "Stopped"
  | "Paused"
  | "Starting"
  | "Stopping";
export type StartupType =
  | "Automatic"
  | "Manual"
  | "Disabled"
  | "Automatic (Delayed)";
export type ActionStatus = "idle" | "running" | "done" | "error";
export type FilterType = "All" | "Running" | "Stopped" | "Automatic";

export interface RemoteServiceDef {
  critical?: boolean;
  description: string;
  display: string;
  name: string;
  pid?: number;
  startup: StartupType;
  status: ServiceStatus;
}

export type ActionMap = Record<
  string,
  { start: ActionStatus; stop: ActionStatus; restart: ActionStatus }
>;
