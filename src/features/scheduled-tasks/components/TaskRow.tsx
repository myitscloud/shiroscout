import { ss } from "@/features/shell/theme";
import type { ScheduledTaskInfo } from "@/lib/tauri-commands";
import type { ActionStatus } from "../scheduled-tasks-types";
import { taskStateLabel } from "../scheduled-tasks-utils";
import { ActionBtn } from "./ActionBtn";
import { DetailField } from "./DetailField";
import { StatusBadge } from "./StatusBadge";

interface TaskRowProps {
  actionStatuses: {
    start: ActionStatus;
    stop: ActionStatus;
    enable: ActionStatus;
    disable: ActionStatus;
  };
  isExpanded: boolean;
  onDisable: () => void;
  onEnable: () => void;
  onStart: () => void;
  onStop: () => void;
  onToggle: () => void;
  task: ScheduledTaskInfo;
}

export function TaskRow({
  task,
  isExpanded,
  actionStatuses,
  onToggle,
  onStart,
  onStop,
  onEnable,
  onDisable,
}: TaskRowProps) {
  return (
    <div
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        overflow: "hidden",
      }}
    >
      {/* Collapsed row */}
      <div
        onClick={onToggle}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.background = ss.bgHover;
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background = "transparent";
        }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "8px 12px",
          cursor: "pointer",
          transition: "background .12s",
        }}
      >
        <svg
          fill="none"
          height="10"
          stroke={ss.textMuted}
          strokeWidth="2"
          style={{
            transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
            transition: "transform .15s",
            flexShrink: 0,
          }}
          viewBox="0 0 24 24"
          width="10"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>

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

        <StatusBadge enabled={task.enabled} state={task.state} />

        <div
          onClick={(e) => e.stopPropagation()}
          style={{ display: "flex", gap: 3 }}
        >
          {task.state !== 4 && (
            <ActionBtn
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
              label="Start"
              onClick={onStart}
              status={actionStatuses.start}
              variant="success"
            />
          )}
          {task.state === 4 && (
            <ActionBtn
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
              label="Stop"
              onClick={onStop}
              status={actionStatuses.stop}
              variant="danger"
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
              value={
                task.enabled === null ? "Unknown" : task.enabled ? "Yes" : "No"
              }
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
                task.next_run ? new Date(task.next_run).toLocaleString() : "N/A"
              }
            />
            <DetailField label="Author" value={task.author ?? "Unknown"} />
            <DetailField label="Task Path" value={task.path} />
          </div>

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

          <div
            style={{
              display: "flex",
              gap: 4,
              flexWrap: "wrap",
              borderTop: `1px solid ${ss.border}`,
              paddingTop: 8,
            }}
          >
            {task.state !== 4 && (
              <ActionBtn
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
                label="Start"
                onClick={onStart}
                status={actionStatuses.start}
                variant="success"
              />
            )}
            {task.state === 4 && (
              <ActionBtn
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
                label="Stop"
                onClick={onStop}
                status={actionStatuses.stop}
                variant="danger"
              />
            )}
            {task.enabled === false && (
              <ActionBtn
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
                label="Enable"
                onClick={onEnable}
                status={actionStatuses.enable}
                variant="success"
              />
            )}
            {task.enabled !== false && (
              <ActionBtn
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
                label="Disable"
                onClick={onDisable}
                status={actionStatuses.disable}
                variant="danger"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
