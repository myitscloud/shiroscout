import { ss } from "@/features/shell/theme";
import { getDrives, getSmartData, runPs } from "@/lib/tauri-commands";
import type { DriveInfo, HoverVariant, SmartData, ToolStatus } from "./types";

// ─── Color helpers ─────────────────────────────────────────────

export function driveBarColor(pct: number): string {
  if (pct > 90) {
    return ss.ledRed;
  }
  if (pct > 75) {
    return ss.ledYellow;
  }
  return ss.ledGreen;
}

export function driveTypeColor(type: DriveInfo["type"]): string {
  if (type === "SSD") {
    return ss.accentBlue;
  }
  if (type === "HDD") {
    return ss.badgePurple;
  }
  return ss.textMuted;
}

// ─── Tool button constants ─────────────────────────────────────

export const TOOL_BTN_HOVER: Record<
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

export const RISK_DOT: Record<HoverVariant, string> = {
  default: "#6e7681",
  success: ss.ledGreen,
  warning: ss.ledYellow,
  danger: ss.ledRed,
};

export const RISK_LABEL: Record<HoverVariant, string> = {
  default: "LOW RISK",
  success: "SAFE",
  warning: "CAUTION",
  danger: "HIGH RISK",
};

// ─── SMART helpers ─────────────────────────────────────────────

export function fmt(val: number | null, suffix = ""): string {
  if (val === null) {
    return "—";
  }
  return `${val}${suffix}`;
}

export function smartStatus(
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

export function smartErrStatus(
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

// ─── Load drives from backend ──────────────────────────────────

export async function loadDrives(
  target: string,
  setDrives: (drives: DriveInfo[]) => void,
  setLoading: (v: boolean) => void,
  setError: (msg: string) => void,
  addLog: (
    cls: "log-ok" | "log-warn" | "log-err" | "log-info" | "log-ai",
    msg: string
  ) => void
): Promise<void> {
  try {
    const arr = await getDrives(target || undefined);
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
      } as DriveInfo;
    });
    setDrives(loaded);
  } catch (err) {
    setError(err instanceof Error ? err.message : String(err));
    addLog("log-err", `[DISK] Failed to load drives: ${err}`);
  } finally {
    setLoading(false);
  }
}

// ─── Tool runner ───────────────────────────────────────────────

export async function execRunTool(
  label: string,
  cmd: string,
  setStatus: (name: string, s: ToolStatus) => void,
  addLog: (
    cls: "log-ok" | "log-warn" | "log-err" | "log-info" | "log-ai",
    msg: string
  ) => void
): Promise<void> {
  setStatus(label, "running");
  addLog("log-info", `[DISK] ${label}: ${cmd.slice(0, 55)}…`);
  try {
    const result = await runPs(cmd, undefined, 120);
    if (!result.success) {
      throw new Error(result.stderr?.split("\n")[0] || "Command failed");
    }
    setStatus(label, "done");
    addLog("log-ok", `[OK] ${label} completed (${result.duration_ms}ms)`);
    setTimeout(() => setStatus(label, "idle"), 5000);
  } catch (err) {
    setStatus(label, "error");
    addLog(
      "log-err",
      `[ERR] ${label}: ${err instanceof Error ? err.message : String(err)}`
    );
    setTimeout(() => setStatus(label, "idle"), 6000);
  }
}

// ─── SMART check runner ────────────────────────────────────────

export async function execSmartCheck(
  setStatus: (name: string, s: ToolStatus) => void,
  setSmartData: (d: SmartData) => void,
  setSmartLoading: (v: boolean) => void,
  addLog: (
    cls: "log-ok" | "log-warn" | "log-err" | "log-info" | "log-ai",
    msg: string
  ) => void
): Promise<void> {
  setSmartLoading(true);
  setStatus("SMART Status Check", "running");
  addLog("log-info", "[DISK] SMART Status Check running…");
  try {
    const raw = await getSmartData();
    const mapped: SmartData = {
      temperature: (raw.Temperature as number) ?? null,
      wear: (raw.Wear as number) ?? null,
      readErrorsTotal: (raw.ReadErrorsTotal as number) ?? null,
      writeErrorsTotal: (raw.WriteErrorsTotal as number) ?? null,
      startStopCycleCount: (raw.StartStopCycleCount as number) ?? null,
      powerOnHours: (raw.PowerOnHours as number) ?? null,
      readLatencyMax: (raw.ReadLatencyMax as number) ?? null,
      writeLatencyMax: (raw.WriteLatencyMax as number) ?? null,
    };
    setSmartData(mapped);
    setStatus("SMART Status Check", "done");
    addLog("log-ok", "[OK] SMART check completed");
    setTimeout(() => setStatus("SMART Status Check", "idle"), 5000);
  } catch (err) {
    setStatus("SMART Status Check", "error");
    addLog(
      "log-err",
      `[ERR] SMART check: ${err instanceof Error ? err.message : String(err)}`
    );
    setTimeout(() => setStatus("SMART Status Check", "idle"), 6000);
  } finally {
    setSmartLoading(false);
  }
}
