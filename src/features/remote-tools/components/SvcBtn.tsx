import { useState } from "react";
import { ss } from "@/features/shell/theme";
import type { ActionStatus } from "../remote-service-manager-types";

// ─── SvcBtn Component ────────────────────────────────────────
export interface SvcBtnProps {
  disabled?: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  status: ActionStatus;
  variant?: "default" | "success" | "danger";
}

export function SvcBtn({
  label,
  icon,
  onClick,
  status,
  disabled,
  variant = "default",
}: SvcBtnProps) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";

  const hoverBg: Record<string, string> = {
    default: ss.bgActive,
    success: ss.badgeOkBg,
    danger: ss.badgeErrBg,
  };
  const hoverColor: Record<string, string> = {
    default: ss.textPrimary,
    success: ss.badgeOk,
    danger: ss.badgeErr,
  };
  const hoverBorder: Record<string, string> = {
    default: "#444c56",
    success: "rgba(63,185,80,.35)",
    danger: "rgba(248,81,73,.35)",
  };

  const bg = disabled
    ? "transparent"
    : isRunning
      ? ss.bgActive
      : isDone
        ? ss.badgeOkBg
        : isError
          ? ss.badgeErrBg
          : hov
            ? hoverBg[variant]
            : ss.bgRaised;

  const color = disabled
    ? ss.textMuted
    : isRunning
      ? ss.accentBlue
      : isDone
        ? ss.badgeOk
        : isError
          ? ss.badgeErr
          : hov
            ? hoverColor[variant]
            : ss.textSecondary;

  const border = disabled
    ? ss.border
    : isRunning
      ? ss.accentBlueBorder
      : isDone
        ? "rgba(63,185,80,.35)"
        : isError
          ? "rgba(248,81,73,.35)"
          : hov
            ? hoverBorder[variant]
            : ss.border;

  return (
    <button
      disabled={disabled || isRunning}
      onClick={onClick}
      onMouseEnter={() => !disabled && setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: "3px 9px",
        height: 24,
        background: bg,
        border: `1px solid ${border}`,
        borderRadius: 5,
        fontSize: 10,
        cursor: disabled || isRunning ? "not-allowed" : "pointer",
        color,
        transition: "all .12s",
        fontFamily: ss.fontUI,
        flexShrink: 0,
        opacity: disabled ? 0.4 : 1,
      }}
      title={label}
    >
      {isRunning ? (
        <svg
          fill="none"
          height="10"
          stroke={ss.accentBlue}
          strokeWidth="2.5"
          style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="10"
        >
          <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
          <polyline points="21 3 21 9 15 9" />
        </svg>
      ) : isDone ? (
        <svg
          fill="none"
          height="10"
          stroke={ss.badgeOk}
          strokeWidth="2.5"
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="10"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : isError ? (
        <svg
          fill="none"
          height="10"
          stroke={ss.badgeErr}
          strokeWidth="2.5"
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="10"
        >
          <line x1="18" x2="6" y1="6" y2="18" />
          <line x1="6" x2="18" y1="6" y2="18" />
        </svg>
      ) : (
        <span style={{ flexShrink: 0 }}>{icon}</span>
      )}
      {label}
    </button>
  );
}
