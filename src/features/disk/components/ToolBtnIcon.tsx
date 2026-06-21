import { ss } from "@/features/shell/theme";
import type { ToolStatus } from "../types";

// ─── ToolBtnIcon Component ────────────────────────────────────
interface ToolBtnIconProps {
  status: ToolStatus;
}

export function ToolBtnIcon({ status }: ToolBtnIconProps) {
  if (status === "running") {
    return (
      <svg
        fill="none"
        height="11"
        stroke={ss.accentBlue}
        strokeWidth="2.5"
        style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="11"
      >
        <title>Loading</title>
        <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
        <polyline points="21 3 21 9 15 9" />
      </svg>
    );
  }
  if (status === "done") {
    return (
      <svg
        fill="none"
        height="11"
        stroke={ss.badgeOk}
        strokeWidth="2.5"
        style={{ flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="11"
      >
        <title>Done</title>
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  return (
    <svg
      fill="none"
      height="11"
      stroke="currentColor"
      strokeWidth="2"
      style={{ flexShrink: 0 }}
      viewBox="0 0 24 24"
      width="11"
    >
      <title>Run</title>
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}
