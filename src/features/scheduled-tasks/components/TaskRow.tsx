import type { ScheduledTaskInfo } from "@/lib/tauri-commands";
import { ss } from "@/features/shell/theme";
import { taskStateLabel } from "../scheduled-tasks-utils";
import type { ActionStatus } from "../scheduled-tasks-types";
import { StatusBadge } from "./StatusBadge";
import { ActionBtn } from "./ActionBtn";
import { DetailField } from "./DetailField";

interface TaskRowProps {
  task: ScheduledTaskInfo;
  isExpanded: boolean;
  actionStatuses: {
    start: ActionStatus;
    stop: ActionStatus;
    enable: ActionStatus;
    disable: ActionStatus;
  };
  onToggle: () => void;
  onStart: () => void;
  onStop: () => void;
  onEnable: () => void;
  onDisable: () => void;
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

        <StatusBadge state={task.state} enabled={task.enabled} />

        <div
          style={{ display: "flex", gap: 3 }}
          onClick={(e) => e.stopPropagation()}
        >
          {task.state !== 4 && (
            <ActionBtn
              label="Start"
              onClick={onStart}
              status={actionStatuses.start}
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
          {task.state === 4 && (
            <ActionBtn
              label="Stop"
              onClick={onStop}
              status={actionStatuses.stop}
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
              value={task.last_run ? new Date(task.last_run).toLocaleString() : "Never"}
            />
            <DetailField
              label="Next Run"
              value={task.next_run ? new Date(task.next_run).toLocaleString() : "N/A"}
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
                label="Start"
                onClick={onStart}
                status={actionStatuses.start}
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
            {task.state === 4 && (
              <ActionBtn
                label="Stop"
                onClick={onStop}
                status={actionStatuses.stop}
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
                onClick={onEnable}
                status={actionStatuses.enable}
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
                onClick={onDisable}
                status={actionStatuses.disable}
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
}