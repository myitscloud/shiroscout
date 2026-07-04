import { useCallback, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { Card } from "./components/Card";
import { CardTitle } from "./components/CardTitle";
import { DriveCard } from "./components/DriveCard";
import { InfoDot } from "./components/InfoDot";
import { SmartPanel } from "./components/SmartPanel";
import { ToolBtn } from "./components/ToolBtn";
import {
  execRunTool,
  execSmartCheck,
  loadDrives,
  RISK_DOT,
  RISK_LABEL,
} from "./disk-utils";
import type { DriveInfo, HoverVariant, SmartData, ToolStatus } from "./types";
import { NO_DRIVES } from "./types";

// ─── Main Disk page ───────────────────────────────────────────
export default function Disk() {
  const { addLog, pcName } = useEnvironment();
  const [error, setError] = useState<string | null>(null);
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const [drives, setDrives] = useState<DriveInfo[]>(NO_DRIVES);
  const [smartData, setSmartData] = useState<SmartData | null>(null);
  const [smartLoading, setSmartLoading] = useState(false);
  const [drivesLoading, setDrivesLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    loadDrives(pcName, setDrives, setDrivesLoading, setError, addLog);
    execSmartCheck(setStatus, setSmartData, setSmartLoading, addLog);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcName]);

  const setStatus = useCallback((name: string, status: ToolStatus) => {
    setTools((prev) => ({ ...prev, [name]: status }));
  }, []);

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      await execRunTool(label, cmd, setStatus, addLog);
    },
    [addLog, setStatus]
  );

  const handleResetTools = useCallback(() => {
    setTools({});
  }, []);

  const handleSmartClick = useCallback(() => {
    execSmartCheck(setStatus, setSmartData, setSmartLoading, addLog).catch(
      () => {}
    );
  }, [addLog, setStatus]);

  // ── Search filtering ──────────────────────────────────────

  const filteredDrives = useMemo(() => {
    const q = search.toLowerCase();
    return q
      ? drives.filter(
          (d) =>
            d.letter.toLowerCase().includes(q) ||
            d.label.toLowerCase().includes(q) ||
            d.type.toLowerCase().includes(q) ||
            d.filesystem.toLowerCase().includes(q) ||
            d.health.toLowerCase().includes(q)
        )
      : drives;
  }, [drives, search]);

  const hasDoneOrError = Object.values(tools).some(
    (s) => s === "done" || s === "error"
  );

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
          {pcName ? ` — ${pcName}` : ""}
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
            border: `1px solid ${hasDoneOrError ? ss.accentBlueBorder : ss.border}`,
            borderRadius: 5,
            padding: "4px 10px",
            fontSize: 10,
            color: hasDoneOrError ? ss.accentBlue : ss.textMuted,
            cursor: hasDoneOrError ? "pointer" : "default",
            fontFamily: ss.fontUI,
            whiteSpace: "nowrap",
            opacity: hasDoneOrError ? 1 : 0.5,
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

      {error && (
        <div
          style={{
            padding: "10px 14px",
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.3)",
            borderRadius: 6,
            fontSize: 11,
            color: ss.badgeErr,
            fontFamily: ss.fontMono,
            marginBottom: 12,
          }}
        >
          <strong>Error:</strong> {error}
          <button
            onClick={() =>
              loadDrives(pcName, setDrives, setDrivesLoading, setError, addLog)
            }
            style={{
              marginLeft: 12,
              padding: "2px 8px",
              borderRadius: 4,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
              cursor: "pointer",
              fontSize: 10,
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Search */}
      <div style={{ position: "relative", marginBottom: 12, maxWidth: 320 }}>
        <svg
          fill="none"
          height="12"
          stroke={ss.textMuted}
          strokeWidth="2"
          style={{
            position: "absolute",
            left: 8,
            top: "50%",
            transform: "translateY(-50%)",
            pointerEvents: "none",
          }}
          viewBox="0 0 24 24"
          width="12"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" x2="16.65" y1="21" y2="16.65" />
        </svg>
        <input
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search drives…"
          style={{
            width: "100%",
            padding: "6px 10px 6px 26px",
            fontSize: 11,
            fontFamily: ss.fontUI,
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textPrimary,
            outline: "none",
            boxSizing: "border-box",
          }}
          value={search}
        />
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
        {filteredDrives.length === 0 ? (
          <div style={{ gridColumn: "1 / -1" }}>
            <Card>
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  textAlign: "center",
                  padding: "20px 0",
                }}
              >
                {search
                  ? "No drives match your search."
                  : drivesLoading
                    ? "Scanning for drives…"
                    : "No drives found."}
              </div>
            </Card>
          </div>
        ) : (
          filteredDrives.map((d) => <DriveCard drive={d} key={d.letter} />)
        )}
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
          <SmartPanel smartData={smartData} smartLoading={smartLoading} />
        </Card>
      </div>
    </div>
  );
}