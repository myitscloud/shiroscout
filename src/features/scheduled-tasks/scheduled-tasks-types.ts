export type ActionStatus = "idle" | "running" | "done" | "error";
export type FilterType =
  | "All"
  | "Ready"
  | "Running"
  | "Disabled"
  | "Not Enabled";

export interface TaskActionMap {
  [taskPath: string]: {
    start: ActionStatus;
    stop: ActionStatus;
    enable: ActionStatus;
    disable: ActionStatus;
  };
}
