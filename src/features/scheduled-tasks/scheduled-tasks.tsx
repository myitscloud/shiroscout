import { useCallback, useEffect, useMemo, useState } from "react";
import { TableSkeleton } from "@/components/common";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { exportToCsv } from "@/lib/export-utils";
import {
  disableScheduledTask as disableTask,
  enableScheduledTask as enableTask,
  getScheduledTasks,
  type ScheduledTaskInfo,
  startScheduledTask as startTask,
  stopScheduledTask as stopTask,
} from "@/lib/tauri-commands";
import { ActionBtn } from "./components/ActionBtn";
import { StatBox } from "./components/StatBox";
import { TaskRow } from "./components/TaskRow";
import type {
  ActionStatus,
  FilterType,
  TaskActionMap,
} from "./scheduled-tasks-types";
import {
  computeStats,
  filterTasks,
  taskStateLabel,
} from "./scheduled-tasks-utils";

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

  const getActionKey = useCallback((task: ScheduledTaskInfo) => {
    return `${task.path}\\${task.name}`;
  }, []);

  const setActionStatus = useCallback(
    (
      task: ScheduledTaskInfo,
      action: keyof TaskActionMap[string],
      status: ActionStatus
    ) => {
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
        addLog(
          "log-info",
          `Scheduled task '${task.name}': ${actionLabel} succeeded`
        );
        setTimeout(() => setRefreshKey((k) => k + 1), 500);
      } catch (err) {
        setActionStatus(task, action, "error");
        addLog(
          "log-err",
          `Scheduled task '${task.name}': ${actionLabel} failed — ${err}`
        );
        setTimeout(() => setActionStatus(task, action, "idle"), 3000);
      }
    },
    [remoteTarget, addLog, setActionStatus]
  );

  const filteredTasks = useMemo(
    () => filterTasks(tasks, filter, search),
    [tasks, filter, search]
  );

  const stats = useMemo(() => computeStats(tasks), [tasks]);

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
            value={remoteTarget}
          />
        </div>
        <ActionBtn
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
          label="Refresh"
          onClick={() => setRefreshKey((k) => k + 1)}
        />
      </div>

      <div
        style={{
          display: "flex",
          gap: 12,
          marginBottom: 12,
          flexWrap: "wrap",
        }}
      >
        <StatBox color={ss.textPrimary} label="Total" value={stats.total} />
        <StatBox color={ss.badgeOk} label="Running" value={stats.running} />
        <StatBox color={ss.badgeInfo} label="Ready" value={stats.ready} />
        <StatBox color={ss.badgeErr} label="Disabled" value={stats.disabled} />
      </div>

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
          {(
            [
              "All",
              "Ready",
              "Running",
              "Disabled",
              "Not Enabled",
            ] as FilterType[]
          ).map((f) => (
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
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 150 }}>
          <input
            maxLength={200}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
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
            value={search}
          />
        </div>
        <button
          onClick={() =>
            exportToCsv(
              filteredTasks.map((t) => ({
                Name: t.name,
                Path: t.path,
                State: taskStateLabel(t.state),
                Enabled:
                  t.enabled === null ? "Unknown" : t.enabled ? "Yes" : "No",
                "Last Run": t.last_run ?? "",
                "Next Run": t.next_run ?? "",
                Author: t.author ?? "",
                Description: t.description ?? "",
              })),
              "scheduled-tasks.csv"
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

      {loading && (
        <div style={{ padding: "20px 0" }}>
          <TableSkeleton columns={4} rows={8} />
        </div>
      )}

      {!(loading || error) && filteredTasks.length === 0 && (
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

      {!loading && filteredTasks.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {filteredTasks.map((task) => {
            const key = getActionKey(task);
            const isExpanded = expandedTask === key;
            const acts = actions[key] ?? {
              start: "idle" as ActionStatus,
              stop: "idle" as ActionStatus,
              enable: "idle" as ActionStatus,
              disable: "idle" as ActionStatus,
            };

            return (
              <TaskRow
                actionStatuses={acts}
                isExpanded={isExpanded}
                key={key}
                onDisable={() =>
                  performAction(task, "disable", disableTask, "disable")
                }
                onEnable={() =>
                  performAction(task, "enable", enableTask, "enable")
                }
                onStart={() => performAction(task, "start", startTask, "start")}
                onStop={() => performAction(task, "stop", stopTask, "stop")}
                onToggle={() => setExpandedTask(isExpanded ? null : key)}
                task={task}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
