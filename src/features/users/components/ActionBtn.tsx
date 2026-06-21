import { useState } from "react";
import { ss } from "@/features/shell/theme";

export type ActionState = "idle" | "running" | "done" | "error";
export type ActionVariant = "default" | "success" | "danger" | "warning";

interface ActionBtnProps {
  disabled?: boolean;
  label: string;
  onClick: () => void;
  status: ActionState;
  variant?: ActionVariant;
}

export function ActionBtn({
  disabled,
  label,
  onClick,
  status,
  variant = "default",
}: ActionBtnProps) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";

  const hoverMap: Record<
    ActionVariant,
    { bg: string; color: string; border: string }
  > = {
    default: { bg: ss.bgActive, color: ss.textPrimary, border: "#444c56" },
    success: {
      bg: ss.badgeOkBg,
      color: ss.badgeOk,
      border: "rgba(63,185,80,.35)",
    },
    danger: {
      bg: ss.badgeErrBg,
      color: ss.badgeErr,
      border: "rgba(248,81,73,.35)",
    },
    warning: {
      bg: ss.badgeWarnBg,
      color: ss.badgeWarn,
      border: "rgba(210,153,34,.35)",
    },
  };
  const hc = hoverMap[variant];

  const btnBg = disabled
    ? "transparent"
    : isRunning
      ? ss.bgActive
      : isDone
        ? ss.badgeOkBg
        : isError
          ? ss.badgeErrBg
          : hov
            ? hc.bg
            : ss.bgRaised;

  const btnBorder = disabled
    ? ss.border
    : isRunning
      ? ss.accentBlueBorder
      : isDone
        ? "rgba(63,185,80,.35)"
        : isError
          ? "rgba(248,81,73,.35)"
          : hov
            ? hc.border
            : ss.border;

  const btnColor = disabled
    ? ss.textMuted
    : isRunning
      ? ss.accentBlue
      : isDone
        ? ss.badgeOk
        : isError
          ? ss.badgeErr
          : hov
            ? hc.color
            : ss.textSecondary;

  return (
    <button
      aria-label={label}
      disabled={disabled || isRunning}
      onClick={onClick}
      onMouseEnter={() => !disabled && setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        padding: "4px 10px",
        height: 26,
        background: btnBg,
        border: `1px solid ${btnBorder}`,
        borderRadius: 5,
        fontSize: 10,
        cursor: disabled || isRunning ? "not-allowed" : "pointer",
        color: btnColor,
        transition: "all .12s",
        fontFamily: ss.fontUI,
        opacity: disabled ? 0.4 : 1,
        flexShrink: 0,
      }}
    >
      {isRunning ? (
        <svg
          aria-hidden="true"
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
      ) : isDone ? (
        <svg
          aria-hidden="true"
          fill="none"
          height="9"
          stroke={ss.badgeOk}
          strokeWidth="2.5"
          viewBox="0 0 24 24"
          width="9"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : isError ? (
        <svg
          aria-hidden="true"
          fill="none"
          height="9"
          stroke={ss.badgeErr}
          strokeWidth="2.5"
          viewBox="0 0 24 24"
          width="9"
        >
          <line x1="18" x2="6" y1="6" y2="18" />
          <line x1="6" x2="18" y1="6" y2="18" />
        </svg>
      ) : null}
      {label}
    </button>
  );
}
