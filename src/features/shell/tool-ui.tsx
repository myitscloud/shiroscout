/**
 * tool-ui.tsx — Shared tool action UI components
 *
 * Provides the standardized "Quick Fixes" pattern for all tool pages:
 * ToolBtn, ToolGroupCard, RiskLegend, PsOutputPanel, useToolRunner
 *
 * Import from here instead of copy-pasting into each feature file.
 */

import { useCallback, useState } from "react";
import { ss } from "@/features/shell/theme";
import { runPs } from "@/lib/tauri-commands";

type LogType = "log-ok" | "log-warn" | "log-err" | "log-info" | "log-ai";

// ─── Core types ───────────────────────────────────────────────
export type BtnVariant = "default" | "success" | "warning" | "danger";
export type RunStatus = "idle" | "running" | "done" | "error";
export type RunMap = Record<string, RunStatus>;

export interface ToolButton {
  /** PS command to execute. If omitted, caller must supply a custom handler via onCustomRun. */
  cmd?: string;
  duration?: string;
  info?: string;
  label: string;
  /** When true, button is rendered but locked (domain/SCCM lock, etc.) */
  locked?: boolean;
  noBatch?: boolean;
  rebootReq?: boolean;
  variant?: BtnVariant;
}

export interface ToolGroup {
  buttons: ToolButton[];
  icon: React.ReactNode;
  lockReason?: "domain" | "sccm";
  title: string;
  titleColor: string;
}

// ─── Risk display maps ────────────────────────────────────────
export const RISK_DOT: Record<BtnVariant, string> = {
  default: "#6e7681",
  success: ss.ledGreen,
  warning: ss.ledYellow,
  danger: ss.ledRed,
};

export const RISK_LABEL: Record<BtnVariant, string> = {
  default: "LOW RISK",
  success: "SAFE",
  warning: "CAUTION",
  danger: "HIGH RISK",
};

// ─── Info tooltip dot ─────────────────────────────────────────
export function InfoDot({ info }: { info: string }) {
  const [show, setShow] = useState(false);
  return (
    <span
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      style={{ position: "relative", flexShrink: 0, marginLeft: 2 }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 13,
          height: 13,
          borderRadius: "50%",
          background: ss.bgActive,
          border: `1px solid ${ss.border}`,
          color: ss.textMuted,
          fontSize: 8,
          fontWeight: 700,
          cursor: "default",
          userSelect: "none",
          fontFamily: ss.fontMono,
        }}
      >
        i
      </span>
      {show && (
        <div
          style={{
            position: "absolute",
            right: 0,
            bottom: "calc(100% + 6px)",
            background: "#1c2128",
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "8px 10px",
            fontSize: 10,
            color: ss.textSecondary,
            lineHeight: 1.6,
            width: 220,
            zIndex: 200,
            boxShadow: "0 4px 16px rgba(0,0,0,.5)",
            pointerEvents: "none",
            whiteSpace: "normal",
          }}
        >
          {info}
        </div>
      )}
    </span>
  );
}

// ─── Group title ──────────────────────────────────────────────
export function GroupTitle({
  title,
  color,
  icon,
}: {
  title: string;
  color: string;
  icon: React.ReactNode;
}) {
  return (
    <div
      style={{
        fontSize: 10,
        fontWeight: 600,
        color,
        textTransform: "uppercase",
        letterSpacing: ".07em",
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontFamily: ss.fontUI,
      }}
    >
      {icon}
      {title}
    </div>
  );
}

// ─── Lock bar ─────────────────────────────────────────────────
export function LockBar({
  reason,
  envType,
  sccm,
}: {
  reason: "domain" | "sccm";
  envType: string;
  sccm: string;
}) {
  let msg: string;
  if (reason === "domain") {
    const envLabel =
      envType === "workgroup" ? "WORKGROUP detected" : "checking…";
    msg = `Domain-joined environment required — ${envLabel}`;
  } else if (sccm === "missing") {
    msg = "SCCM/ConfigMgr client not installed on this machine";
  } else {
    msg = "CcmExec service not running — start it to unlock";
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "5px 9px",
        background: ss.badgeWarnBg,
        border: "1px solid rgba(210,153,34,.2)",
        borderRadius: 4,
        marginBottom: 8,
        fontSize: 10,
        color: ss.badgeWarn,
        fontFamily: ss.fontUI,
      }}
    >
      <svg
        aria-hidden="true"
        fill="none"
        height="11"
        stroke="currentColor"
        strokeWidth="2"
        style={{ flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="11"
      >
        <rect height="11" rx="2" width="18" x="3" y="11" />
        <path d="M7 11V7a5 5 0 0110 0v4" />
      </svg>
      {msg}
    </div>
  );
}

// ─── Risk legend row ──────────────────────────────────────────
export function RiskLegend() {
  return (
    <div style={{ display: "flex", gap: 14, marginBottom: 12, paddingLeft: 2 }}>
      {(["success", "warning", "danger"] as BtnVariant[]).map((v) => (
        <div
          key={v}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            fontSize: 10,
            color: ss.textMuted,
          }}
        >
          <span
            style={{
              width: 3,
              height: 14,
              borderRadius: 2,
              background: RISK_DOT[v],
              flexShrink: 0,
            }}
          />
          <span style={{ color: RISK_DOT[v], fontWeight: 600 }}>
            {RISK_LABEL[v]}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Style helpers (pure, outside component to keep ToolBtn complexity low) ───
const HOVER_COLORS: Record<
  BtnVariant,
  { bg: string; color: string; border: string }
> = {
  default: { bg: ss.bgActive, color: ss.textPrimary, border: "#444c56" },
  success: {
    bg: ss.badgeOkBg,
    color: ss.badgeOk,
    border: "rgba(63,185,80,.35)",
  },
  warning: {
    bg: ss.badgeWarnBg,
    color: ss.badgeWarn,
    border: "rgba(210,153,34,.35)",
  },
  danger: {
    bg: ss.badgeErrBg,
    color: ss.badgeErr,
    border: "rgba(248,81,73,.35)",
  },
};

function deriveBg(
  locked: boolean | undefined,
  isRunning: boolean,
  hovered: boolean,
  hcBg: string
): string {
  if (locked) {
    return "transparent";
  }
  if (isRunning) {
    return ss.bgActive;
  }
  if (hovered) {
    return hcBg;
  }
  return ss.bgRaised;
}

function deriveColor(
  locked: boolean | undefined,
  isRunning: boolean,
  isDone: boolean,
  isError: boolean,
  hovered: boolean,
  hcColor: string
): string {
  if (locked) {
    return ss.textMuted;
  }
  if (isRunning) {
    return ss.accentBlue;
  }
  if (isDone) {
    return ss.ledGreen;
  }
  if (isError) {
    return ss.ledRed;
  }
  if (hovered) {
    return hcColor;
  }
  return ss.textSecondary;
}

// ─── Status icon (extracted to reduce ToolBtn cognitive complexity) ──────────
function StatusIcon({
  isRunning,
  isDone,
  isError,
  locked,
}: {
  isRunning: boolean;
  isDone: boolean;
  isError: boolean;
  locked: boolean | undefined;
}) {
  if (isRunning) {
    return (
      <svg
        aria-hidden="true"
        fill="none"
        height="11"
        stroke={ss.accentBlue}
        strokeWidth="2.5"
        style={{ animation: "ss-spin .8s linear infinite" }}
        viewBox="0 0 24 24"
        width="11"
      >
        <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
        <polyline points="21 3 21 9 15 9" />
      </svg>
    );
  }
  if (isDone) {
    return (
      <svg
        aria-hidden="true"
        fill="none"
        height="11"
        stroke={ss.ledGreen}
        strokeWidth="2.5"
        viewBox="0 0 24 24"
        width="11"
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  if (isError) {
    return (
      <svg
        aria-hidden="true"
        fill="none"
        height="11"
        stroke={ss.ledRed}
        strokeWidth="2.5"
        viewBox="0 0 24 24"
        width="11"
      >
        <line x1="18" x2="6" y1="6" y2="18" />
        <line x1="6" x2="18" y1="6" y2="18" />
      </svg>
    );
  }
  if (locked) {
    return (
      <svg
        aria-hidden="true"
        fill="none"
        height="11"
        stroke={ss.textMuted}
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="11"
      >
        <rect height="11" rx="2" width="18" x="3" y="11" />
        <path d="M7 11V7a5 5 0 0110 0v4" />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="11"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="11"
    >
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}

// ─── Tool button (full Quick Fixes pattern) ───────────────────
export function ToolBtn({
  label,
  cmd,
  variant = "default",
  locked,
  status,
  onRun,
  info,
  duration,
  rebootReq,
}: {
  label: string;
  cmd?: string;
  variant?: BtnVariant;
  locked?: boolean;
  status: RunStatus;
  onRun: (label: string, cmd: string) => void;
  info?: string;
  duration?: string;
  rebootReq?: boolean;
}) {
  const [hovered, setHovered] = useState(false);

  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";
  const hc = HOVER_COLORS[variant];

  const bg = deriveBg(locked, isRunning, hovered, hc.bg);
  const color = deriveColor(
    locked,
    isRunning,
    isDone,
    isError,
    hovered,
    hc.color
  );
  const border = !locked && hovered ? hc.border : ss.border;

  return (
    <button
      disabled={locked || isRunning}
      onClick={() =>
        !(locked || isRunning) && cmd !== undefined && onRun(label, cmd)
      }
      onMouseEnter={() => !locked && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        width: "100%",
        padding: "6px 9px",
        marginBottom: 5,
        background: bg,
        border: `1px solid ${border}`,
        borderLeft: `3px solid ${locked ? ss.border : RISK_DOT[variant]}`,
        borderRadius: 6,
        fontSize: 11,
        cursor: locked ? "not-allowed" : isRunning ? "wait" : "pointer",
        color,
        textAlign: "left",
        transition: "all .12s",
        fontFamily: ss.fontUI,
        opacity: locked ? 0.4 : 1,
      }}
      type="button"
    >
      {/* Status icon */}
      <span
        style={{
          width: 14,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <StatusIcon
          isDone={isDone}
          isError={isError}
          isRunning={isRunning}
          locked={locked}
        />
      </span>

      {/* Label */}
      <span style={{ flex: 1 }}>{label}</span>

      {/* Risk label on hover */}
      {hovered && !isRunning && !isDone && !isError && !locked && (
        <span
          style={{
            fontSize: 8,
            fontFamily: ss.fontMono,
            fontWeight: 700,
            color: RISK_DOT[variant],
            opacity: 0.85,
            whiteSpace: "nowrap",
          }}
        >
          {RISK_LABEL[variant]}
        </span>
      )}

      {/* Running/Done indicator */}
      {isRunning && (
        <span
          style={{ fontSize: 9, color: ss.accentBlue, fontFamily: ss.fontMono }}
        >
          running…
        </span>
      )}
      {isDone && (
        <span
          style={{ fontSize: 9, color: ss.ledGreen, fontFamily: ss.fontMono }}
        >
          done ✓
        </span>
      )}

      {/* Duration chip */}
      {duration && !isRunning && !isDone && !isError && (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 3,
            fontSize: 9,
            fontFamily: ss.fontMono,
            color: ss.textMuted,
            background: ss.bgActive,
            border: `1px solid ${ss.border}`,
            borderRadius: 3,
            padding: "1px 5px",
            flexShrink: 0,
          }}
        >
          <svg
            aria-hidden="true"
            fill="none"
            height="8"
            stroke="currentColor"
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="8"
          >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          {duration}
        </span>
      )}

      {/* Reboot required chip */}
      {rebootReq && !isRunning && !isDone && !isError && (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 3,
            fontSize: 9,
            fontFamily: ss.fontMono,
            color: ss.badgeWarn,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 3,
            padding: "1px 5px",
            flexShrink: 0,
          }}
        >
          <svg
            aria-hidden="true"
            fill="none"
            height="8"
            stroke="currentColor"
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="8"
          >
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
          </svg>
          reboot
        </span>
      )}

      {/* Info tooltip dot */}
      {info && <InfoDot info={info} />}
    </button>
  );
}

// ─── Tool group card ──────────────────────────────────────────
export function ToolGroupCard({
  group,
  runMap,
  onRun,
  onRunBatch,
  envType,
  sccm,
  columns = 1,
}: {
  group: ToolGroup;
  runMap: RunMap;
  onRun: (label: string, cmd: string) => void;
  onRunBatch: (group: ToolGroup) => void;
  envType: string;
  sccm: string;
  columns?: number;
}) {
  const isLocked =
    (group.lockReason === "domain" &&
      (envType === "workgroup" || envType === "checking")) ||
    (group.lockReason === "sccm" && sccm !== "running");

  const isHighRisk = group.titleColor === ss.ledRed;

  const batchable = group.buttons.filter(
    (b) => b.variant !== "danger" && !b.noBatch && b.cmd !== undefined
  );

  const btnList = group.buttons.map((btn) => (
    <ToolBtn
      cmd={btn.cmd}
      duration={btn.duration}
      info={btn.info}
      key={btn.label}
      label={btn.label}
      locked={isLocked || btn.locked}
      onRun={onRun}
      rebootReq={btn.rebootReq}
      status={runMap[btn.label] ?? "idle"}
      variant={btn.variant}
    />
  ));

  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${isHighRisk ? "rgba(248,81,73,.3)" : isLocked ? "rgba(210,153,34,.2)" : ss.border}`,
        borderRadius: 8,
        padding: 12,
        opacity: isLocked ? 0.65 : 1,
      }}
    >
      {/* Card header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 8,
        }}
      >
        <GroupTitle
          color={group.titleColor}
          icon={group.icon}
          title={group.title}
        />
        {!(isLocked || isHighRisk) && batchable.length >= 2 && (
          <button
            onClick={() => onRunBatch(group)}
            style={{
              fontSize: 10,
              padding: "3px 9px",
              borderRadius: 4,
              background: ss.bgActive,
              border: `1px solid ${ss.border}`,
              color: ss.textMuted,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              whiteSpace: "nowrap",
            }}
            title={`Run all ${batchable.length} items as a single script`}
            type="button"
          >
            ▶▶ Run All ({batchable.length})
          </button>
        )}
      </div>

      {isLocked && group.lockReason && (
        <LockBar envType={envType} reason={group.lockReason} sccm={sccm} />
      )}

      {columns > 1 ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${columns}, 1fr)`,
            gap: "0 12px",
          }}
        >
          {btnList}
        </div>
      ) : (
        btnList
      )}
    </div>
  );
}

// ─── PS output panel ──────────────────────────────────────────
export function PsOutputPanel({ lines }: { lines: string[] }) {
  return (
    <div
      style={{
        background: "#090c10",
        border: "1px solid #1f2937",
        borderRadius: 6,
        padding: "10px 12px",
        fontFamily: ss.fontMono,
        fontSize: 10,
        maxHeight: 160,
        overflowY: "auto",
        marginTop: 14,
        minHeight: 38,
      }}
    >
      {lines.length === 0 ? (
        <div style={{ color: "#2d333b", userSelect: "none" }}>
          — output panel — commands will appear here —
        </div>
      ) : (
        lines.map((line, i) => {
          let lineColor = "#6e7681";
          if (line.startsWith("[OK]")) {
            lineColor = ss.ledGreen;
          } else if (line.startsWith("[ERR]")) {
            lineColor = ss.ledRed;
          } else if (line.startsWith("[RUN]")) {
            lineColor = ss.accentBlue;
          } else if (line.startsWith("[WARN]")) {
            lineColor = ss.ledYellow;
          }
          // psLines are prepended (newest-first) so index is stable within a render
          // biome-disable-next-line lint/suspicious/noArrayIndexKey
          return (
            <div
              key={`ps-${lines.length - i}`}
              style={{
                padding: "1px 0",
                lineHeight: 1.6,
                color: lineColor,
              }}
            >
              {line}
            </div>
          );
        })
      )}
    </div>
  );
}

// ─── useToolRunner hook ───────────────────────────────────────
/**
 * Provides runMap, psLines, runTool, runBatch state management
 * with real PS execution and auto-reset timers.
 *
 * @param addLog  - from useEnvironment()
 * @param prefix  - log prefix, e.g. "[DISK]"
 * @param timeoutSecs - PS execution timeout (default 60)
 */
export function useToolRunner(
  addLog: (type: LogType, message: string) => void,
  prefix = "[TOOL]",
  timeoutSecs = 60
) {
  const [runMap, setRunMap] = useState<RunMap>({});
  const [psLines, setPsLines] = useState<string[]>([]);

  const setStatus = useCallback((label: string, status: RunStatus) => {
    setRunMap((prev) => ({ ...prev, [label]: status }));
  }, []);

  const appendPs = useCallback((line: string) => {
    setPsLines((prev) => [line, ...prev].slice(0, 100));
  }, []);

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      setStatus(label, "running");
      addLog("log-info", `${prefix} [RUN] ${label}`);
      appendPs(`[RUN] ${label}`);
      appendPs(`> ${cmd.slice(0, 90)}${cmd.length > 90 ? "…" : ""}`);

      try {
        const result = await runPs(cmd, undefined, timeoutSecs);
        if (result.stdout) {
          const outLines = result.stdout
            .split("\n")
            .filter(Boolean)
            .slice(0, 10);
          for (const l of outLines) {
            appendPs(`[OUT] ${l.trim()}`);
          }
        }
        if (result.stderr) {
          const warn = result.stderr.split("\n")[0].trim();
          if (warn) {
            appendPs(`[WARN] ${warn}`);
            addLog(
              "log-warn",
              `${prefix} [WARN] ${label}: ${warn.slice(0, 80)}`
            );
          }
        }
        if (!result.success) {
          throw new Error(result.stderr?.split("\n")[0] || "Command failed");
        }
        appendPs(`[OK]  ${label} completed (${result.duration_ms}ms)`);
        addLog(
          "log-ok",
          `${prefix} [OK] ${label} completed (${result.duration_ms}ms)`
        );
        setStatus(label, "done");
        setTimeout(() => setStatus(label, "idle"), 4000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendPs(`[ERR] ${label}: ${msg}`);
        addLog("log-err", `${prefix} [ERR] ${label} failed: ${msg}`);
        setStatus(label, "error");
        setTimeout(() => setStatus(label, "idle"), 6000);
      }
    },
    [addLog, appendPs, prefix, setStatus, timeoutSecs]
  );

  const runBatch = useCallback(
    async (group: ToolGroup) => {
      const btns = group.buttons.filter(
        (b) => b.variant !== "danger" && !b.noBatch && b.cmd !== undefined
      );
      if (btns.length === 0) {
        return;
      }
      const batchLabel = `${group.title} — Run All (${btns.length})`;
      const script = [
        `Write-Output "=== ${group.title} Batch Started ==="`,
        ...btns.map(
          (b) =>
            `Write-Output "--- ${b.label} ---"\ntry { ${b.cmd} } catch { Write-Output "FAILED: $_" }`
        ),
        `Write-Output "=== Batch Complete ==="`,
      ].join("\n");

      await runTool(batchLabel, script);
    },
    [runTool]
  );

  const clearOutput = useCallback(() => setPsLines([]), []);

  return { runMap, psLines, runTool, runBatch, clearOutput };
}
