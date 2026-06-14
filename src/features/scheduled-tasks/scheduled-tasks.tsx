// src/features/scheduled-tasks/scheduled-tasks.tsx
//
// Scheduled Tasks Manager — Item 2 of Phase 2 roadmap.
// View, start, stop, enable, disable tasks on local or remote PCs.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  getScheduledTasks,
  startScheduledTask as startTask,
  stopScheduledTask as stopTask,
  enableScheduledTask as enableTask,
  disableScheduledTask as disableTask,
  type ScheduledTaskInfo,
} from "@/lib/tauri-commands";
import { TableSkeleton } from "@/components/common";
import { exportToCsv } from "@/lib/export-utils";

// ─── Types ────────────────────────────────────────────────────

type ActionStatus = "idle" | "running" | "done" | "error";
type FilterType = "All" | "Ready" | "Running" | "Disabled" | "Not Enabled";

/** PowerShell TaskState enum: 1=Disabled 2=Queued 3=Ready 4=Running */
const TASK_STATE = { DISABLED: 1, QUEUED: 2, READY: 3, RUNNING: 4 } as const;

function taskStateLabel(state: number): string {
  switch (state) {
    case TASK_STATE.DISABLED: return "Disabled";
    case TASK_STATE.QUEUED: return "Queued";
    case TASK_STATE.READY: return "Ready";
    case TASK_STATE.RUNNING: return "Running";
    default: return `Unknown (${state})`;
  }
}

interface TaskActionMap {
  [taskPath: string]: {
    start: ActionStatus;
    stop: ActionStatus;
    enable: ActionStatus;
    disable: ActionStatus;
  };
}

// ─── Micro-components ─────────────────────────────────────────

function StatusBadge({ state, enabled }: { state: number; enabled: boolean | null }) {
  const isReady = state === TASK_STATE.READY && enabled !== false;
  const isRunning = state === TASK_STATE.RUNNING;
  const isDisabled = enabled === false || state === TASK_STATE.DISABLED;

  let bg: string;
  let color: string;
  let label: string;

  if (isRunning) {
    bg = ss.badgeOkBg;
    color = ss.badgeOk;
    label = "Running";
  } else if (isReady) {
    bg = ss.badgeInfoBg;
    color = ss.badgeInfo;
    label = "Ready";
  } else if (isDisabled) {
    bg = ss.badgeErrBg;
    color = ss.badgeErr;
    label = "Disabled";
  } else {
    bg = ss.badgeWarnBg;
    color = ss.badgeWarn;
    label = taskStateLabel(state);
  }

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      <div
        style={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          background: color,
          flexShrink: 0,
        }}
      />
      {label}
    </span>
  );
}

function ActionBtn({
  label,
  onClick,
  status,
  icon,
  variant = "default",
  disabled,
}: {
  label: string;
  onClick: () => void;
  status?: ActionStatus;
  icon?: React.ReactNode;
  variant?: "default" | "success" | "danger";
  disabled?: boolean;
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";

  const colorMap: Record<string, string> = {
    default: ss.textSecondary,
    success: ss.badgeOk,
    danger: ss.badgeErr,
  };

  const bgMap: Record<string, string> = {
    default: ss.bgActive,
    success: ss.badgeOkBg,
    danger: ss.badgeErrBg,
  };

  return (
    <button
      disabled={disabled || isRunning}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: "3px 8px",
        height: 22,
        fontSize: 9,
        fontFamily: ss.fontUI,
        background: isRunning ? ss.bgActive : hov ? bgMap[variant] : ss.bgRaised,
        border: `1px solid ${isRunning ? ss.accentBlueBorder : hov ? ss.border : ss.border}`,
        borderRadius: 5,
        color: isRunning ? ss.accentBlue : hov ? colorMap[variant] : ss.textSecondary,
        cursor: disabled || isRunning ? "not-allowed" : "pointer",
        opacity: disabled ? 0.4 : 1,
        transition: "all .12s",
      }}
    >
      {isRunning ? (
        <svg
          fill="none"
          height="9"
          stroke={ss.accentBlue}
          strokeWidth="2.5"
          style={{ animation: "ss-spin .8s linear infinite" }}
          viewBox="0 0 24 24"
          width="9"
        >
          <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
          <polyline points="21 3 21 9 15 9" />
        </svg>
      ) : (
        icon
      )}
      {label}
    </button>
  );
}

// ─── Main Component ───────────────────────────────────────────

export default function ScheduledTasksPage() {
  const { addLog } = useEnvironment();

  const [tasks, setTasks] = useState<ScheduledTaskInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>("All");
  const [search, setSearch] = useState("");
  const [remoteTarget, setRemoteTarget] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [actions, setActions] = useState<TaskActionMap>({});
  const [expandedTask, setExpandedTask] = useState<string | null>(null);

  // ── Load tasks ─────────────────────────────────────────────

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const target = remoteTarget.trim() || undefined;
      const result = await getScheduledTasks(target);
      setTasks(result);
      addLog(
        "log-info",
        `Scheduled tasks loaded: ${result.length} tasks${target ? ` from ${target}` : " (local)"}`
      );
    } catch (err) {
      const msg = String(err);
      setError(msg);
      addLog("log-err", `Failed to load scheduled tasks: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [remoteTarget, addLog]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks, refreshKey]);

  // ── Action helpers ─────────────────────────────────────────

  const getActionKey = useCallback((task: ScheduledTaskInfo) => {
    return `${task.path}\\${task.name}`;
  }, []);

  const getActionStatus = useCallback(
    (task: ScheduledTaskInfo, action: keyof TaskActionMap[string]) => {
      const key = getActionKey(task);
      return actions[key]?.[action] ?? "idle";
    },
    [actions, getActionKey]
  );

  const setActionStatus = useCallback(
    (task: ScheduledTaskInfo, action: keyof TaskActionMap[string], status: ActionStatus) => {
      const key = getActionKey(task);
      setActions((prev) => ({
        ...prev,
        [key]: { ...prev[key], [action]: status },
      }));
    },
    [getActionKey]
  );

  const performAction = useCallback(
    async (
      task: ScheduledTaskInfo,
      action: "start" | "stop" | "enable" | "disable",
      fn: (name: string, path: string, target?: string) => Promise<void>,
      actionLabel: string
    ) => {
      setActionStatus(task, action, "running");
      try {
        const target = remoteTarget.trim() || undefined;
        await fn(task.name, task.path, target);
        setActionStatus(task, action, "done");
        addLog("log-info", `Scheduled task '${task.name}': ${actionLabel} succeeded`);
        // Reload tasks to reflect new state
        setTimeout(() => setRefreshKey((k) => k + 1), 500);
      } catch (err) {
        setActionStatus(task, action, "error");
        addLog("log-err", `Scheduled task '${task.name}': ${actionLabel} failed — ${err}`);
        setTimeout(() => setActionStatus(task, action, "idle"), 3000);
      }
    },
    [remoteTarget, addLog, setActionStatus]
  );

  // ── Filtering & search ─────────────────────────────────────

  const filteredTasks = useMemo(() => {
    let list = tasks;

    // Apply filter
    if (filter === "Ready") list = list.filter((t) => t.state === TASK_STATE.READY && t.enabled !== false);
    else if (filter === "Running") list = list.filter((t) => t.state === TASK_STATE.RUNNING);
    else if (filter === "Disabled") list = list.filter((t) => t.enabled === false || t.state === TASK_STATE.DISABLED);
    else if (filter === "Not Enabled") list = list.filter((t) => t.enabled === false);

    // Apply search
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
  }, [tasks, filter, search]);

  // ── Stats ──────────────────────────────────────────────────

  const stats = useMemo(() => {
    const total = tasks.length;
    const running = tasks.filter((t) => t.state === TASK_STATE.RUNNING).length;
    const ready = tasks.filter((t) => t.state === TASK_STATE.READY && t.enabled !== false).length;
    const disabled = tasks.filter((t) => t.enabled === false || t.state === TASK_STATE.DISABLED).length;
    return { total, running, ready, disabled };
  }, [tasks]);

  // ── Render ─────────────────────────────────────────────────

  return (
    <div
      style={{
        padding: 20,
        fontFamily: ss.fontUI,
        color: ss.textPrimary,
        maxWidth: 1200,
        margin: "0 auto",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 20,
        }}
      >
        <svg
          fill="none"
          height="20"
          stroke={ss.accentBlue}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="20"
        >
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
        <span style={{ fontSize: 15, fontWeight: 600, color: ss.textPrimary }}>
          Scheduled Tasks Manager
        </span>
      </div>

      {/* Remote target + refresh */}
      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "flex-end",
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <div style={{ flex: 1, minWidth: 200 }}>
          <label
            style={{
              fontSize: 10,
              color: ss.textMuted,
              fontFamily: ss.fontUI,
              fontWeight: 500,
              display: "block",
              marginBottom: 3,
            }}
          >
            Remote PC (optional)
          </label>
          <input
            value={remoteTarget}
            onChange={(e) => setRemoteTarget(e.target.value)}
            placeholder="e.g. pc-01.corp.local"
            style={{
              padding: "5px 8px",
              fontSize: 11,
              fontFamily: ss.fontMono,
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 5,
              color: ss.textPrimary,
              outline: "none",
              width: "100%",
              boxSizing: "border-box",
            }}
          />
        </div>
        <ActionBtn
          label="Refresh"
          onClick={() => setRefreshKey((k) => k + 1)}
          icon={
            <svg
              fill="none"
              height="9"
              stroke="currentColor"
              strokeWidth="2.5"
              viewBox="0 0 24 24"
              width="9"
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
          }
        />
      </div>

      {/* Stats bar */}
      <div
        style={{
          display: "flex",
          gap: 12,
          marginBottom: 12,
          flexWrap: "wrap",
        }}
      >
        <StatBox label="Total" value={stats.total} color={ss.textPrimary} />
        <StatBox label="Running" value={stats.running} color={ss.badgeOk} />
        <StatBox label="Ready" value={stats.ready} color={ss.badgeInfo} />
        <StatBox label="Disabled" value={stats.disabled} color={ss.badgeErr} />
      </div>

      {/* Filter + search */}
      <div
        style={{
          display: "flex",
          gap: 8,
          marginBottom: 12,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {(["All", "Ready", "Running", "Disabled", "Not Enabled"] as FilterType[]).map(
            (f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                style={{
                  padding: "3px 10px",
                  fontSize: 10,
                  fontFamily: ss.fontMono,
                  background: filter === f ? ss.accentBlueBg : ss.bgRaised,
                  border: `1px solid ${filter === f ? ss.accentBlueBorder : ss.border}`,
                  borderRadius: 12,
                  color: filter === f ? ss.accentBlue : ss.textSecondary,
                  cursor: "pointer",
                  transition: "all .12s",
                }}
              >
                {f}
              </button>
            )
          )}
        </div>
        <div style={{ flex: 1, minWidth: 150 }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            maxLength={200}
            style={{
              padding: "4px 8px",
              fontSize: 11,
              fontFamily: ss.fontMono,
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 5,
              color: ss.textPrimary,
              outline: "none",
              width: "100%",
              boxSizing: "border-box",
            }}
          />
        </div>
        <button
          onClick={() =>
            exportToCsv(
              filteredTasks.map((t) => ({
                Name: t.name,
                Path: t.path,
                State: taskStateLabel(t.state),
                Enabled: t.enabled === null ? "Unknown" : t.enabled ? "Yes" : "No",
                "Last Run": t.last_run ?? "",
                "Next Run": t.next_run ?? "",
                Author: t.author ?? "",
                Description: t.description ?? "",
              })),
              "scheduled-tasks.csv",
            )
          }
          style={{
            padding: "5px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
          }}
          title="Export as CSV"
        >
          Export CSV
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div
          style={{
            padding: "10px 14px",
            background: ss.badgeErrBg,
            border: `1px solid ${ss.badgeErr}`,
            borderRadius: 6,
            fontSize: 11,
            color: ss.badgeErr,
            fontFamily: ss.fontMono,
            marginBottom: 12,
          }}
        >
          {error}
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div style={{ padding: "20px 0" }}>
          <TableSkeleton rows={8} columns={4} />
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && filteredTasks.length === 0 && (
        <div
          style={{
            textAlign: "center",
            padding: "40px 0",
            fontSize: 11,
            color: ss.textMuted,
          }}
        >
          {tasks.length === 0
            ? "No scheduled tasks found."
            : "No tasks match the current filter or search."}
        </div>
      )}

      {/* Task list */}
      {!loading && filteredTasks.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {filteredTasks.map((task) => {
            const key = getActionKey(task);
            const isExpanded = expandedTask === key;

            return (
              <div
                key={key}
                style={{
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  overflow: "hidden",
                }}
              >
                {/* Task row (collapsed) */}
                <div
                  onClick={() => setExpandedTask(isExpanded ? null : key)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 12px",
                    cursor: "pointer",
                    transition: "background .12s",
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.background = ss.bgHover;
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.background = "transparent";
                  }}
                >
                  {/* Expand icon */}
                  <svg
                    fill="none"
                    height="10"
                    stroke={ss.textMuted}
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="10"
                    style={{
                      transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
                      transition: "transform .15s",
                      flexShrink: 0,
                    }}
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>

                  {/* Task name */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: ss.textPrimary,
                        fontFamily: ss.fontMono,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {task.name}
                    </div>
                    <div
                      style={{
                        fontSize: 9,
                        color: ss.textMuted,
                        fontFamily: ss.fontMono,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {task.path}
                    </div>
                  </div>

                  {/* Status badge */}
                  <StatusBadge state={task.state} enabled={task.enabled} />

                  {/* Quick actions (visible when collapsed) */}
                  <div
                    style={{ display: "flex", gap: 3 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {task.state !== TASK_STATE.RUNNING && (
                      <ActionBtn
                        label="Start"
                        onClick={() =>
                          performAction(task, "start", startTask, "start")
                        }
                        status={getActionStatus(task, "start")}
                        variant="success"
                        icon={
                          <svg
                            fill="none"
                            height="8"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            viewBox="0 0 24 24"
                            width="8"
                          >
                            <polygon points="5 3 19 12 5 21 5 3" />
                          </svg>
                        }
                      />
                    )}
                    {task.state === TASK_STATE.RUNNING && (
                      <ActionBtn
                        label="Stop"
                        onClick={() =>
                          performAction(task, "stop", stopTask, "stop")
                        }
                        status={getActionStatus(task, "stop")}
                        variant="danger"
                        icon={
                          <svg
                            fill="none"
                            height="8"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            viewBox="0 0 24 24"
                            width="8"
                          >
                            <rect height="16" width="16" x="4" y="4" />
                          </svg>
                        }
                      />
                    )}
                  </div>
                </div>

                {/* Expanded details */}
                {isExpanded && (
                  <div
                    style={{
                      borderTop: `1px solid ${ss.border}`,
                      padding: "10px 12px 12px",
                      background: ss.bgSurface,
                    }}
                  >
                    {/* Details grid */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: "6px 16px",
                        marginBottom: 10,
                      }}
                    >
                      <DetailField label="State" value={taskStateLabel(task.state)} />
                      <DetailField
                        label="Enabled"
                        value={task.enabled === null ? "Unknown" : task.enabled ? "Yes" : "No"}
                      />
                      <DetailField
                        label="Last Run"
                        value={
                          task.last_run
                            ? new Date(task.last_run).toLocaleString()
                            : "Never"
                        }
                      />
                      <DetailField
                        label="Next Run"
                        value={
                          task.next_run
                            ? new Date(task.next_run).toLocaleString()
                            : "N/A"
                        }
                      />
                      <DetailField
                        label="Author"
                        value={task.author ?? "Unknown"}
                      />
                      <DetailField label="Task Path" value={task.path} />
                    </div>

                    {/* Description */}
                    {task.description && (
                      <div
                        style={{
                          fontSize: 10,
                          color: ss.textSecondary,
                          fontFamily: ss.fontUI,
                          marginBottom: 10,
                          lineHeight: 1.5,
                          padding: "6px 8px",
                          background: ss.bgRaised,
                          borderRadius: 4,
                        }}
                      >
                        {task.description}
                      </div>
                    )}

                    {/* Action buttons */}
                    <div
                      style={{
                        display: "flex",
                        gap: 4,
                        flexWrap: "wrap",
                        borderTop: `1px solid ${ss.border}`,
                        paddingTop: 8,
                      }}
                    >
                      {task.state !== TASK_STATE.RUNNING && (
                        <ActionBtn
                          label="Start"
                          onClick={() =>
                            performAction(task, "start", startTask, "start")
                          }
                          status={getActionStatus(task, "start")}
                          variant="success"
                          icon={
                            <svg
                              fill="none"
                              height="8"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              viewBox="0 0 24 24"
                              width="8"
                            >
                              <polygon points="5 3 19 12 5 21 5 3" />
                            </svg>
                          }
                        />
                      )}
                      {task.state === TASK_STATE.RUNNING && (
                        <ActionBtn
                          label="Stop"
                          onClick={() =>
                            performAction(task, "stop", stopTask, "stop")
                          }
                          status={getActionStatus(task, "stop")}
                          variant="danger"
                          icon={
                            <svg
                              fill="none"
                              height="8"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              viewBox="0 0 24 24"
                              width="8"
                            >
                              <rect height="16" width="16" x="4" y="4" />
                            </svg>
                          }
                        />
                      )}
                      {task.enabled === false && (
                        <ActionBtn
                          label="Enable"
                          onClick={() =>
                            performAction(task, "enable", enableTask, "enable")
                          }
                          status={getActionStatus(task, "enable")}
                          variant="success"
                          icon={
                            <svg
                              fill="none"
                              height="8"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              viewBox="0 0 24 24"
                              width="8"
                            >
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          }
                        />
                      )}
                      {task.enabled !== false && (
                        <ActionBtn
                          label="Disable"
                          onClick={() =>
                            performAction(task, "disable", disableTask, "disable")
                          }
                          status={getActionStatus(task, "disable")}
                          variant="danger"
                          icon={
                            <svg
                              fill="none"
                              height="8"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              viewBox="0 0 24 24"
                              width="8"
                            >
                              <line x1="18" x2="6" y1="6" y2="18" />
                              <line x1="6" x2="18" y1="6" y2="18" />
                            </svg>
                          }
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Helper sub-components ────────────────────────────────────

function StatBox({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        padding: "6px 14px",
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      <span
        style={{
          fontSize: 16,
          fontWeight: 700,
          fontFamily: ss.fontMono,
          color,
        }}
      >
        {value}
      </span>
      <span
        style={{
          fontSize: 10,
          color: ss.textMuted,
          fontFamily: ss.fontUI,
        }}
      >
        {label}
      </span>
    </div>
  );
}

function DetailField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div>
      <div
        style={{
          fontSize: 9,
          color: ss.textMuted,
          fontFamily: ss.fontUI,
          textTransform: "uppercase",
          letterSpacing: ".05em",
          marginBottom: 1,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 11,
          color: ss.textPrimary,
          fontFamily: ss.fontMono,
        }}
      >
        {value}
      </div>
    </div>
  );
}