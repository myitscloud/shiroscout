import { useState } from "react";
import { ss } from "@/features/shell/theme";
import { RISK_DOT, TOOL_BTN_HOVER } from "../disk-utils";
import type { HoverVariant, ToolStatus } from "../types";
import { InfoDot } from "./InfoDot";
import { ToolBtnIcon } from "./ToolBtnIcon";

// ─── ToolBtn Component ────────────────────────────────────────
interface ToolBtnProps {
  cmd?: string;
  info?: string;
  label: string;
  onRun: (label: string, cmd: string) => void;
  status: ToolStatus;
  variant?: HoverVariant;
}

export function ToolBtn({
  label,
  cmd = "",
  status,
  onRun,
  variant = "default",
  info,
}: ToolBtnProps) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";
  const hc = TOOL_BTN_HOVER[variant];

  let btnBg: string = ss.bgRaised;
  let btnBorder: string = ss.border;
  let btnColor: string = ss.textSecondary;
  if (isRunning) {
    btnBg = ss.bgActive;
    btnBorder = ss.accentBlueBorder;
    btnColor = ss.accentBlue;
  } else if (isDone) {
    btnBg = ss.badgeOkBg;
    btnBorder = "rgba(63,185,80,.35)";
    btnColor = ss.badgeOk;
  } else if (isError) {
    btnBg = ss.badgeErrBg;
    btnBorder = "rgba(248,81,73,.35)";
    btnColor = ss.badgeErr;
  } else if (hov) {
    btnBg = hc.bg;
    btnBorder = hc.border;
    btnColor = hc.color;
  }

  return (
    <button
      disabled={isRunning}
      onClick={() => !isRunning && onRun(label, cmd)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        width: "100%",
        padding: "7px 9px",
        marginBottom: 5,
        background: btnBg,
        borderTop: `1px solid ${btnBorder}`,
        borderRight: `1px solid ${btnBorder}`,
        borderBottom: `1px solid ${btnBorder}`,
        borderLeft: `3px solid ${RISK_DOT[variant]}`,
        borderRadius: 6,
        fontSize: 11,
        cursor: isRunning ? "wait" : "pointer",
        color: btnColor,
        transition: "all .12s",
        textAlign: "left",
        fontFamily: ss.fontUI,
      }}
      type="button"
    >
      <ToolBtnIcon status={status} />
      <span style={{ flex: 1 }}>{label}</span>
      {info && <InfoDot info={info} />}
    </button>
  );
}
