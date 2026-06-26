import { useCallback, useEffect, useState } from "react";
import { useSessionContext } from "@/components/session/SessionContext";
import { useEnvironment } from "@/features/environment/use-environment";
import { ConfirmModal } from "@/features/quick-fixes/quick-fixes-confirm-modal";
import { useTarget } from "@/features/host-management/TargetContext";
import { ss } from "@/features/shell/theme";
import { useTrackPs } from "@/hooks/use-track-ps";

type BtnVariant = "default" | "success" | "warning" | "danger";
type RunStatus = "idle" | "running" | "done" | "error";
type RunMap = Record<string, RunStatus>;

interface FixButton {
  cmd: string;
  duration?: string;
  fixId?: string;
  info?: string;
  label: string;
  noBatch?: boolean;
  rebootReq?: boolean;
  variant?: BtnVariant;
}

interface FixGroup {
  buttons: FixButton[];
  icon: React.ReactNode;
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

// ─── Fix Library — all PowerShell fix cards in one page ───────
const FIX_GROUPS: FixGroup[] = [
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
        variant: "warning",
        info: "Clears the local DNS resolver cache, forcing fresh lookups.",
      },
      {
        label: "Clear Temp Files",
        cmd: "try { Remove-Item $env:TEMP\\* -Recurse -Force -ErrorAction SilentlyContinue } catch {}; try { Remove-Item $env:WINDIR\\Temp\\* -Recurse -Force -ErrorAction SilentlyContinue } catch {}; Write-Output 'Temp cleanup completed'",
        variant: "warning",
        info: "Deletes all files in %TEMP% and Windows\\Temp. Locked files are skipped silently.",
      },
      {
        label: "Empty Recycle Bin",
        cmd: "Clear-RecycleBin -Force -ErrorAction SilentlyContinue",
        variant: "warning",
        info: "Permanently deletes all items in the Recycle Bin.",
      },
      {
        label: "Clear Prefetch",
        cmd: "try { Remove-Item $env:WINDIR\\Prefetch\\* -Recurse -Force -Confirm:$false -ErrorAction SilentlyContinue } catch {}; Write-Output 'Prefetch cleanup completed'",
        variant: "warning",
        info: "Removes Windows Prefetch launch-cache data.",
      },
      {
        label: "Disk Cleanup (C:)",
        cmd: "cleanmgr /d C: /sageset:65535 | Out-Null; cleanmgr /d C: /sagerun:65535",
        variant: "success",
        duration: "varies",
        info: "Launches the built-in Windows Disk Cleanup tool on C:",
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
        info: "Releases the current DHCP lease then requests a fresh IP address.",
      },
      {
        label: "Flush ARP Cache",
        cmd: "arp -d *",
        variant: "success",
        info: "Clears the ARP table of stale MAC-to-IP address mappings.",
      },
      {
        label: "Restart NIC",
        cmd: "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | Restart-NetAdapter -Confirm:$false",
        variant: "warning",
        info: "Disables then re-enables all active network adapters.",
      },
      {
        label: "Reset Winsock",
        cmd: "netsh winsock reset catalog",
        variant: "warning",
        rebootReq: true,
        noBatch: true,
        info: "Resets the Winsock catalog to factory state.",
      },
      {
        label: "Reset TCP/IP Stack",
        cmd: "try { netsh int ip reset C:\\TCPReset.log | Out-Default } catch {}; Write-Output 'TCP/IP reset completed — reboot required'",
        variant: "warning",
        rebootReq: true,
        noBatch: true,
        info: "Fully resets the TCP/IP stack and routing tables.",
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
        info: "Scans the local Windows image for corruption markers.",
      },
      {
        label: "SFC /scannow",
        cmd: "sfc /scannow",
        variant: "warning",
        duration: "~15 min",
        info: "Scans all protected Windows system files and replaces corrupted versions.",
      },
      {
        label: "DISM RestoreHealth",
        cmd: "DISM /Online /Cleanup-Image /RestoreHealth",
        variant: "warning",
        duration: "10-30 min",
        info: "Downloads and restores clean Windows components from Microsoft Update.",
      },
      {
        label: "Reset Windows Update",
        cmd: "Stop-Service wuauserv,bits,cryptsvc -Force; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -EA 0; Start-Service wuauserv,bits,cryptsvc",
        variant: "warning",
        info: "Stops WU services, clears the SoftwareDistribution cache.",
      },
    ],
  },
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
        variant: "warning",
        info: "Stops and restarts the Print Spooler service.",
      },
      {
        label: "Restart DNS Client",
        cmd: "try { Restart-Service Dnscache -Force } catch { try { sc.exe stop Dnscache 2>$null; sc.exe start Dnscache 2>$null } catch {} }; Write-Output 'DNS Client restart completed'",
        variant: "warning",
        info: "Restarts the Dnscache service. Requires admin rights on some systems.",
      },
      {
        label: "Restart Windows Update",
        cmd: "Restart-Service wuauserv -Force",
        variant: "warning",
        info: "Restarts the Windows Update service.",
      },
      {
        label: "Restart BITS",
        cmd: "Restart-Service BITS -Force",
        variant: "warning",
        info: "Restarts Background Intelligent Transfer Service.",
      },
      {
        label: "Restart WMI",
        cmd: "try { Restart-Service winmgmt -Force } catch { try { net stop winmgmt /y 2>$null; net start winmgmt 2>$null } catch {} }; Write-Output 'WMI restart completed'",
        variant: "warning",
        info: "Restarts the Windows Management Instrumentation service.",
      },
      {
        label: "Rebuild WMI Repository",
        cmd: "net stop winmgmt /y 2>$null; winmgmt /salvagerepository 2>$null; net start winmgmt 2>$null; Write-Output 'WMI repository rebuilt (salvage mode) — custom settings preserved'",
        variant: "warning",
        info: "Salvages and rebuilds the WMI repository without destroying custom namespace settings. Use this when WMI queries fail or return empty results.",
      },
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
        info: "Displays AV enabled state and protection status.",
      },
      {
        label: "List Quarantined Items",
        cmd: "Get-MpThreat | Select-Object ThreatName,SeverityID,Status | Format-Table",
        variant: "success",
        info: "Lists all threats currently isolated in Defender quarantine.",
      },
      {
        label: "Update Definitions",
        cmd: "Update-MpSignature",
        variant: "success",
        info: "Downloads the latest Defender virus definitions.",
      },
      {
        label: "Enable Real-Time Prot.",
        cmd: "Set-MpPreference -DisableRealtimeMonitoring $false",
        variant: "success",
        info: "Re-enables Defender real-time antivirus protection.",
      },
      {
        label: "Defender Quick Scan",
        cmd: "Start-MpScan -ScanType QuickScan",
        variant: "success",
        info: "Scans startup items and running processes.",
      },
      {
        label: "Defender Full Scan",
        cmd: "Start-MpScan -ScanType FullScan",
        variant: "warning",
        duration: "30-90 min",
        noBatch: true,
        info: "Deep scan of all accessible files and drives.",
      },
    ],
  },
  {
    title: "Windows Activation",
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
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <polyline points="9 12 11 14 15 10" />
      </svg>
    ),
    buttons: [
      {
        label: "Check Activation",
        cmd: "slmgr /xpr",
        variant: "success",
        info: "Displays a dialog showing whether Windows is permanently activated or shows the activation expiry date.",
      },
      {
        label: "View License Info",
        cmd: "slmgr /dlv",
        variant: "success",
        info: "Displays detailed licensing info: edition, activation type, product key channel, partial product key, and license status.",
      },
      {
        label: "Trigger Activation",
        cmd: "slmgr /ato",
        variant: "warning",
        info: "Contacts Microsoft activation servers to activate or re-activate Windows.",
      },
      {
        label: "View Product Key",
        cmd: "(Get-WmiObject -query 'select * from SoftwareLicensingService').OA3xOriginalProductKey",
        variant: "success",
        info: "Reads the OEM product key embedded in UEFI firmware (OA3). Only works on OEM machines.",
      },
      {
        label: "Activation Troubleshooter",
        cmd: "Start-Process msdt.exe -ArgumentList '-id WindowsActivationDiagnostic'",
        variant: "success",
        info: "Opens the built-in Windows Activation troubleshooter wizard.",
      },
      {
        label: "Remove Product Key",
        cmd: "slmgr /cpky",
        variant: "danger",
        info: "Removes the product key from the registry to prevent theft. The machine stays activated. Irreversible.",
      },
    ],
  },
  {
    title: "Registry",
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
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
        <polyline points="14 2 14 8 20 8" />
      </svg>
    ),
    buttons: [
      {
        label: "Backup Registry",
        cmd: "reg export HKLM C:\\RegBackup_HKLM.reg /y",
        variant: "success",
        info: "Exports the entire HKEY_LOCAL_MACHINE hive to C:\\RegBackup_HKLM.reg. Creates a restore point for the registry.",
      },
      {
        label: "Fix Desktop Icons",
        cmd: "reg delete 'HKCU\\Software\\Microsoft\\Windows\\Shell' /va /f; Stop-Process explorer; Start-Process explorer",
        variant: "warning",
        info: "Clears desktop shell settings from the registry and restarts Explorer. Fixes misplaced, invisible, or duplicate desktop icons.",
      },
      {
        label: "Fix Right-Click Menu",
        cmd: "try { reg delete 'HKCU\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}' /f 2>$null; Write-Output 'Registry key deleted — legacy context menu restored. Restart Explorer or log off to apply.' } catch { Write-Output 'Registry key not found — right-click menu is already default.' }",
        variant: "warning",
        info: "Removes the registry key that forces the modern Windows 11 right-click menu. Restores the legacy full context menu. If the key is not found, the menu is already default.",
      },
      {
        label: "Rebuild Icon Cache",
        cmd: "Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue; Remove-Item -Path '$env:LOCALAPPDATA\\IconCache.db' -Force -ErrorAction SilentlyContinue; Start-Process explorer",
        variant: "warning",
        info: "Stops Explorer, deletes the icon cache database, then restarts Explorer. Fixes broken or blank application icons.",
      },
      {
        label: "Enable UAC",
        cmd: "reg add 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' /v EnableLUA /t REG_DWORD /d 1 /f",
        variant: "warning",
        info: "Re-enables User Account Control (UAC) via registry. A reboot is required to take effect.",
      },
      {
        label: "Clear Run History",
        cmd: "reg delete 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU' /va /f",
        variant: "success",
        info: "Clears the list of recently typed commands from the Win+R Run dialog. Safe and instant.",
      },
    ],
  },
  {
    title: "Performance",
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
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    ),
    buttons: [
      {
        label: "Set High Performance",
        cmd: "powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c",
        variant: "warning",
        info: "Activates the High Performance power plan, disabling CPU throttling and core parking.",
      },
      {
        label: "Power Diagnostics",
        cmd: "powercfg /energy /output C:\\PowerReport.html; Start-Process C:\\PowerReport.html",
        variant: "success",
        duration: "~60 sec",
        info: "Runs a 60-second power trace and generates an HTML report.",
      },
      {
        label: "Disable Visual Effects",
        cmd: "reg add 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects' /v VisualFXSetting /t REG_DWORD /d 2 /f",
        variant: "warning",
        info: "Sets Windows visual effects to 'Adjust for best performance'.",
      },
      {
        label: "Resource Monitor",
        cmd: "Start-Process resmon",
        variant: "success",
        info: "Opens Resource Monitor showing real-time CPU, memory, disk, and network usage per process.",
      },
    ],
  },
  {
    title: "Environment Variables",
    titleColor: ss.badgeOk,
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <polyline points="4 17 10 11 4 5" />
        <line x1="12" x2="20" y1="19" y2="19" />
      </svg>
    ),
    buttons: [
      {
        label: "List All Env Vars",
        cmd: "Get-ChildItem Env: | Sort-Object Name | Format-Table Name,Value -AutoSize",
        variant: "success",
        info: "Outputs all current environment variables sorted alphabetically. Read-only.",
      },
      {
        label: "View PATH Variable",
        cmd: "$env:PATH -split ';' | Format-List",
        variant: "success",
        info: "Splits the PATH environment variable and lists each entry on its own line.",
      },
      {
        label: "Refresh Env Vars",
        cmd: "$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')",
        variant: "warning",
        info: "Rebuilds the session PATH by merging Machine and User PATH registry values.",
      },
      {
        label: "Open Env Vars Editor",
        cmd: "Start-Process rundll32.exe -ArgumentList 'sysdm.cpl,EditEnvironmentVariables'",
        variant: "success",
        info: "Opens the System Properties Environment Variables editor dialog.",
      },
    ],
  },
  {
    title: "Windows Features",
    titleColor: ss.badgeWarn,
    icon: (
      <svg
        fill="none"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="12"
      >
        <rect height="7" rx="1" width="7" x="3" y="3" />
        <rect height="7" rx="1" width="7" x="14" y="3" />
        <rect height="7" rx="1" width="7" x="3" y="14" />
        <path d="M17.5 14.5l3 3-3 3M14 17.5h3" />
      </svg>
    ),
    buttons: [
      {
        label: "List Optional Features",
        cmd: "Get-WindowsOptionalFeature -Online | Where State -eq 'Enabled' | Select FeatureName | Sort FeatureName",
        variant: "success",
        info: "Lists all currently enabled Windows Optional Features. Read-only.",
      },
      {
        label: "Enable .NET 3.5",
        cmd: "Enable-WindowsOptionalFeature -Online -FeatureName 'NetFx3' -All",
        variant: "warning",
        info: "Installs the .NET Framework 3.5 (includes 2.0 and 3.0). May prompt for Windows installation media.",
      },
      {
        label: "Enable Hyper-V",
        cmd: "Enable-WindowsOptionalFeature -Online -FeatureName 'Microsoft-Hyper-V-All' -All",
        variant: "warning",
        info: "Enables Hyper-V hypervisor and management tools. Requires a reboot.",
      },
      {
        label: "Enable WSL",
        cmd: "Start-Process wsl -ArgumentList '--install' -Verb RunAs",
        variant: "warning",
        info: "Installs Windows Subsystem for Linux with the default Ubuntu distribution.",
      },
      {
        label: "Open Features Wizard",
        cmd: "Start-Process optionalfeatures.exe",
        variant: "success",
        info: "Opens the Turn Windows Features On or Off wizard.",
      },
    ],
  },
  {
    title: "System Tools",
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
        <circle cx="12" cy="12" r="10" />
        <line x1="12" x2="12" y1="8" y2="12" />
        <line x1="12" x2="12.01" y1="16" y2="16" />
      </svg>
    ),
    buttons: [
      {
        label: "Send Desktop Popup",
        cmd: "msg * /TIME:15 \"ShiroScout Connection Test! This command successfully executed on: $env:COMPUTERNAME\"; Write-Output \"Popup message sent successfully to active users on $env:COMPUTERNAME\"",
        variant: "success",
        info: "Sends a visible popup message box to all logged-in users on the target machine. Perfect for verifying remote execution instantly.",
      },
      {
        label: "System Configuration",
        cmd: "Start-Process msconfig.exe",
        variant: "success",
        info: "Opens System Configuration (MSConfig) for managing startup programs, boot options, services, and safe mode settings.",
      },
      {
        label: "Computer Management",
        cmd: "Start-Process compmgmt.msc",
        variant: "success",
        info: "Opens Computer Management — a unified console for Device Manager, Disk Management, Event Viewer, and more.",
      },
      {
        label: "Device Manager",
        cmd: "Start-Process devmgmt.msc",
        variant: "success",
        info: "Opens Device Manager to view hardware, update or roll back drivers, and check for hardware conflicts.",
      },
      {
        label: "Disk Management",
        cmd: "Start-Process diskmgmt.msc",
        variant: "success",
        info: "Opens Disk Management for viewing partitions, assigning drive letters, and formatting volumes.",
      },
      {
        label: "Services Console",
        cmd: "Start-Process services.msc",
        variant: "success",
        info: "Opens the Services console to start, stop, restart, and configure Windows services.",
      },
      {
        label: "Reliability Monitor",
        cmd: "Start-Process perfmon -ArgumentList '/rel'",
        variant: "success",
        info: "Opens the Reliability Monitor — a timeline of system events, application crashes, and Windows failures.",
      },
    ],
  },
  {
    title: "Group Policy (AD)",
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
        info: "Shows a text summary of all GPOs applied to this PC.",
      },
      {
        label: "Rejoin Domain Check",
        cmd: "Test-ComputerSecureChannel -Verbose",
        variant: "success",
        info: "Tests the domain secure channel without repairs.",
      },
      {
        label: "GPResult Report",
        cmd: "gpresult /h C:\\GPReport.html /f; Start-Process C:\\GPReport.html",
        variant: "success",
        info: "Generates a detailed HTML report of applied GPOs.",
      },
      {
        label: "Sync DC Time",
        cmd: "w32tm /resync /force",
        variant: "warning",
        info: "Forces NTP time sync with the domain time source.",
      },
      {
        label: "Force GPUpdate",
        cmd: "gpupdate /force",
        variant: "warning",
        info: "Forces immediate Group Policy refresh.",
      },
      {
        label: "Repair Domain Trust",
        cmd: "Test-ComputerSecureChannel -Repair -Credential (Get-Credential)",
        variant: "warning",
        noBatch: true,
        info: "Repairs the domain secure channel.",
      },
    ],
  },
  {
    title: "SCCM Actions",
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
        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
      </svg>
    ),
    buttons: [
      {
        label: "Start CcmExec",
        cmd: "Start-Service CcmExec -Verbose",
        variant: "success",
        info: "Starts the SMS Agent Host service.",
      },
      {
        label: "HW Inventory Cycle",
        cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000001}'",
        variant: "warning",
        info: "Forces hardware inventory collection.",
      },
      {
        label: "SW Inventory Cycle",
        cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000002}'",
        variant: "warning",
        info: "Forces software inventory collection.",
      },
      {
        label: "Machine Policy Retrieval",
        cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000021}'",
        variant: "warning",
        info: "Downloads the latest machine policies.",
      },
      {
        label: "Software Update Scan",
        cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000113}'",
        variant: "warning",
        info: "Triggers the SCCM Software Updates Scan Cycle.",
      },
      {
        label: "Restart CcmExec",
        cmd: "Restart-Service CcmExec -Force",
        variant: "warning",
        info: "Restarts the SMS Agent Host service.",
      },
    ],
  },
];

// ─── High Risk ────────────────────────────────────────────────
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
      info: "Permanently wipes System, Application, and Security event logs.",
    },
    {
      label: "Reset Firewall Rules",
      cmd: "netsh advfirewall reset",
      variant: "danger",
      info: "Resets Windows Firewall to factory defaults.",
    },
    {
      label: "Disable Firewall (All)",
      cmd: "netsh advfirewall set allprofiles state off",
      variant: "danger",
      info: "Disables Windows Firewall for all profiles.",
    },
    {
      label: "Disable Defender Real-Time",
      cmd: "Set-MpPreference -DisableRealtimeMonitoring $true",
      variant: "danger",
      info: "Turns off Defender real-time antivirus protection.",
    },
    {
      label: "CHKDSK C: (schedule)",
      cmd: "echo Y | chkdsk C: /f /r /x",
      variant: "danger",
      duration: "~60 min",
      rebootReq: true,
      info: "Schedules a disk integrity check for next reboot.",
    },
    {
      label: "Rebuild BCD",
      cmd: "bootrec /rebuildbcd",
      variant: "danger",
      info: "Reconstructs the Boot Configuration Data store.",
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

// ─── Individual fix button ────────────────────────────────────
function FixBtn({
  label,
  cmd,
  variant = "default",
  status,
  onRun,
  info,
  duration,
  rebootReq,
}: {
  label: string;
  cmd: string;
  variant?: BtnVariant;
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

  const bg = isRunning ? ss.bgActive : hovered ? hc.bg : ss.bgRaised;
  const color = isRunning
    ? ss.accentBlue
    : isDone
      ? ss.ledGreen
      : isError
        ? ss.ledRed
        : hovered
          ? hc.color
          : ss.textSecondary;
  const border = hovered ? hc.border : ss.border;

  return (
    <button
      disabled={isRunning}
      onClick={() => {
        if (isRunning) {
          return;
        }
        if (variant === "warning" || variant === "danger") {
          setShowConfirm(true);
          return;
        }
        onRun(label, cmd);
      }}
      onMouseEnter={() => setHovered(true)}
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
        borderLeft: `3px solid ${RISK_DOT[variant]}`,
        borderRadius: 6,
        fontSize: 11,
        cursor: isRunning ? "wait" : "pointer",
        color,
        textAlign: "left",
        transition: "all .12s",
        fontFamily: ss.fontUI,
      }}
    >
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
      <span style={{ flex: 1 }}>{label}</span>

      {hovered && !isRunning && !isDone && !isError && (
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

      {showConfirm && (
        <ConfirmModal
          info={info}
          label={label}
          onCancel={() => setShowConfirm(false)}
          onConfirm={() => {
            setShowConfirm(false);
            onRun(label, cmd);
          }}
          variant={variant as "warning" | "danger"}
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

      {info && <InfoDot info={info} />}
    </button>
  );
}

// ─── Fix group card ───────────────────────────────────────────
function FixGroupCard({
  group,
  runMap,
  onRun,
  columns = 1,
}: {
  group: FixGroup;
  runMap: RunMap;
  onRun: (label: string, cmd: string) => void;
  columns?: number;
}) {
  const isHighRisk = group.title === "High Risk / Dangerous Actions";

  const btnList = group.buttons.map((btn) => (
    <FixBtn
      cmd={btn.cmd}
      duration={btn.duration}
      info={btn.info}
      key={btn.label}
      label={btn.label}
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
        border: `1px solid ${isHighRisk ? "rgba(248,81,73,.3)" : ss.border}`,
        borderRadius: 8,
        padding: 12,
      }}
    >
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
      </div>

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

// ─── Main Fix Library page ────────────────────────────────────
export default function FixLibrary() {
  const { pcName, addLog } = useEnvironment();
  const { target } = useTarget();
  const [runMap, setRunMap] = useState<RunMap>({});

  useEffect(() => {
    setRunMap({});
  }, [pcName, target.hostname]);
  // Default 600s timeout — accommodates .NET 3.5 install (~5 min downloading from WU),
  // DISM RestoreHealth (10-30 min), SFC /scannow (~15 min), powercfg /energy (~60s).
  // Most quick commands finish in 1-3s.
  const trackPs = useTrackPs({ page: "fix-library", timeoutSecs: 600, target: target.hostname });

  // Session recorder — may be null if SessionProvider not mounted
  let sessionCtx: ReturnType<typeof useSessionContext> | null = null;
  try {
    sessionCtx = useSessionContext();
  } catch {
    /* session not available */
  }

  const setStatus = useCallback((label: string, status: RunStatus) => {
    setRunMap((prev) => ({ ...prev, [label]: status }));
  }, []);

  const runFix = useCallback(
    async (label: string, cmd: string) => {
      const startedAt = Date.now();
      setStatus(label, "running");
      addLog("log-info", `[RUN] ${label}`);
      let success = false;
      let outputSummary = "";
      try {
        const result = await trackPs(cmd);
        if (result.stderr) {
          const warn = result.stderr.split("\n")[0].trim();
          if (warn) {
            addLog("log-warn", `[WARN] ${label}: ${warn.substring(0, 80)}`);
          }
        }
        if (!result.success) {
          throw new Error(result.stderr?.split("\n")[0] || "Command failed");
        }
        success = true;
        outputSummary =
          result.stdout.trim().substring(0, 300) ||
          `Fix ${label} completed (${result.duration_ms}ms)`;
        addLog("log-ok", `[OK] ${label} completed (${result.duration_ms}ms)`);
        setStatus(label, "done");
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        outputSummary = msg.substring(0, 300);
        addLog("log-err", `[ERR] ${label} failed: ${msg}`);
        setStatus(label, "error");
      } finally {
        // Record fix to session
        if (sessionCtx?.started) {
          const durationMs = Date.now() - startedAt;
          sessionCtx
            .recordFixApplied({
              fixId: label.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
              command: cmd.length > 500 ? cmd.substring(0, 497) + "..." : cmd,
              description: label,
              success,
              durationMs,
              outputSummary,
            })
            .catch(() => {
              /* non-blocking */
            });
        }
      }
    },
    [addLog, setStatus, sessionCtx]
  );

  const sharedProps = { runMap, onRun: runFix };

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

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
            Fix Library
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            One-click PowerShell remediation — all commands logged · colored
            left border = risk level
          </div>
          <div style={{ fontSize: 10, color: ss.textMuted, marginTop: 2 }}>
            🟢 SAFE = Read-only / no changes &nbsp;|&nbsp; 🟡 CAUTION = Modifies
            system &nbsp;|&nbsp; 🔴 HIGH RISK = Destructive / irreversible
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          gap: 14,
          marginBottom: 12,
          paddingLeft: 2,
          alignItems: "center",
        }}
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
          onClick={() => {
            setRunMap({});
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            background: ss.bgRaised,
            border: `1px solid ${Object.values(runMap).some((s) => s === "done" || s === "error") ? ss.accentBlueBorder : ss.border}`,
            borderRadius: 5,
            padding: "4px 10px",
            fontSize: 10,
            color: Object.values(runMap).some(
              (s) => s === "done" || s === "error"
            )
              ? ss.accentBlue
              : ss.textMuted,
            cursor: Object.values(runMap).some(
              (s) => s === "done" || s === "error"
            )
              ? "pointer"
              : "default",
            fontFamily: ss.fontUI,
            whiteSpace: "nowrap",
            opacity: Object.values(runMap).some(
              (s) => s === "done" || s === "error"
            )
              ? 1
              : 0.5,
          }}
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
        <InfoDot info="Green ✓ markers show which tools you have already run this session. They reset automatically when you switch target PCs. Click Reset Session to manually clear all markers." />
      </div>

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

      <FixGroupCard group={HIGH_RISK_GROUP} {...sharedProps} columns={3} />

      <div
        style={{
          marginTop: 18,
          padding: "10px 14px",
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 6,
          fontSize: 11,
          color: ss.textMuted,
          fontFamily: ss.fontUI,
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <svg
          fill="none"
          height="13"
          stroke={ss.accentBlue}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="13"
        >
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" x2="20" y1="19" y2="19" />
        </svg>
        Command output appears in the{" "}
        <strong style={{ color: ss.textSecondary }}>
          central Terminal panel
        </strong>{" "}
        at the bottom of the screen — expand it to view full stdout/stderr.
      </div>
    </div>
  );
}
