// src/lib/fix-catalog.ts
//
// Frontend-side fix_id → PowerShell command resolver.
// Mirrors the Rust rca::resolve_fix_id() function so the AI Diagnostics
// page can resolve fix_ids to actual PowerShell commands before storing
// them in the `command` field of AiFinding.
//
// This prevents the bug where a fix_id name (e.g. "reset_windows_update")
// was sent directly to runPs() instead of the resolved PowerShell command.

/**
 * Resolve a fix_id to its actual PowerShell command and human-readable description.
 * Returns `["", "Unknown fix"]` for unrecognized fix_ids.
 */
export function resolveFixId(fixId: string): [string, string] {
  switch (fixId) {
    // ── Quick Fixes ──────────────────────────────────────────
    case "flush_dns":
      return [
        "Clear-DnsClientCache; ipconfig /flushdns",
        "Clear DNS resolver cache",
      ];
    case "clear_temp":
      return [
        "Remove-Item $env:TEMP\\* -Recurse -Force -ErrorAction SilentlyContinue; Remove-Item $env:WINDIR\\Temp\\* -Recurse -Force -ErrorAction SilentlyContinue",
        "Delete temporary files",
      ];
    case "empty_recycle_bin":
      return [
        "Clear-RecycleBin -Force -ErrorAction SilentlyContinue",
        "Empty the Recycle Bin",
      ];
    case "clear_prefetch":
      return [
        "Remove-Item $env:WINDIR\\Prefetch\\* -Force -ErrorAction SilentlyContinue",
        "Clear prefetch cache",
      ];
    case "disk_cleanup":
      return [
        "cleanmgr /d C: /sageset:65535 | Out-Null; cleanmgr /d C: /sagerun:65535",
        "Run Disk Cleanup",
      ];
    case "release_renew_ip":
      return [
        "ipconfig /release; Start-Sleep -Seconds 2; ipconfig /renew",
        "Release and renew DHCP IP",
      ];
    case "flush_arp":
      return ["arp -d *", "Clear ARP cache"];
    case "restart_nic":
      return [
        "Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | Restart-NetAdapter -Confirm:$false",
        "Restart network adapter",
      ];
    case "reset_winsock":
      return ["netsh winsock reset catalog", "Reset Windows Sockets"];
    case "reset_tcpip":
      return ["netsh int ip reset C:\\TCPReset.log", "Reset TCP/IP stack"];
    case "sfc_scan":
      return ["sfc /scannow", "System File Checker repair"];
    case "dism_health":
      return [
        "DISM /Online /Cleanup-Image /RestoreHealth",
        "Repair Windows component store",
      ];
    case "chkdsk":
      return ["chkdsk C: /f /r", "Check disk for errors"];
    case "repair_wmi":
      return ["winmgmt /salvagerepository", "Repair WMI repository"];
    case "reset_windows_update":
      return [
        "net stop wuauserv; net stop bits; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -ErrorAction SilentlyContinue; net start wuauserv; net start bits",
        "Reset Windows Update",
      ];
    case "restart_spooler":
      return ["Restart-Service Spooler -Force", "Restart Print Spooler"];
    case "clear_print_queue":
      return [
        "Get-PrintJob -PrinterName * | Remove-PrintJob; Restart-Service Spooler -Force",
        "Clear print queue",
      ];
    case "renew_kerberos":
      return ["klist purge", "Purge Kerberos tickets"];
    case "register_dlls":
      return [
        "Get-ChildItem $env:WINDIR\\System32\\*.dll | ForEach-Object { regsvr32 /s $_ }",
        "Re-register system DLLs",
      ];
    case "reset_ie":
      return [
        "RunDll32.exe InetCpl.cpl,ResetIEtoDefaults",
        "Reset IE settings",
      ];

    // ── Health Snapshot Fixes ────────────────────────────────
    case "enable_firewall":
      return [
        "Set-NetFirewallProfile -Profile Domain,Private,Public -Enabled True",
        "Enable Windows Defender Firewall on all profiles",
      ];
    case "enable_bitlocker":
      return [
        "Enable-BitLocker -MountPoint C: -TpmProtector -SkipHardwareTest",
        "Enable BitLocker encryption on C: drive (requires TPM)",
      ];
    case "enable_uac":
      return [
        'Set-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name EnableLUA -Value 1',
        "Enable User Account Control",
      ];
    case "update_defender":
      return [
        "Update-MpSignature",
        "Update Windows Defender antivirus definitions",
      ];
    case "run_defender_scan":
      return [
        "Start-MpScan -ScanType QuickScan",
        "Run a quick Windows Defender scan",
      ];
    case "create_restore_point":
      return [
        'Checkpoint-Computer -Description "ShiroScout Pre-Maintenance" -RestorePointType MODIFY_SETTINGS',
        "Create a system restore point",
      ];
    case "optimize_drives":
      return [
        "Optimize-Volume -DriveLetter C -ReTrim -Verbose",
        "TRIM/defrag system drive for optimal performance",
      ];
    case "check_startup_apps":
      return [
        "Get-CimInstance Win32_StartupCommand | Select-Object Name, Command, Location, User | Format-Table -AutoSize",
        "List startup applications (read-only)",
      ];

    default:
      return ["", "Unknown fix"];
  }
}

/**
 * Check if a string is a known fix_id (rather than an actual PowerShell command).
 */
export function isFixId(value: string): boolean {
  const [cmd] = resolveFixId(value);
  return cmd !== "";
}
