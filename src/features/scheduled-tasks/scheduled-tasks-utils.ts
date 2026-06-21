import type { ScheduledTaskInfo } from "@/lib/tauri-commands";
import type { FilterType } from "./scheduled-tasks-types";

/** PowerShell TaskState enum: 1=Disabled 2=Queued 3=Ready 4=Running */
export const TASK_STATE = {
  DISABLED: 1,
  QUEUED: 2,
  READY: 3,
  RUNNING: 4,
} as const;

export function taskStateLabel(state: number): string {
  switch (state) {
    case TASK_STATE.DISABLED:
      return "Disabled";
    case TASK_STATE.QUEUED:
      return "Queued";
    case TASK_STATE.READY:
      return "Ready";
    case TASK_STATE.RUNNING:
      return "Running";
    default:
      return `Unknown (${state})`;
  }
}

export function filterTasks(
  tasks: ScheduledTaskInfo[],
  filter: FilterType,
  search: string
): ScheduledTaskInfo[] {
  let list = tasks;

  if (filter === "Ready") {
    list = list.filter(
      (t) => t.state === TASK_STATE.READY && t.enabled !== false
    );
  } else if (filter === "Running") {
    list = list.filter((t) => t.state === TASK_STATE.RUNNING);
  } else if (filter === "Disabled") {
    list = list.filter(
      (t) => t.enabled === false || t.state === TASK_STATE.DISABLED
    );
  } else if (filter === "Not Enabled") {
    list = list.filter((t) => t.enabled === false);
  }

  if (search.trim()) {
    const q = search.toLowerCase();
    list = list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.path.toLowerCase().includes(q) ||
        (t.author && t.author.toLowerCase().includes(q)) ||
        (t.description && t.description.toLowerCase().includes(q))
    );
  }

  return list;
}

export function computeStats(tasks: ScheduledTaskInfo[]) {
  const total = tasks.length;
  const running = tasks.filter((t) => t.state === TASK_STATE.RUNNING).length;
  const ready = tasks.filter(
    (t) => t.state === TASK_STATE.READY && t.enabled !== false
  ).length;
  const disabled = tasks.filter(
    (t) => t.enabled === false || t.state === TASK_STATE.DISABLED
  ).length;
  return { total, running, ready, disabled };
}
