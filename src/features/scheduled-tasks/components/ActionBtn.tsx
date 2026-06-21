import { useState } from "react";
import { ss } from "@/features/shell/theme";
import type { ActionStatus } from "../scheduled-tasks-types";

interface ActionBtnProps {
  disabled?: boolean;
  icon?: React.ReactNode;
  label: string;
  onClick: () => void;
  status?: ActionStatus;
  variant?: "default" | "success" | "danger";
}

export function ActionBtn({
  label,
  onClick,
  status,
  icon,
  variant = "default",
  disabled,
}: ActionBtnProps) {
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
        background: isRunning
          ? ss.bgActive
          : hov
            ? bgMap[variant]
            : ss.bgRaised,
        border: `1px solid ${isRunning ? ss.accentBlueBorder : hov ? ss.border : ss.border}`,
        borderRadius: 5,
        color: isRunning
          ? ss.accentBlue
          : hov
            ? colorMap[variant]
            : ss.textSecondary,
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
