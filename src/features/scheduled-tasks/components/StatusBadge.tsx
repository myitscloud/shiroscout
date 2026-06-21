import { ss } from "@/features/shell/theme";
import { TASK_STATE, taskStateLabel } from "../scheduled-tasks-utils";

interface StatusBadgeProps {
  enabled: boolean | null;
  state: number;
}

export function StatusBadge({ state, enabled }: StatusBadgeProps) {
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
