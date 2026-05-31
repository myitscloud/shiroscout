import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { useTerminal } from "@/features/terminal/terminal-context";
import { getDrives, getSmartData, runPs } from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
type ToolStatus = "idle" | "running" | "done" | "error";

interface DriveInfo {
  filesystem: string;
  health: "Healthy" | "Warning" | "Critical";
  label: string;
  letter: string;
  totalGB: number;
  type: "SSD" | "HDD" | "USB" | "Network";
  usedGB: number;
}

interface SmartData {
  powerOnHours: number | null;
  readErrorsTotal: number | null;
  readLatencyMax: number | null;
  startStopCycleCount: number | null;
  temperature: number | null;
  wear: number | null;
  writeErrorsTotal: number | null;
  writeLatencyMax: number | null;
}

// ─── Mock drive data (replaced on mount) ──────────────────────
const DRIVES: DriveInfo[] = [
  {
    letter: "C:",
    label: "Windows",
    type: "SSD",
    totalGB: 500,
    usedGB: 407,
    filesystem: "NTFS",
    health: "Warning",
  },
  {
    letter: "D:",
    label: "Data",
    type: "HDD",
    totalGB: 1000,
    usedGB: 220,
    filesystem: "NTFS",
    health: "Healthy",
  },
];

// ─── Shared components ────────────────────────────────────────
function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 14,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function CardTitle({
  children,
  color,
}: {
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: color ?? ss.textSecondary,
        marginBottom: 10,
        textTransform: "uppercase",
        letterSpacing: ".06em",
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      {children}
    </div>
  );
}

// ─── Info tooltip dot ─────────────────────────────────────────
function InfoDot({ info }: { info: string }) {
  const [show, setShow] = useState(false);
  return (
    <span style={{ position: "relative", flexShrink: 0, marginLeft: 2 }}>
      <button
        aria-label="More info"
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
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
          padding: 0,
        }}
        type="button"
      >
        i
      </button>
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

// ─── Drive usage card ─────────────────────────────────────────
function driveBarColor(pct: number): string {
  if (pct > 90) {
    return ss.ledRed;
  }
  if (pct > 75) {
    return ss.ledYellow;
  }
  return ss.ledGreen;
}

function driveTypeColor(type: DriveInfo["type"]): string {
  if (type === "SSD") {
    return ss.accentBlue;
  }
  if (type === "HDD") {
    return ss.badgePurple;
  }
  return ss.textMuted;
}

function DriveCard({ drive }: { drive: DriveInfo }) {
  const pct = Math.round((drive.usedGB / drive.totalGB) * 100);
  const freeGB = drive.totalGB - drive.usedGB;
  const barColor = driveBarColor(pct);
  const typeColor = driveTypeColor(drive.type);

  const healthBadge = {
    Healthy: { bg: ss.badgeOkBg, color: ss.badgeOk },
    Warning: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    Critical: { bg: ss.badgeErrBg, color: ss.badgeErr },
  }[drive.health];

  return (
    <Card>
      {/* Drive header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg
            fill="none"
            height="20"
            stroke={typeColor}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="20"
          >
            <title>Drive</title>
            <ellipse cx="12" cy="5" rx="9" ry="3" />
            <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
            <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
          </svg>
          <div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: ss.textPrimary,
                fontFamily: ss.fontMono,
              }}
            >
              {drive.letter}
            </div>
            <div style={{ fontSize: 10, color: ss.textMuted }}>
              {drive.label} — {drive.type} — {drive.filesystem}
            </div>
          </div>
        </div>
        <span
          style={{
            fontSize: 10,
            padding: "2px 8px",
            borderRadius: 10,
            fontWeight: 600,
            fontFamily: ss.fontMono,
            background: healthBadge.bg,
            color: healthBadge.color,
          }}
        >
          {drive.health}
        </span>
      </div>

      {/* Usage bar */}
      <div style={{ marginBottom: 8 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: 4,
          }}
        >
          <span style={{ fontSize: 10, color: ss.textMuted }}>
            {drive.usedGB} GB used of {drive.totalGB} GB
          </span>
          <span
            style={{
              fontFamily: ss.fontMono,
              fontSize: 12,
              fontWeight: 600,
              color: barColor,
            }}
          >
            {pct}%
          </span>
        </div>
        <div
          style={{
            height: 8,
            background: ss.bgActive,
            borderRadius: 4,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${pct}%`,
              background: barColor,
              borderRadius: 4,
              transition: "width .3s",
            }}
          />
        </div>
        <div
          style={{ display: "flex", justifyContent: "flex-end", marginTop: 3 }}
        >
          <span style={{ fontSize: 10, color: ss.textMuted }}>
            {freeGB} GB free
          </span>
        </div>
      </div>
    </Card>
  );
}

// ─── Tool button icon ─────────────────────────────────────────
function ToolBtnIcon({ status }: { status: ToolStatus }) {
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

// ─── Tool button styles helper ────────────────────────────────
type HoverVariant = "default" | "success" | "warning" | "danger";

const TOOL_BTN_HOVER: Record<
  HoverVariant,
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

const RISK_DOT: Record<HoverVariant, string> = {
  default: "#6e7681",
  success: ss.ledGreen,
  warning: ss.ledYellow,
  danger: ss.ledRed,
};

const RISK_LABEL: Record<HoverVariant, string> = {
  default: "LOW RISK",
  success: "SAFE",
  warning: "CAUTION",
  danger: "HIGH RISK",
};

// ─── Tool button ──────────────────────────────────────────────
function ToolBtn({
  label,
  cmd = "",
  status,
  onRun,
  variant = "default",
  info,
}: {
  label: string;
  cmd?: string;
  status: ToolStatus;
  onRun: (label: string, cmd: string) => void;
  variant?: HoverVariant;
  info?: string;
}) {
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

// ─── SMART attribute display row ──────────────────────────────
function SmartRow({
  label,
  value,
  status,
}: {
  label: string;
  value: string;
  status: "OK" | "Warning" | "—";
}) {
  return (
    <tr>
      <td
        style={{
          padding: "5px 8px",
          borderBottom: `1px solid ${ss.borderSubtle}`,
          fontSize: 11,
          color: ss.textSecondary,
        }}
      >
        {label}
      </td>
      <td
        style={{
          padding: "5px 8px",
          borderBottom: `1px solid ${ss.borderSubtle}`,
          fontFamily: ss.fontMono,
          fontSize: 11,
          color: ss.textPrimary,
        }}
      >
        {value}
      </td>
      <td
        style={{
          padding: "5px 8px",
          borderBottom: `1px solid ${ss.borderSubtle}`,
        }}
      >
        {status !== "—" && (
          <span
            style={{
              fontSize: 9,
              padding: "2px 6px",
              borderRadius: 10,
              fontWeight: 600,
              fontFamily: ss.fontMono,
              background: status === "OK" ? ss.badgeOkBg : ss.badgeWarnBg,
              color: status === "OK" ? ss.badgeOk : ss.badgeWarn,
            }}
          >
            {status}
          </span>
        )}
      </td>
    </tr>
  );
}

// ─── SMART helpers ────────────────────────────────────────────
function fmt(val: number | null, suffix = ""): string {
  if (val === null) {
    return "—";
  }
  return `${val}${suffix}`;
}

function smartStatus(
  data: SmartData | null,
  key: keyof SmartData,
  warnThreshold?: number
): "OK" | "Warning" | "—" {
  if (data === null) {
    return "—";
  }
  const val = data[key];
  if (val === null) {
    return "OK";
  }
  if (warnThreshold !== undefined && typeof val === "number") {
    return val > warnThreshold ? "Warning" : "OK";
  }
  return "OK";
}

function smartErrStatus(
  data: SmartData | null,
  key: keyof SmartData
): "OK" | "Warning" | "—" {
  if (data === null) {
    return "—";
  }
  const val = data[key];
  if (val === null) {
    return "OK";
  }
  return typeof val === "number" && val > 0 ? "Warning" : "OK";
}

async function loadDrives(
  setDrives: (drives: DriveInfo[]) => void
): Promise<void> {
  try {
    const arr = await getDrives();
    const loaded: DriveInfo[] = arr.map((d) => {
      const totalGB = d.totalGB;
      const usedGB = d.usedGB;
      const pct = totalGB ? Math.round((usedGB / totalGB) * 100) : 0;
      return {
        letter: d.letter,
        label: d.label || d.letter,
        type: (d.type === "HDD" ? "HDD" : "SSD") as DriveInfo["type"],
        totalGB,
        usedGB,
        filesystem: d.filesystem || "NTFS",
        health: pct > 90 ? "Warning" : "Healthy",
      };
    });
    setDrives(loaded);
  } catch {
    /* keep mock */
  }
}

// ─── Tool runner impl (extracted to reduce Disk() complexity) ─
async function execRunTool(
  label: string,
  cmd: string,
  setStatus: (name: string, s: ToolStatus) => void,
  addLog: (
    cls: "log-ok" | "log-warn" | "log-err" | "log-info" | "log-ai",
    msg: string
  ) => void,
  startEntry: (command: string, page: string) => string,
  finishEntry: (id: string, result: Awaited<ReturnType<typeof runPs>>) => void,
  failEntry: (id: string, errMsg: string) => void
): Promise<void> {
  const entryId = startEntry(cmd, "Disk");
  setStatus(label, "running");
  addLog("log-info", `[DISK] ${label}: ${cmd.slice(0, 55)}…`);
  try {
    const result = await runPs(cmd, undefined, 3600);
    finishEntry(entryId, result);
    if (!result.success) {
      const detail =
        result.stderr?.trim() ||
        result.stdout?.trim() ||
        `(no output — exit code ${result.exit_code})`;
      setStatus(label, "error");
      addLog(
        "log-err",
        `[ERR] ${label} failed (exit ${result.exit_code}, ${result.duration_ms}ms): ${detail}`
      );
      setTimeout(() => setStatus(label, "idle"), 6000);
      return;
    }
    setStatus(label, "done");
    addLog("log-ok", `[OK] ${label} completed (${result.duration_ms}ms)`);
    setTimeout(() => setStatus(label, "idle"), 5000);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    failEntry(entryId, errMsg);
    setStatus(label, "error");
    addLog("log-err", `[ERR] ${label}: ${errMsg}`);
    setTimeout(() => setStatus(label, "idle"), 6000);
  }
}

// ─── SMART check impl (extracted to reduce Disk() complexity) ──
async function execSmartCheck(
  setStatus: (name: string, s: ToolStatus) => void,
  setSmartData: (d: SmartData) => void,
  setSmartLoading: (v: boolean) => void,
  setSmartError: (e: string | null) => void,
  addLog: (
    cls: "log-ok" | "log-warn" | "log-err" | "log-info" | "log-ai",
    msg: string
  ) => void
): Promise<void> {
  setSmartLoading(true);
  setSmartError(null);
  setStatus("SMART Status Check", "running");
  addLog("log-info", "[DISK] SMART Status Check running…");
  try {
    const raw = (await getSmartData()) as Record<string, unknown>;
    setSmartData({
      temperature: (raw.Temperature as number) ?? null,
      wear: (raw.Wear as number) ?? null,
      readErrorsTotal: (raw.ReadErrorsTotal as number) ?? null,
      writeErrorsTotal: (raw.WriteErrorsTotal as number) ?? null,
      startStopCycleCount: (raw.StartStopCycleCount as number) ?? null,
      powerOnHours: (raw.PowerOnHours as number) ?? null,
      readLatencyMax: (raw.ReadLatencyMax as number) ?? null,
      writeLatencyMax: (raw.WriteLatencyMax as number) ?? null,
    });
    setStatus("SMART Status Check", "done");
    addLog("log-ok", "[OK] SMART check completed");
    setTimeout(() => setStatus("SMART Status Check", "idle"), 5000);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setSmartError(msg);
    setStatus("SMART Status Check", "error");
    addLog("log-err", `[ERR] SMART check: ${msg}`);
    setTimeout(() => setStatus("SMART Status Check", "idle"), 6000);
  } finally {
    setSmartLoading(false);
  }
}

// ─── SMART panel (extracted to reduce Disk() complexity) ──────
function SmartPanel({
  smartData,
  smartLoading,
  smartError,
}: {
  smartData: SmartData | null;
  smartLoading: boolean;
  smartError: string | null;
}) {
  const isSmartUnsupported =
    smartData !== null &&
    smartData.readErrorsTotal === null &&
    smartData.writeErrorsTotal === null &&
    smartData.temperature === null &&
    smartData.powerOnHours === null;

  const hasPendingSectors =
    smartData !== null &&
    !isSmartUnsupported &&
    ((smartData.readErrorsTotal !== null && smartData.readErrorsTotal > 0) ||
      (smartData.writeErrorsTotal !== null && smartData.writeErrorsTotal > 0));

  return (
    <>
      {smartError && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 10px",
            marginBottom: 10,
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.25)",
            borderRadius: 5,
            fontSize: 11,
            color: ss.badgeErr,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            style={{ flexShrink: 0 }}
            viewBox="0 0 24 24"
            width="12"
          >
            <title>Error</title>
            <line x1="18" x2="6" y1="6" y2="18" />
            <line x1="6" x2="18" y1="6" y2="18" />
          </svg>
          <span>
            SMART check failed: {smartError}. Click "SMART Status Check" to
            retry.
          </span>
        </div>
      )}

      {hasPendingSectors && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "7px 10px",
            marginBottom: 10,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 5,
            fontSize: 11,
            color: ss.badgeWarn,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="12"
          >
            <title>Warning</title>
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" x2="12" y1="9" y2="13" />
            <line x1="12" x2="12.01" y1="17" y2="17" />
          </svg>
          Read/write errors detected — consider backup and replacement
        </div>
      )}

      {!smartLoading && smartData === null && (
        <div
          style={{
            padding: "8px 10px",
            marginBottom: 10,
            background: ss.bgRaised,
            border: `1px solid ${ss.borderSubtle}`,
            borderRadius: 5,
            fontSize: 11,
            color: ss.textMuted,
          }}
        >
          Click "SMART Status Check" to load live disk health data
        </div>
      )}

      {isSmartUnsupported && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 12px",
            marginBottom: 10,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 5,
            fontSize: 11,
            color: ss.badgeWarn,
          }}
        >
          <svg
            fill="none"
            height="13"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="13"
          >
            <title>Warning</title>
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" x2="12" y1="9" y2="13" />
            <line x1="12" x2="12.01" y1="17" y2="17" />
          </svg>
          SMART counters are not supported on this storage controller
        </div>
      )}

      {!isSmartUnsupported && smartData !== null && (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {["Attribute", "Value", "Status"].map((h) => (
                <th
                  key={h}
                  style={{
                    padding: "5px 8px",
                    textAlign: "left",
                    fontSize: 9,
                    fontWeight: 600,
                    color: ss.textMuted,
                    textTransform: "uppercase",
                    letterSpacing: ".06em",
                    borderBottom: `1px solid ${ss.border}`,
                    background: ss.bgRaised,
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <SmartRow
              label="Temperature (°C)"
              status={smartStatus(smartData, "temperature", 55)}
              value={fmt(smartData?.temperature ?? null)}
            />
            <SmartRow
              label="Wear Level (%)"
              status={smartStatus(smartData, "wear", 80)}
              value={fmt(smartData?.wear ?? null)}
            />
            <SmartRow
              label="Read Errors Total"
              status={smartErrStatus(smartData, "readErrorsTotal")}
              value={fmt(smartData?.readErrorsTotal ?? null)}
            />
            <SmartRow
              label="Write Errors Total"
              status={smartErrStatus(smartData, "writeErrorsTotal")}
              value={fmt(smartData?.writeErrorsTotal ?? null)}
            />
            <SmartRow
              label="Power On Hours"
              status={smartStatus(smartData, "powerOnHours")}
              value={fmt(smartData?.powerOnHours ?? null, " h")}
            />
            <SmartRow
              label="Start/Stop Cycles"
              status={smartStatus(smartData, "startStopCycleCount")}
              value={fmt(smartData?.startStopCycleCount ?? null)}
            />
            <SmartRow
              label="Read Latency Max (ms)"
              status={smartStatus(smartData, "readLatencyMax")}
              value={fmt(smartData?.readLatencyMax ?? null)}
            />
            <SmartRow
              label="Write Latency Max (ms)"
              status={smartStatus(smartData, "writeLatencyMax")}
              value={fmt(smartData?.writeLatencyMax ?? null)}
            />
          </tbody>
        </table>
      )}
    </>
  );
}

// ─── Main Disk page ───────────────────────────────────────────
export default function Disk() {
  const { addLog } = useEnvironment();
  const { startEntry, finishEntry, failEntry } = useTerminal();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const [drives, setDrives] = useState<DriveInfo[]>(DRIVES);
  const [smartData, setSmartData] = useState<SmartData | null>(null);
  const [smartLoading, setSmartLoading] = useState(false);
  const [smartError, setSmartError] = useState<string | null>(null);

  useEffect(() => {
    loadDrives(setDrives);
    execSmartCheck(
      setStatus,
      setSmartData,
      setSmartLoading,
      setSmartError,
      addLog
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setStatus = useCallback((name: string, status: ToolStatus) => {
    setTools((prev) => ({ ...prev, [name]: status }));
  }, []);

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      await execRunTool(
        label,
        cmd,
        setStatus,
        addLog,
        startEntry,
        finishEntry,
        failEntry
      );
    },
    [addLog, setStatus, startEntry, finishEntry, failEntry]
  );

  const handleResetTools = useCallback(() => {
    setTools({});
  }, []);

  const handleSmartClick = useCallback(() => {
    execSmartCheck(
      setStatus,
      setSmartData,
      setSmartLoading,
      setSmartError,
      addLog
    ).catch(() => {});
  }, [addLog, setStatus]);

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Header */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          <svg
            fill="none"
            height="18"
            stroke={ss.accentBlue}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="18"
          >
            <title>Disk</title>
            <ellipse cx="12" cy="5" rx="9" ry="3" />
            <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
            <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
          </svg>
          Disk Management
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Drive health, usage, SMART status, and disk repair tools
        </div>
      </div>

      {/* Risk legend + reset */}
      <div
        style={{
          display: "flex",
          gap: 14,
          marginBottom: 12,
          paddingLeft: 2,
          alignItems: "center",
        }}
      >
        {(["success", "warning", "danger"] as HoverVariant[]).map((v) => (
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
        <div style={{ flex: 1 }} />
        <button
          onClick={handleResetTools}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            background: ss.bgRaised,
            border: `1px solid ${
              Object.values(tools).some((s) => s === "done" || s === "error")
                ? ss.accentBlueBorder
                : ss.border
            }`,
            borderRadius: 5,
            padding: "4px 10px",
            fontSize: 10,
            color: Object.values(tools).some(
              (s) => s === "done" || s === "error"
            )
              ? ss.accentBlue
              : ss.textMuted,
            cursor: Object.values(tools).some(
              (s) => s === "done" || s === "error"
            )
              ? "pointer"
              : "default",
            fontFamily: ss.fontUI,
            whiteSpace: "nowrap",
            opacity: Object.values(tools).some(
              (s) => s === "done" || s === "error"
            )
              ? 1
              : 0.5,
          }}
          type="button"
        >
          <svg
            fill="none"
            height="10"
            stroke="currentColor"
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="10"
          >
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
          </svg>
          Reset Session
        </button>
        <InfoDot info="Green ✓ checkmarks show which tools you have already run this session. They reset automatically when you switch target PCs. Click Reset Session to manually clear all markers." />
      </div>

      {/* Drive cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          marginBottom: 14,
        }}
      >
        {drives.map((d) => (
          <DriveCard drive={d} key={d.letter} />
        ))}
      </div>

      {/* Tools + SMART */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {/* Disk tools */}
        <Card>
          <CardTitle color={ss.ledYellow}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <title>Tools</title>
              <path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />
            </svg>
            Disk Tools
          </CardTitle>
          <ToolBtn
            cmd="cleanmgr /d C: /sageset:65535; cleanmgr /d C: /sagerun:65535"
            info="Runs Disk Cleanup to remove temporary files, Windows Update cache, Recycle Bin, and other system junk. Safe to run at any time."
            label="Disk Cleanup (C:)"
            onRun={runTool}
            status={tools["Disk Cleanup (C:)"] ?? "idle"}
            variant="success"
          />
          <ToolBtn
            cmd="chkdsk c: /scan"
            info="Performs a read-only scan of the NTFS volume on C:. Detects filesystem errors without making any repairs. Optimized for SSDs and NVMe drives (no surface scan). Runs in seconds to minutes."
            label="CHKDSK /Scan (Step 1)"
            onRun={runTool}
            status={tools["CHKDSK /Scan (Step 1)"] ?? "idle"}
            variant="success"
          />
          <ToolBtn
            cmd="echo Y | chkdsk c: /spotfix"
            info="Targeted repair of specific NTFS errors previously logged by /Scan. Fixes only known defects instead of scanning the entire volume. Fast on SSDs/NVMe. Run after Step 1 if errors were found."
            label="CHKDSK /Spotfix (Step 2)"
            onRun={runTool}
            status={tools["CHKDSK /Spotfix (Step 2)"] ?? "idle"}
            variant="warning"
          />
          <ToolBtn
            cmd="DISM /Online /Cleanup-Image /RestoreHealth"
            info="Downloads and restores clean Windows component store files from Microsoft Update servers. Fixes system image corruption. Requires internet. Takes 10-30 minutes. Run after CHKDSK steps resolve disk-level issues."
            label="DISM Restore (Step 3)"
            onRun={runTool}
            status={tools["DISM Restore (Step 3)"] ?? "idle"}
            variant="warning"
          />
          <ToolBtn
            cmd="sfc /scannow"
            info="Scans all protected Windows system files and replaces corrupted or missing versions from the local component store cache. Takes 10-20 minutes. Run as the final step after DISM repairs the component store."
            label="SFC /Scannow (Step 4)"
            onRun={runTool}
            status={tools["SFC /Scannow (Step 4)"] ?? "idle"}
            variant="warning"
          />
          <ToolBtn
            cmd="echo Y | chkdsk C: /f"
            info="Checks the disk for filesystem errors and attempts auto-repair. Schedules a scan on next reboot for system drives. Results appear in Event Log."
            label="CHKDSK C: /f"
            onRun={runTool}
            status={tools["CHKDSK C: /f"] ?? "idle"}
            variant="warning"
          />
          <ToolBtn
            cmd="echo Y | chkdsk C: /f /r /x"
            info="Full CHKDSK scan including bad sector recovery (/r) and forced dismount (/x). More thorough than /f alone. Takes 30-120 minutes on large drives."
            label="CHKDSK C: /f /r"
            onRun={runTool}
            status={tools["CHKDSK C: /f /r"] ?? "idle"}
            variant="warning"
          />
          <ToolBtn
            cmd="Optimize-Volume -DriveLetter C -Verbose"
            info="Optimizes and defragments the C: drive. On SSDs, this runs TRIM instead of defrag. May take 5-30 minutes depending on fragmentation level."
            label="Optimize / Defrag C:"
            onRun={runTool}
            status={tools["Optimize / Defrag C:"] ?? "idle"}
            variant="success"
          />
          <ToolBtn
            cmd=""
            info="Queries the Windows Storage Reliability Counter for SMART health data: temperature, wear level, error counts, and latency. Read-only, instant."
            label="SMART Status Check"
            onRun={() => handleSmartClick()}
            status={tools["SMART Status Check"] ?? "idle"}
            variant="success"
          />
          <ToolBtn
            cmd="Get-PhysicalDisk | Select FriendlyName,MediaType,Size,HealthStatus"
            info="Lists all physical disks with their model name, media type (SSD/HDD), total size, and reported health status from the storage driver."
            label="Physical Disk Info"
            onRun={runTool}
            status={tools["Physical Disk Info"] ?? "idle"}
            variant="success"
          />
          <ToolBtn
            cmd="vssadmin list shadows"
            info="Lists all Volume Shadow Copy (VSS) snapshots on the system. Use to verify backup shadow copies exist before running disk operations."
            label="Shadow Copy (VSS) List"
            onRun={runTool}
            status={tools["Shadow Copy (VSS) List"] ?? "idle"}
            variant="success"
          />
          <ToolBtn
            cmd="Dism.exe /online /Cleanup-Image /StartComponentCleanup /ResetBase"
            info="Removes superseded Windows component store entries and resets the base, permanently freeing WinSxS disk space. Takes 5-20 minutes. Irreversible — old Windows versions cannot be uninstalled after."
            label="Clear WinSxS Cache"
            onRun={runTool}
            status={tools["Clear WinSxS Cache"] ?? "idle"}
            variant="warning"
          />
        </Card>

        {/* SMART data */}
        <Card>
          <CardTitle color={ss.badgePurple}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <title>SMART</title>
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
            SMART Attributes — C: (Harddisk0)
          </CardTitle>
          <SmartPanel
            smartData={smartData}
            smartError={smartError}
            smartLoading={smartLoading}
          />
        </Card>
      </div>
    </div>
  );
}
