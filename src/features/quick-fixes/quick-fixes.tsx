import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { useTrackPs } from "@/hooks/use-track-ps";
import { executeFix, runEnergyReport, runDefenderQuickScan, runDefenderFullScan, runSfcScannow, runDismRestoreHealth } from "@/lib/tauri-commands";
import { ConfirmModal } from "@/features/quick-fixes/quick-fixes-confirm-modal";

type BtnVariant = "default" | "success" | "warning" | "danger";
type RunStatus = "idle" | "running" | "done" | "error";
type RunMap = Record<string, RunStatus>;

interface FixButton {
  cmd: string;
  fixId?: string;
  duration?: string; // visible time estimate shown on the button before clicking
  info?: string;
  label: string;
  noBatch?: boolean;
  rebootReq?: boolean; // shown as a chip when command requires reboot to take effect
  variant?: BtnVariant;
}

interface FixGroup {
  buttons: FixButton[];
  icon: React.ReactNode;
  lockReason?: "domain" | "sccm";
  title: string;
  titleColor: string;
}

const RISK_DOT: Record<BtnVariant, string> = {
  default: "#6e7681",
  success: ss.ledGreen,
  warning: ss.ledYellow,
  danger: ss.ledRed,
};

const RISK_LABEL: Record<BtnVariant, string> = {
  default: "LOW RISK",
  success: "SAFE",
  warning: "CAUTION",
  danger: "HIGH RISK",
};

// ─── Fix groups (3-column grid) ───────────────────────────────
const FIX_GROUPS: FixGroup[] = [
  // ── Row 1: Diagnostic & Cleanup ───────────────────────────
  {
    title: "Cleanup",
    titleColor: ss.ledGreen,
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
        <path d="M10 11v6M14 11v6" />
      </svg>
    ),
    buttons: [
      {
        label: "Flush DNS Cache",
        cmd: "Clear-DnsClientCache; ipconfig /flushdns",
        variant: "success",
        info: "Clears the local DNS resolver cache, forcing fresh lookups. First-line fix for name resolution failures. Instant, no connectivity drop.",
      },
      {
        label: "Clear Temp Files",
        cmd: "$null = Remove-Item $env:TEMP\\* -Recurse -Force -ErrorAction SilentlyContinue 2>&1; $null = Remove-Item $env:WINDIR\\Temp\\* -Recurse -Force -ErrorAction SilentlyContinue 2>&1; 'Temp files cleared. Locked files skipped.'; exit 0",
        variant: "success",
        info: "Deletes all files in %TEMP% and Windows\\Temp. Frees disk space and resolves app conflicts. No user documents are affected.",
      },
      {
        label: "Empty Recycle Bin",
        cmd: "$null = Clear-RecycleBin -Force -ErrorAction SilentlyContinue 2>&1; 'Recycle Bin emptied.'; exit 0",
        variant: "success",
        info: "Permanently deletes all items in the Recycle Bin to recover disk space. Items cannot be restored after this action.",
      },
      {
        label: "Clear Prefetch",
        cmd: "Remove-Item $env:WINDIR\\Prefetch\\* -Recurse -Force -Confirm:$false -ErrorAction SilentlyContinue",
        variant: "success",
        info: "Removes Windows Prefetch launch-cache data. First app launches will be slightly slower after. Fixes issues caused by stale prefetch files.",
      },
      {
        label: "Disk Cleanup (C:)",
        cmd: "cleanmgr /d C: /sageset:65535 | Out-Null; cleanmgr /d C: /sagerun:65535",
        variant: "success",
        duration: "varies",
        info: "Launches the built-in Windows Disk Cleanup tool on C: with all categories selected. Cleans thumbnails, update leftovers, and temp files.",
      },
    ],
  },
  {
    title: "Network",
    titleColor: ss.accentBlue,
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <circle cx="12" cy="5" r="3" />
        <circle cx="5" cy="19" r="3" />
        <circle cx="19" cy="19" r="3" />
        <line x1="12" x2="12" y1="8" y2="14" />
        <line x1="12" x2="5" y1="14" y2="16" />
        <line x1="12" x2="19" y1="14" y2="16" />
      </svg>
    ),
    buttons: [
      {
        label: "Release & Renew IP",
        cmd: "ipconfig /release; Start-Sleep -Seconds 2; ipconfig /renew",
        variant: "success",
        info: "Releases the current DHCP lease then requests a fresh IP address. First step for DHCP or IP conflict issues. Causes a brief (~5s) connectivity drop.",
      },
      {
        label: "Flush ARP Cache",
        cmd: "arp -d *",
        variant: "success",
        info: "Clears the ARP table of stale MAC-to-IP address mappings. Safe and instant. Fixes local network communication failures.",
      },
      {
        label: "Restart NIC",
        cmd: "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | Restart-NetAdapter -Confirm:$false",
        variant: "warning",
        info: "Disables then re-enables all active network adapters. Causes a 2-5 second connectivity drop. Resolves driver-level adapter hangs.",
      },
      {
        label: "Reset Winsock",
        cmd: "netsh winsock reset catalog",
        variant: "warning",
        rebootReq: true,
        noBatch: true,
        info: "Resets the Winsock catalog to factory state. Fixes socket-level corruption causing app network failures. A reboot is required to take effect.",
      },
      {
        label: "Reset TCP/IP Stack",
        cmd: `cmd /c "netsh int ip reset C:\\TCPReset.log & exit 0"`,
        variant: "warning",
        rebootReq: true,
        noBatch: true,
        info: "Fully resets the TCP/IP stack and routing tables. Deeper fix than Winsock reset. Use when IP-level issues persist after other steps. Requires reboot.",
      },
    ],
  },
  {
    title: "System Repair",
    titleColor: ss.ledYellow,
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />
      </svg>
    ),
    buttons: [
      {
        label: "DISM CheckHealth",
        cmd: "DISM /Online /Cleanup-Image /CheckHealth",
        variant: "success",
        info: "Scans the local Windows image for corruption markers. Read-only — makes no changes. Run this before SFC or RestoreHealth to assess damage.",
      },
      {
        label: "SFC /scannow",
        cmd: "bg:runSfcScannow",
        variant: "warning",
        duration: "10-20 min bg",
        info: "Scans all protected Windows system files and replaces corrupted versions from a local cache. Runs in background — returns immediately. Use after SFC when SFC can't fix files.",
      },
      {
        label: "DISM RestoreHealth",
        cmd: "bg:runDismRestoreHealth",
        variant: "warning",
        duration: "10-30 min bg",
        info: "Downloads and restores clean Windows components from Microsoft Update. Runs in background — returns immediately. Requires internet.",
      },
      {
        label: "Reset Windows Update",
        cmd: "Stop-Service wuauserv,bits,cryptsvc -Force; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -EA 0; Start-Service wuauserv,bits,cryptsvc",
        variant: "warning",
        info: "Stops WU services, clears the SoftwareDistribution cache (pending downloads restart), then restarts services. Fixes stuck or looping update cycles.",
      },
    ],
  },

  // ── Row 2: Services, Session, Security ────────────────────
  {
    title: "Services",
    titleColor: ss.ledYellow,
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <rect height="8" rx="2" width="20" x="2" y="2" />
        <rect height="8" rx="2" width="20" x="2" y="14" />
        <line x1="6" x2="6.01" y1="6" y2="6" />
        <line x1="6" x2="6.01" y1="18" y2="18" />
      </svg>
    ),
    buttons: [
      {
        label: "Restart Print Spooler",
        cmd: "Stop-Service Spooler -Force; Start-Service Spooler",
        variant: "success",
        info: "Stops and restarts the Print Spooler service. Clears all stuck or corrupt print jobs. The most common fix for printing issues. Safe and instant.",
      },
      {
        label: "Restart DNS Client",
        cmd: `cmd /c "sc.exe stop Dnscache > nul & sc.exe start Dnscache > nul & echo DNS Client restarted. & exit 0"`,
        variant: "success",
        info: "Restarts the Dnscache service and flushes the DNS cache as a side effect. Use for persistent name resolution failures after Flush DNS.",
      },
      {
        label: "Restart Windows Update",
        cmd: "Restart-Service wuauserv -Force",
        variant: "success",
        info: "Restarts the Windows Update service without touching cached files. Use when WU appears stuck or unresponsive in the UI.",
      },
      {
        label: "Restart BITS",
        cmd: "Restart-Service BITS -Force",
        variant: "success",
        info: "Restarts Background Intelligent Transfer Service. Fixes paused or broken Windows Update background download queues.",
      },
      // Restart RPC disabled — RPC (RpcSs) is a critical service that all Windows services depend on.
      // Restarting it crashes COM+, DCOM, WMI, WinRM, and can cause Explorer hangs, data corruption, or forced reboot.
      // Only the built-in Windows service recovery (SCM) should restart RPC. L1/L2 techs should never touch this.
      {
        label: "Restart WMI",
        cmd: "Restart-Service winmgmt -Force",
        variant: "warning",
        info: "Restarts Windows Management Instrumentation. May briefly disrupt SCCM, monitoring agents, and PS remoting. Use when WMI queries return errors.",
      },
    ],
  },
  {
    title: "Session Control",
    titleColor: ss.ledYellow,
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <path d="M18.36 6.64a9 9 0 11-12.73 0" />
        <line x1="12" x2="12" y1="2" y2="12" />
      </svg>
    ),
    buttons: [
      {
        label: "Schedule Restart (5m)",
        cmd: "shutdown /r /t 300 /c 'ShiroScout scheduled restart'",
        variant: "warning",
        noBatch: true,
        info: "Sends a 5-minute restart countdown to all active sessions. Users are prompted to save and close. Can be cancelled with 'shutdown /a' before the timer expires.",
      },
      // Force Logoff and Force Shutdown disabled — too destructive for L1 Quick Fixes
    ],
  },
  {
    title: "Security & Defender",
    titleColor: ss.accentBlue,
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <polyline points="9 12 11 14 15 10" />
      </svg>
    ),
    buttons: [
      {
        label: "Check Defender Status",
        cmd: "Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureLastUpdated | Format-List",
        variant: "success",
        info: "Displays AV enabled state, real-time protection status, and the age of current signature definitions. Read-only assessment.",
      },
      {
        label: "List Quarantined Items",
        cmd: "Get-MpThreat | Select-Object ThreatName,SeverityID,Status | Format-Table",
        variant: "success",
        info: "Lists all threats currently isolated in Defender quarantine. Read-only — no items are removed or restored.",
      },
      {
        label: "Update Definitions",
        cmd: "Update-MpSignature",
        variant: "success",
        info: "Downloads and installs the latest Defender virus and threat definitions from Microsoft Update. Safe, no system impact.",
      },
      {
        label: "Enable Real-Time Prot.",
        cmd: "Set-MpPreference -DisableRealtimeMonitoring $false",
        variant: "success",
        info: "Re-enables Defender real-time antivirus protection if it was disabled. Restores active threat monitoring immediately.",
      },
      {
        label: "Defender Quick Scan",
        cmd: "bg:runDefenderQuickScan",
        variant: "success",
        duration: "1-5 min bg",
        info: "Scans startup items, running processes, and system directories. Runs in background — returns immediately. Check scan results in Windows Security.",
      },
      {
        label: "Defender Full Scan",
        cmd: "bg:runDefenderFullScan",
        variant: "warning",
        duration: "30-90 min bg",
        noBatch: true,
        info: "Deep scan of all accessible files and drives. Runs in background — returns immediately. Can take 30-90+ minutes. Check scan results in Windows Security.",
      },
    ],
  },

  // ── Row 3: Licensing, AD, SCCM ────────────────────────────
  {
    title: "Licensing & Power",
    titleColor: ss.badgePurple,
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
      </svg>
    ),
    buttons: [
      {
        label: "Check Activation",
        cmd: "slmgr /xpr",
        variant: "success",
        info: "Displays the Windows activation status and expiry date in a dialog box. Read-only — makes no changes. Run before Trigger Activation.",
      },
      {
        label: "Power Diagnostics — C:\\PowerReport.html",
        cmd: "bg:runEnergyReport",
        variant: "success",
        duration: "~60 sec bg",
        info: "Runs a 60-second power trace in the background and generates an HTML report at C:\\PowerReport.html. Returns immediately — check C:\\PowerReport.html when complete.",
      },
      {
        label: "Set High Performance",
        cmd: "powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c",
        variant: "success",
        info: "Activates the High Performance power plan, disabling CPU throttling. Increases responsiveness. Reduces battery life on laptops.",
      },
      {
        label: "Trigger Activation",
        cmd: "slmgr /ato",
        variant: "warning",
        info: "Contacts Microsoft activation servers to activate or re-activate Windows. Requires internet and a valid product key. May change license state.",
      },
    ],
  },
  {
    title: "Group Policy (AD)",
    titleColor: ss.ledYellow,
    lockReason: "domain",
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <circle cx="12" cy="12" r="10" />
        <line x1="2" x2="22" y1="12" y2="12" />
        <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
      </svg>
    ),
    buttons: [
      {
        label: "List Applied GPOs",
        cmd: "gpresult /r",
        variant: "success",
        info: "Shows a text summary of all GPOs applied to this PC and the logged-in user. Read-only — run first to understand current policy state.",
      },
      {
        label: "Rejoin Domain Check",
        cmd: "Test-ComputerSecureChannel -Verbose",
        variant: "success",
        info: "Tests the domain secure channel without attempting any repairs. Safe read-only trust check. Run before Repair Domain Trust.",
      },
      {
        label: "GPResult Report",
        cmd: "gpresult /h C:\\GPReport.html /f; Start-Process C:\\GPReport.html",
        variant: "success",
        info: "Generates a detailed HTML report of all applied GPOs and settings. Saved to C:\\GPReport.html and opened in the browser.",
      },
      {
        label: "Sync DC Time",
        cmd: "w32tm /resync /force",
        variant: "success",
        info: "Forces NTP time sync with the domain time source. Fixes Kerberos authentication errors caused by clock skew greater than 5 minutes.",
      },
      {
        label: "Force GPUpdate",
        cmd: "gpupdate /force",
        variant: "warning",
        info: "Forces immediate Group Policy refresh for computer and user. May immediately apply new restrictions, drive maps, or software. Cannot be undone.",
      },
      {
        label: "Repair Domain Trust",
        cmd: "Test-ComputerSecureChannel -Repair -Credential (Get-Credential)",
        variant: "warning",
        noBatch: true,
        info: "Repairs the domain secure channel when it is broken. Prompts for domain admin credentials. Use only after Rejoin Domain Check confirms failure.",
      },
    ],
  },
  {
    title: "SCCM Actions",
    titleColor: ss.ledYellow,
    lockReason: "sccm",
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
      </svg>
    ),
    buttons: [
      {
        label: "Start CcmExec",
        cmd: "Start-Service CcmExec -Verbose",
        variant: "success",
        info: "Starts the SMS Agent Host (CcmExec) service if stopped. First step when the SCCM client appears inactive or missing from Software Center.",
      },
      {
        label: "HW Inventory Cycle",
        cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000001}'",
        variant: "success",
        info: "Forces the SCCM client to immediately collect and upload hardware inventory data to the management point.",
      },
      {
        label: "SW Inventory Cycle",
        cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000002}'",
        variant: "success",
        info: "Forces the SCCM client to immediately collect and upload software inventory data to the management point.",
      },
      {
        label: "Machine Policy Retrieval",
        cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000021}'",
        variant: "success",
        info: "Forces the SCCM client to download the latest machine policies from the management point. Use when policy changes aren't applying.",
      },
      {
        label: "Software Update Scan",
        cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000113}'",
        variant: "success",
        info: "Triggers the SCCM Software Updates Scan Cycle so the client re-evaluates which patches are needed and reports compliance.",
      },
      {
        label: "Restart CcmExec",
        cmd: "Restart-Service CcmExec -Force",
        variant: "warning",
        info: "Restarts the SMS Agent Host service. Briefly disconnects the SCCM client from the management point. Use when the client appears hung.",
      },
    ],
  },
];

// ── High Risk — rendered separately, full-width ────────────────
const HIGH_RISK_GROUP: FixGroup = {
  title: "High Risk / Dangerous Actions",
  titleColor: ss.ledRed,
  icon: (
    <svg
      fill="none"
      height="12"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="12"
    >
      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      <line x1="12" x2="12" y1="9" y2="13" />
      <line x1="12" x2="12.01" y1="17" y2="17" />
    </svg>
  ),
  buttons: [
    {
      label: "Clear Event Logs",
      cmd: "wevtutil cl System; wevtutil cl Application; wevtutil cl Security",
      variant: "danger",
      info: "Permanently wipes System, Application, and Security event logs. Destroys the audit trail and forensic evidence. Cannot be undone.",
    },
    {
      label: "Reset Firewall Rules",
      cmd: "netsh advfirewall reset",
      variant: "danger",
      info: "Resets Windows Firewall to factory defaults, removing all custom inbound and outbound rules. All third-party application rules are lost.",
    },
    {
      label: "Disable Firewall (All)",
      cmd: "netsh advfirewall set allprofiles state off",
      variant: "danger",
      info: "Disables Windows Firewall for all profiles: Domain, Private, and Public. Fully exposes the machine. Re-enable immediately after troubleshooting.",
    },
    {
      label: "Disable Defender Real-Time",
      cmd: "Set-MpPreference -DisableRealtimeMonitoring $true",
      variant: "danger",
      info: "Turns off Defender real-time antivirus protection. Machine is fully exposed to threats until re-enabled via Security & Defender card.",
    },
    {
      label: "CHKDSK C: (schedule)",
      cmd: "echo Y | chkdsk C: /f /r /x",
      variant: "danger",
      duration: "~60 min",
      rebootReq: true,
      info: "Schedules a disk integrity check with auto-repair for next reboot. System boots into chkdsk before Windows loads. Can take 30-120 minutes.",
    },
    {
      label: "Rebuild BCD",
      cmd: "bootrec /rebuildbcd",
      variant: "danger",
      info: "Reconstructs the Boot Configuration Data store. Use only when Windows fails to boot or the boot menu is missing. Incorrect use can prevent booting.",
    },
  ],
};

// ─── Info tooltip dot ─────────────────────────────────────────
function InfoDot({ info }: { info: string }) {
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
function GroupTitle({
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
function LockBar({
  reason,
  envType,
  sccm,
}: {
  reason: "domain" | "sccm";
  envType: string;
  sccm: string;
}) {
  const msg =
    reason === "domain"
      ? `Domain-joined environment required — ${envType === "workgroup" ? "WORKGROUP detected" : "checking…"}`
      : sccm === "missing"
        ? "SCCM/ConfigMgr client not installed on this machine"
        : "CcmExec service not running — start it to unlock";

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

// ─── Individual fix button ────────────────────────────────────
function FixBtn({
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
  cmd: string;
  variant?: BtnVariant;
  locked?: boolean;
  status: RunStatus;
  onRun: (label: string, cmd: string) => void;
  info?: string;
  duration?: string;
  rebootReq?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const hoverColors: Record<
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

  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";
  const hc = hoverColors[variant];

  const bg = locked
    ? "transparent"
    : isRunning
      ? ss.bgActive
      : hovered
        ? hc.bg
        : ss.bgRaised;
  const color = locked
    ? ss.textMuted
    : isRunning
      ? ss.accentBlue
      : isDone
        ? ss.ledGreen
        : isError
          ? ss.ledRed
          : hovered
            ? hc.color
            : ss.textSecondary;
  const border = locked ? ss.border : hovered ? hc.border : ss.border;

  return (
    <button
      disabled={locked || isRunning}
      onClick={() => {
        if (locked || isRunning) return;
        // For warning/danger variants, show confirmation first
        if (variant === "warning" || variant === "danger") {
          setShowConfirm(true);
          return;
        }
        onRun(label, cmd);
      }}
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
        borderTop: `1px solid ${border}`,
        borderRight: `1px solid ${border}`,
        borderBottom: `1px solid ${border}`,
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
        {isRunning ? (
          <svg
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
        ) : isDone ? (
          <svg
            fill="none"
            height="11"
            stroke={ss.ledGreen}
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="11"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : isError ? (
          <svg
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
        ) : locked ? (
          <svg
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
        ) : (
          <svg
            fill="none"
            height="11"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="11"
          >
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
        )}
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
      {/* Confirmation modal for destructive actions */}
      {showConfirm && (
        <ConfirmModal
          label={label}
          variant={variant as "warning" | "danger"}
          info={info}
          onConfirm={() => {
            setShowConfirm(false);
            onRun(label, cmd);
          }}
          onCancel={() => setShowConfirm(false)}
        />
      )}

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

// ─── Fix group card ───────────────────────────────────────────
function FixGroupCard({
  group,
  runMap,
  onRun,
  onRunBatch,
  envType,
  sccm,
  columns = 1,
}: {
  group: FixGroup;
  runMap: RunMap;
  onRun: (label: string, cmd: string) => void;
  onRunBatch: (group: FixGroup) => void;
  envType: string;
  sccm: string;
  columns?: number;
}) {
  const isLocked =
    (group.lockReason === "domain" &&
      (envType === "workgroup" || envType === "checking")) ||
    (group.lockReason === "sccm" && sccm !== "running");

  const isHighRisk = group.title === "High Risk / Dangerous Actions";

  const batchable = group.buttons.filter(
    (b) => b.variant !== "danger" && !b.noBatch
  );

  const btnList = group.buttons.map((btn) => (
    <FixBtn
      cmd={btn.cmd}
      duration={btn.duration}
      info={btn.info}
      key={btn.label}
      label={btn.label}
      locked={isLocked}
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
        {!(isLocked || isHighRisk) && batchable.length > 0 && (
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
function PsPanel({ lines }: { lines: string[] }) {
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
        lines.map((line, i) => (
          <div
            key={i}
            style={{
              padding: "1px 0",
              lineHeight: 1.6,
              color: line.startsWith("[OK]")
                ? ss.ledGreen
                : line.startsWith("[ERR]")
                  ? ss.ledRed
                  : line.startsWith("[RUN]")
                    ? ss.accentBlue
                    : line.startsWith("[WARN]")
                      ? ss.ledYellow
                      : "#6e7681",
            }}
          >
            {line}
          </div>
        ))
      )}
    </div>
  );
}

// ─── Main Quick Fixes page ────────────────────────────────────
export default function QuickFixes() {
  const { env, pcName, addLog } = useEnvironment();
  const [runMap, setRunMap] = useState<RunMap>({});

  // Reset run states when hostname changes (new target PC)
  useEffect(() => {
    setRunMap({});
  }, [pcName]);
  const [psLines, setPsLines] = useState<string[]>([]);
const trackPs = useTrackPs({ page: "quick-fixes", timeoutSecs: 120 });

  const setStatus = useCallback((label: string, status: RunStatus) => {
    setRunMap((prev) => ({ ...prev, [label]: status }));
  }, []);

  const appendPs = useCallback((line: string) => {
    setPsLines((prev) => [line, ...prev].slice(0, 100));
  }, []);

  const runFix = useCallback(
    async (label: string, cmd: string) => {
      setStatus(label, "running");
      addLog("log-info", `[RUN] ${label}`);
      appendPs(`[RUN] ${label}`);
      appendPs(`> ${cmd.substring(0, 90)}${cmd.length > 90 ? "…" : ""}`);

      // Background process: cmd starts with "bg:commandName"
      if (cmd.startsWith("bg:")) {
        const bgCmd = cmd.slice(3);
        if (bgCmd === "runEnergyReport") {
          const msg = await runEnergyReport();
          appendPs(`[OK]  ${msg}`);
          addLog("log-ok", `[OK] ${msg}`);
          setStatus(label, "done");
          return;
        }
        if (bgCmd === "runDefenderQuickScan") {
          const msg = await runDefenderQuickScan();
          appendPs(`[OK]  ${msg}`);
          addLog("log-ok", `[OK] ${msg}`);
          setStatus(label, "done");
          return;
        }
        if (bgCmd === "runDefenderFullScan") {
          const msg = await runDefenderFullScan();
          appendPs(`[OK]  ${msg}`);
          addLog("log-ok", `[OK] ${msg}`);
          setStatus(label, "done");
          return;
        }
        if (bgCmd === "runSfcScannow") {
          const msg = await runSfcScannow();
          appendPs(`[OK]  ${msg}`);
          addLog("log-ok", `[OK] ${msg}`);
          setStatus(label, "done");
          return;
        }
        if (bgCmd === "runDismRestoreHealth") {
          const msg = await runDismRestoreHealth();
          appendPs(`[OK]  ${msg}`);
          addLog("log-ok", `[OK] ${msg}`);
          setStatus(label, "done");
          return;
        }
      }

      try {
        const result = await trackPs(cmd);
        if (result.stdout) {
          result.stdout
            .split("\n")
            .filter(Boolean)
            .slice(0, 10)
            .forEach((l) => appendPs(`[OUT] ${l.trim()}`));
        }
        if (result.stderr) {
          const warn = result.stderr.split("\n")[0].trim();
          if (warn) {
            appendPs(`[WARN] ${warn}`);
            addLog("log-warn", `[WARN] ${label}: ${warn.substring(0, 80)}`);
          }
        }
        if (!result.success) {
          throw new Error(result.stderr?.split("\n")[0] || "Command failed");
        }
        appendPs(`[OK]  ${label} completed (${result.duration_ms}ms)`);
        addLog("log-ok", `[OK] ${label} completed (${result.duration_ms}ms)`);
        setStatus(label, "done");
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendPs(`[ERR] ${label}: ${msg}`);
        addLog("log-err", `[ERR] ${label} failed: ${msg}`);
        setStatus(label, "error");
      }
    },
    [addLog, appendPs, setStatus]
  );

  const runBatch = useCallback(
    async (group: FixGroup) => {
      const btns = group.buttons.filter(
        (b) => b.variant !== "danger" && !b.noBatch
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

      await runFix(batchLabel, script);
    },
    [runFix]
  );

  const sharedProps = {
    runMap,
    onRun: runFix,
    onRunBatch: runBatch,
    envType: env.envType,
    sccm: env.sccm,
  };

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Page header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <div>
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
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            Quick Fixes
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            One-click PowerShell remediation — all commands logged · colored
            left border = risk level
          </div>
        </div>
        {psLines.length > 0 && (
          <button
            onClick={() => setPsLines([])}
            style={{
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              borderRadius: 6,
              padding: "5px 12px",
              fontSize: 11,
              color: ss.textSecondary,
              cursor: "pointer",
              fontFamily: ss.fontUI,
            }}
          >
            Clear Output
          </button>
        )}
      </div>

      {/* Risk legend */}
      <div
        style={{ display: "flex", gap: 14, marginBottom: 12, paddingLeft: 2, alignItems: "center" }}
      >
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
        <div style={{ flex: 1 }} />
        <button
          onClick={() => { setRunMap({}); setPsLines([]); }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            background: ss.bgRaised,
            border: `1px solid ${Object.values(runMap).some(s => s === "done" || s === "error") ? ss.accentBlueBorder : ss.border}`,
            borderRadius: 5,
            padding: "4px 10px",
            fontSize: 10,
            color: Object.values(runMap).some(s => s === "done" || s === "error") ? ss.accentBlue : ss.textMuted,
            cursor: Object.values(runMap).some(s => s === "done" || s === "error") ? "pointer" : "default",
            fontFamily: ss.fontUI,
            whiteSpace: "nowrap",
            opacity: Object.values(runMap).some(s => s === "done" || s === "error") ? 1 : 0.5,
          }}
        >
          <svg fill="none" height="10" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="10">
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
          </svg>
          Reset Session
        </button>
        <InfoDot info="Green ✓ markers show which tools you have already run this session. They reset automatically when you switch target PCs. Click Reset Session to manually clear all markers." />
      </div>

      <PsPanel lines={psLines} />

      {/* Main 3-column card grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 12,
          marginBottom: 4,
        }}
      >
        {FIX_GROUPS.map((group) => (
          <FixGroupCard group={group} key={group.title} {...sharedProps} />
        ))}
      </div>

      {/* ── High Risk divider ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          margin: "20px 0 12px",
        }}
      >
        <div
          style={{ flex: 1, height: 1, background: "rgba(248,81,73,.25)" }}
        />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            flexShrink: 0,
          }}
        >
          <svg
            fill="none"
            height="13"
            stroke={ss.ledRed}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="13"
          >
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" x2="12" y1="9" y2="13" />
            <line x1="12" x2="12.01" y1="17" y2="17" />
          </svg>
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              color: ss.ledRed,
              fontFamily: ss.fontMono,
              letterSpacing: ".08em",
            }}
          >
            DANGER ZONE — actions below are irreversible or system-critical
          </span>
        </div>
        <div
          style={{ flex: 1, height: 1, background: "rgba(248,81,73,.25)" }}
        />
      </div>

      {/* High Risk — full-width, buttons in 3 columns */}
      <FixGroupCard group={HIGH_RISK_GROUP} {...sharedProps} columns={3} />
    </div>
  );
}
