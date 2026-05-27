import { useState, useCallback } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

// ─── Types ────────────────────────────────────────────────────
type BtnVariant = "default" | "success" | "warning" | "danger";
type RunStatus  = "idle" | "running" | "done" | "error";

interface FixButton {
  label:    string;
  cmd:      string;
  variant?: BtnVariant;
  locked?:  boolean;  // overridden by group lock
}

interface FixGroup {
  title:       string;
  titleColor:  string;
  icon:        React.ReactNode;
  lockReason?: "domain" | "sccm";
  buttons:     FixButton[];
}

// ─── PowerShell command map ───────────────────────────────────
// When Tauri is wired up replace runPs() body with:
//   await invoke("run_ps", { cmd })
// Each button's cmd is the exact PowerShell to run.

// ─── Fix groups config ────────────────────────────────────────
const FIX_GROUPS: FixGroup[] = [
  {
    title: "Cleanup",
    titleColor: ss.ledGreen,
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="3 6 5 6 21 6"/>
        <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
        <path d="M10 11v6M14 11v6"/>
      </svg>
    ),
    buttons: [
      { label: "Clear Temp Files",     cmd: "Remove-Item $env:TEMP\\* -Recurse -Force -ErrorAction SilentlyContinue; Remove-Item $env:WINDIR\\Temp\\* -Recurse -Force -ErrorAction SilentlyContinue", variant: "success" },
      { label: "Flush DNS Cache",      cmd: "Clear-DnsClientCache; ipconfig /flushdns",                                                                                                                variant: "success" },
      { label: "Empty Recycle Bin",    cmd: "Clear-RecycleBin -Force -ErrorAction SilentlyContinue",                                                                                                   variant: "success" },
      { label: "Clear Prefetch",       cmd: "Remove-Item $env:WINDIR\\Prefetch\\* -Force -ErrorAction SilentlyContinue",                                                                               variant: "success" },
      { label: "Disk Cleanup (C:)",    cmd: "cleanmgr /d C: /sageset:65535 | Out-Null; cleanmgr /d C: /sagerun:65535",                                                                                variant: "success" },
      { label: "Clear Event Logs",     cmd: "wevtutil cl System; wevtutil cl Application; wevtutil cl Security",                                                                                       variant: "warning" },
    ],
  },
  {
    title: "Network",
    titleColor: ss.accentBlue,
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="5" r="3"/>
        <circle cx="5" cy="19" r="3"/>
        <circle cx="19" cy="19" r="3"/>
        <line x1="12" y1="8" x2="12" y2="14"/>
        <line x1="12" y1="14" x2="5" y2="16"/>
        <line x1="12" y1="14" x2="19" y2="16"/>
      </svg>
    ),
    buttons: [
      { label: "Reset TCP/IP Stack",  cmd: "netsh int ip reset C:\\TCPReset.log" },
      { label: "Reset Winsock",       cmd: "netsh winsock reset catalog" },
      { label: "Release & Renew IP",  cmd: "ipconfig /release; Start-Sleep -Seconds 2; ipconfig /renew" },
      { label: "Restart NIC",         cmd: "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | Restart-NetAdapter -Confirm:$false" },
      { label: "Flush ARP Cache",     cmd: "arp -d *" },
      { label: "Reset Firewall",      cmd: "netsh advfirewall reset", variant: "warning" },
    ],
  },
  {
    title: "System Repair",
    titleColor: ss.ledYellow,
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
      </svg>
    ),
    buttons: [
      { label: "SFC /scannow",           cmd: "sfc /scannow",                                                            variant: "warning" },
      { label: "DISM RestoreHealth",     cmd: "DISM /Online /Cleanup-Image /RestoreHealth",                              variant: "warning" },
      { label: "DISM CheckHealth",       cmd: "DISM /Online /Cleanup-Image /CheckHealth" },
      { label: "CHKDSK C: (schedule)",   cmd: "echo Y | chkdsk C: /f /r /x",                                            variant: "warning" },
      { label: "Rebuild BCD",            cmd: "bootrec /rebuildbcd",                                                     variant: "danger"  },
      { label: "Reset Windows Update",   cmd: "Stop-Service wuauserv,bits,cryptsvc -Force; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -EA 0; Start-Service wuauserv,bits,cryptsvc" },
    ],
  },
  {
    title: "Services",
    titleColor: ss.ledYellow,
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="2" width="20" height="8" rx="2"/>
        <rect x="2" y="14" width="20" height="8" rx="2"/>
        <line x1="6" y1="6" x2="6.01" y2="6"/>
        <line x1="6" y1="18" x2="6.01" y2="18"/>
      </svg>
    ),
    buttons: [
      { label: "Restart Print Spooler", cmd: "Stop-Service Spooler -Force; Start-Service Spooler",           variant: "success" },
      { label: "Restart Windows Update",cmd: "Restart-Service wuauserv -Force",                              variant: "success" },
      { label: "Restart BITS",          cmd: "Restart-Service BITS -Force",                                  variant: "success" },
      { label: "Restart RPC",           cmd: "Restart-Service RpcSs -Force" },
      { label: "Restart WMI",           cmd: "Restart-Service winmgmt -Force" },
      { label: "Restart DNS Client",    cmd: "Restart-Service Dnscache -Force",                              variant: "success" },
    ],
  },
  {
    title: "Power / Performance",
    titleColor: ss.badgePurple,
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
      </svg>
    ),
    buttons: [
      { label: "Set High Performance",  cmd: "powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c" },
      { label: "Power Diagnostics",     cmd: "powercfg /energy /output C:\\PowerReport.html; Start-Process C:\\PowerReport.html" },
      { label: "Check Activation",      cmd: "slmgr /xpr" },
      { label: "Trigger Activation",    cmd: "slmgr /ato" },
      { label: "Schedule Restart (5m)", cmd: "shutdown /r /t 300 /c 'ShiroScout scheduled restart'",        variant: "danger"  },
      { label: "Force Logoff",          cmd: "logoff",                                                       variant: "danger"  },
    ],
  },
  {
    title: "Group Policy (AD)",
    titleColor: "#a371f7",
    lockReason: "domain",
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10"/>
        <line x1="2" y1="12" x2="22" y2="12"/>
        <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/>
      </svg>
    ),
    buttons: [
      { label: "Force GPUpdate",         cmd: "gpupdate /force" },
      { label: "GPResult Report",        cmd: "gpresult /h C:\\GPReport.html /f; Start-Process C:\\GPReport.html" },
      { label: "Repair Domain Trust",    cmd: "Test-ComputerSecureChannel -Repair -Credential (Get-Credential)" },
      { label: "Sync DC Time",           cmd: "w32tm /resync /force" },
      { label: "List Applied GPOs",      cmd: "gpresult /r" },
      { label: "Rejoin Domain Check",    cmd: "Test-ComputerSecureChannel -Verbose" },
    ],
  },
  {
    title: "SCCM Actions",
    titleColor: ss.badgeWarn,
    lockReason: "sccm",
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
      </svg>
    ),
    buttons: [
      { label: "Machine Policy Retrieval",   cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000021}'" },
      { label: "Software Update Scan",       cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000113}'" },
      { label: "HW Inventory Cycle",         cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000001}'" },
      { label: "SW Inventory Cycle",         cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000002}'" },
      { label: "Start CcmExec",              cmd: "Start-Service CcmExec -Verbose",                                                                                         variant: "success" },
      { label: "Restart CcmExec",            cmd: "Restart-Service CcmExec -Force",                                                                                         variant: "warning" },
    ],
  },
  {
    title: "Security & Defender",
    titleColor: ss.ledRed,
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
        <polyline points="9 12 11 14 15 10"/>
      </svg>
    ),
    buttons: [
      { label: "Defender Quick Scan",      cmd: "Start-MpScan -ScanType QuickScan",                                  variant: "warning" },
      { label: "Defender Full Scan",       cmd: "Start-MpScan -ScanType FullScan",                                   variant: "warning" },
      { label: "Update Definitions",       cmd: "Update-MpSignature" },
      { label: "Check Defender Status",    cmd: "Get-MpComputerStatus | Select AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureLastUpdated | Format-List" },
      { label: "Enable Real-Time Prot.",   cmd: "Set-MpPreference -DisableRealtimeMonitoring $false",                variant: "success" },
      { label: "List Quarantined Items",   cmd: "Get-MpThreat | Select ThreatName,SeverityID,Status | Format-Table" },
    ],
  },
];

// ─── Run state tracker ────────────────────────────────────────
type RunMap = Record<string, RunStatus>;

// ─── Shared sub-components ────────────────────────────────────
function GroupTitle({ title, color, icon }: { title: string; color: string; icon: React.ReactNode }) {
  return (
    <div style={{
      fontSize: 10, fontWeight: 600,
      color, textTransform: "uppercase",
      letterSpacing: ".07em",
      marginBottom: 8,
      display: "flex", alignItems: "center", gap: 6,
      fontFamily: ss.fontUI,
    }}>
      {icon}
      {title}
    </div>
  );
}

function LockBar({ reason, envType, sccm }: {
  reason: "domain" | "sccm";
  envType: string;
  sccm:    string;
}) {
  const msg = reason === "domain"
    ? `Domain-joined environment required — ${envType === "workgroup" ? "WORKGROUP detected" : "checking…"}`
    : sccm === "missing"
    ? "SCCM/ConfigMgr client not installed on this machine"
    : "CcmExec service not running — start it to unlock";

  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 6,
      padding: "5px 9px",
      background: ss.badgeErrBg,
      border: `1px solid rgba(248,81,73,.2)`,
      borderRadius: 4, marginBottom: 8,
      fontSize: 10, color: ss.badgeErr,
      fontFamily: ss.fontUI,
    }}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
        <rect x="3" y="11" width="18" height="11" rx="2"/>
        <path d="M7 11V7a5 5 0 0110 0v4"/>
      </svg>
      {msg}
    </div>
  );
}

// ─── Individual fix button ────────────────────────────────────
function FixBtn({
  label, cmd, variant = "default", locked, status, onRun,
}: {
  label:   string;
  cmd:     string;
  variant?: BtnVariant;
  locked?: boolean;
  status:  RunStatus;
  onRun:   (label: string, cmd: string) => void;
}) {
  const [hovered, setHovered] = useState(false);

  const hoverColors: Record<BtnVariant, { bg: string; color: string; border: string }> = {
    default: { bg: ss.bgActive,      color: ss.textPrimary, border: "#444c56"                   },
    success: { bg: ss.badgeOkBg,     color: ss.badgeOk,     border: "rgba(63,185,80,.35)"        },
    warning: { bg: ss.badgeWarnBg,   color: ss.badgeWarn,   border: "rgba(210,153,34,.35)"       },
    danger:  { bg: ss.badgeErrBg,    color: ss.badgeErr,    border: "rgba(248,81,73,.35)"        },
  };

  const statusColors: Record<RunStatus, string> = {
    idle:    ss.textSecondary,
    running: ss.accentBlue,
    done:    ss.ledGreen,
    error:   ss.ledRed,
  };

  const isRunning = status === "running";
  const isDone    = status === "done";
  const isError   = status === "error";

  const hc = hoverColors[variant];
  const bg = locked        ? "transparent"
           : isRunning     ? ss.bgActive
           : hovered       ? hc.bg
           : ss.bgRaised;

  const color = locked    ? ss.textMuted
              : isRunning  ? ss.accentBlue
              : isDone     ? ss.ledGreen
              : isError    ? ss.ledRed
              : hovered    ? hc.color
              : ss.textSecondary;

  const border = locked   ? ss.border
               : hovered  ? hc.border
               : ss.border;

  return (
    <button
      disabled={locked || isRunning}
      onClick={() => !locked && !isRunning && onRun(label, cmd)}
      onMouseEnter={() => !locked && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={locked ? undefined : cmd}
      style={{
        display: "flex", alignItems: "center", gap: 7,
        width: "100%", padding: "7px 9px",
        marginBottom: 5,
        background: bg,
        border: `1px solid ${border}`,
        borderRadius: 6,
        fontSize: 11, cursor: locked ? "not-allowed" : isRunning ? "wait" : "pointer",
        color,
        textAlign: "left",
        transition: "all .12s",
        fontFamily: ss.fontUI,
        opacity: locked ? 0.4 : 1,
      }}
    >
      {/* Status icon */}
      <span style={{ width: 14, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {isRunning ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2.5"
            style={{ animation: "ss-spin .8s linear infinite" }}>
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9"/>
            <polyline points="21 3 21 9 15 9"/>
          </svg>
        ) : isDone ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ss.ledGreen} strokeWidth="2.5">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        ) : isError ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ss.ledRed} strokeWidth="2.5">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        ) : locked ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ss.textMuted} strokeWidth="2">
            <rect x="3" y="11" width="18" height="11" rx="2"/>
            <path d="M7 11V7a5 5 0 0110 0v4"/>
          </svg>
        ) : (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="5 3 19 12 5 21 5 3"/>
          </svg>
        )}
      </span>

      {/* Label */}
      <span style={{ flex: 1 }}>{label}</span>

      {/* Running indicator text */}
      {isRunning && (
        <span style={{ fontSize: 9, color: ss.accentBlue, fontFamily: ss.fontMono }}>
          running…
        </span>
      )}
      {isDone && (
        <span style={{ fontSize: 9, color: ss.ledGreen, fontFamily: ss.fontMono }}>
          done ✓
        </span>
      )}
    </button>
  );
}

// ─── Fix Group card ───────────────────────────────────────────
function FixGroupCard({
  group, runMap, onRun, envType, sccm,
}: {
  group:   FixGroup;
  runMap:  RunMap;
  onRun:   (label: string, cmd: string) => void;
  envType: string;
  sccm:    string;
}) {
  const isLocked =
    (group.lockReason === "domain" && (envType === "workgroup" || envType === "checking")) ||
    (group.lockReason === "sccm"   && sccm !== "running");

  return (
    <div style={{
      background: ss.bgSurface,
      border: `1px solid ${isLocked ? "rgba(248,81,73,.18)" : ss.border}`,
      borderRadius: 8, padding: 12,
      opacity: isLocked ? 0.65 : 1,
      position: "relative",
    }}>
      <GroupTitle title={group.title} color={group.titleColor} icon={group.icon} />

      {isLocked && group.lockReason && (
        <LockBar reason={group.lockReason} envType={envType} sccm={sccm} />
      )}

      {group.buttons.map((btn) => (
        <FixBtn
          key={btn.label}
          label={btn.label}
          cmd={btn.cmd}
          variant={btn.variant}
          locked={isLocked}
          status={runMap[btn.label] ?? "idle"}
          onRun={onRun}
        />
      ))}
    </div>
  );
}

// ─── PS Output panel ──────────────────────────────────────────
function PsPanel({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;

  return (
    <div style={{
      background: "#090c10",
      border: `1px solid #1f2937`,
      borderRadius: 6, padding: "10px 12px",
      fontFamily: ss.fontMono, fontSize: 10,
      maxHeight: 140, overflowY: "auto",
      marginTop: 14,
    }}>
      {lines.map((line, i) => (
        <div key={i} style={{
          padding: "1px 0",
          color: line.startsWith("[OK]")    ? ss.ledGreen
               : line.startsWith("[ERR]")   ? ss.ledRed
               : line.startsWith("[RUN]")   ? ss.accentBlue
               : line.startsWith("[WARN]")  ? ss.ledYellow
               : "#6e7681",
          lineHeight: 1.6,
        }}>
          {line}
        </div>
      ))}
    </div>
  );
}

// ─── Main Quick Fixes page ────────────────────────────────────
export default function QuickFixes() {
  const { env, addLog } = useEnvironment();
  const [runMap,  setRunMap]  = useState<RunMap>({});
  const [psLines, setPsLines] = useState<string[]>([]);

  const setStatus = useCallback((label: string, status: RunStatus) => {
    setRunMap((prev) => ({ ...prev, [label]: status }));
  }, []);

  const appendPs = useCallback((line: string) => {
    setPsLines((prev) => [line, ...prev].slice(0, 100));
  }, []);

  const runFix = useCallback(async (label: string, cmd: string) => {
    setStatus(label, "running");
    addLog("log-info", `[RUN] ${label}: ${cmd.substring(0, 60)}${cmd.length > 60 ? "…" : ""}`);
    appendPs(`[RUN] ${label}`);
    appendPs(`> ${cmd.substring(0, 80)}${cmd.length > 80 ? "…" : ""}`);

    try {
      // ── Tauri invoke goes here ──────────────────────────────
      // const result = await invoke<string>("run_ps", { cmd });
      // appendPs(`[OUT] ${result}`);
      // ── Until Tauri is wired, simulate with a delay ─────────
      await new Promise((r) => setTimeout(r, 1200 + Math.random() * 800));
      const simulated = `[OK]  ${label} completed successfully`;
      appendPs(simulated);
      addLog("log-ok", `[OK] ${label} completed successfully`);
      setStatus(label, "done");

      // Reset to idle after 4 seconds so button is reusable
      setTimeout(() => setStatus(label, "idle"), 4000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendPs(`[ERR] ${label}: ${msg}`);
      addLog("log-err", `[ERR] ${label} failed: ${msg}`);
      setStatus(label, "error");
      setTimeout(() => setStatus(label, "idle"), 6000);
    }
  }, [addLog, appendPs, setStatus]);

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      {/* Keyframe for button spinners */}
      <style>{`@keyframes ss-spin { to { transform: rotate(360deg) } }`}</style>

      {/* Page header */}
      <div style={{
        display: "flex", alignItems: "center",
        justifyContent: "space-between", marginBottom: 14,
      }}>
        <div>
          <div style={{
            display: "flex", alignItems: "center",
            gap: 8, fontSize: 15, fontWeight: 600,
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
            </svg>
            Quick Fixes
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            One-click PowerShell remediation — all commands logged to activity bar
          </div>
        </div>

        {/* Clear PS output */}
        {psLines.length > 0 && (
          <button
            onClick={() => setPsLines([])}
            style={{
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              borderRadius: 6, padding: "5px 12px",
              fontSize: 11, color: ss.textSecondary,
              cursor: "pointer", fontFamily: ss.fontUI,
            }}
          >
            Clear Output
          </button>
        )}
      </div>

      {/* Fix groups grid */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: 12,
        marginBottom: 4,
      }}>
        {FIX_GROUPS.map((group) => (
          <FixGroupCard
            key={group.title}
            group={group}
            runMap={runMap}
            onRun={runFix}
            envType={env.envType}
            sccm={env.sccm}
          />
        ))}
      </div>

      {/* PS Output panel */}
      <PsPanel lines={psLines} />
    </div>
  );
}
