# ShiroScout — Event ID → Fix Command Reference

Every fix the chatbot recommends comes from this verified library. Commands outside this list are stripped by the Rust backend before reaching the UI.

---

## Fix Command Library

| fixId | PowerShell Command | What it does |
|-------|-------------------|-------------|
| `flush_dns` | `Clear-DnsClientCache` and `ipconfig /flushdns` | Clear DNS resolver cache |
| `clear_temp` | `Remove-Item` on temp files | Delete temporary files |
| `empty_recycle_bin` | `Clear-RecycleBin` | Empty the Recycle Bin |
| `clear_prefetch` | `Remove-Item` on prefetch files | Clear Windows prefetch cache |
| `disk_cleanup` | `cleanmgr` | Run Windows Disk Cleanup |
| `release_renew_ip` | `ipconfig /release` then `ipconfig /renew` | Release and renew DHCP IP address |
| `flush_arp` | `arp -d *` | Clear ARP cache |
| `restart_nic` | `Restart-NetAdapter` | Restart network adapter |
| `reset_winsock` | `netsh winsock reset` | Reset Windows Sockets (Winsock) |
| `reset_tcpip` | `netsh int ip reset` | Reset TCP/IP stack |
| `sfc_scan` | `sfc /scannow` | System File Checker — repair system files |
| `dism_health` | `DISM /Online /Cleanup-Image /RestoreHealth` | Repair Windows component store |
| `chkdsk` | `chkdsk C: /f /r` | Check disk for errors and repair (requires reboot for C:) |
| `repair_wmi` | `winmgmt /salvagerepository` | Repair WMI repository |
| `reset_windows_update` | Stop wuauserv + bits → remove SoftwareDistribution → start services | Reset Windows Update components |
| `restart_spooler` | `Restart-Service Spooler -Force` | Restart Print Spooler service |
| `clear_print_queue` | Clear all print jobs + restart spooler | Clear stuck print jobs |
| `renew_kerberos` | `klist purge` | Purge Kerberos tickets |
| `register_dlls` | `regsvr32` on system32 DLLs | Re-register system DLLs |
| `reset_ie` | `RunDll32.exe InetCpl.cpl,ResetIEtoDefaults` | Reset Internet Explorer settings |
| `enable_firewall` | `Set-NetFirewallProfile -Profile Domain,Private,Public -Enabled True` | Enable Windows Defender Firewall on all profiles |
| `enable_bitlocker` | `Enable-BitLocker -MountPoint C: -TpmProtector -SkipHardwareTest` | Enable BitLocker encryption on C: drive (requires TPM) |
| `enable_uac` | `Set-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" -Name EnableLUA -Value 1` | Enable User Account Control |
| `update_defender` | `Update-MpSignature` | Update Windows Defender antivirus definitions |
| `run_defender_scan` | `Start-MpScan -ScanType QuickScan` | Run a quick Windows Defender scan |
| `create_restore_point` | `Checkpoint-Computer -Description "ShiroScout Pre-Maintenance" -RestorePointType MODIFY_SETTINGS` | Create a system restore point |
| `optimize_drives` | `Optimize-Volume -DriveLetter C -ReTrim -Verbose` | TRIM/defrag system drive for optimal performance |
| `check_startup_apps` | `Get-CimInstance Win32_StartupCommand \| Select-Object Name, Command, Location, User \| Format-Table -AutoSize` | List startup applications (read-only) |

---

## Event ID → Recommended Fix

| Event ID | Source / Category | Severity | Recommended Fix |
|----------|-------------------|----------|----------------|
| 4 | Kerberos KDC error | L2 | `renew_kerberos`, `flush_dns` |
| 6 | Kerberos auth failure | L2 | `renew_kerberos`, `flush_dns` |
| 7 | Kerberos TGT error | L2 | `renew_kerberos` |
| 10 | WMI provider failure | L2 | `repair_wmi`, `sfc_scan` |
| 11 | WMI corruption | L3 | `repair_wmi`, `sfc_scan`, `dism_health` |
| 20 | Windows Update install failure | L2 | `reset_windows_update`, `sfc_scan`, `dism_health`, `disk_cleanup`, `clear_temp` |
| 25 | Windows Update download failure | L1 | `flush_dns`, `reset_winsock`, `release_renew_ip` |
| 25 | Print spooler — job stuck | L1 | `restart_spooler`, `clear_print_queue` |
| 26 | Printer comm error | L1 | `restart_spooler`, `clear_print_queue` |
| 27 | Network link disconnected | L2 | `restart_nic`, `reset_winsock`, `release_renew_ip` |
| 31 | Windows Update failed to start | L2 | `sfc_scan`, `dism_health`, `chkdsk` |
| 34 | Windows Update search failure | L1 | `flush_dns`, `reset_winsock` |
| 37 | Windows Update self-update failed | L2 | `sfc_scan`, `dism_health`, `chkdsk` |
| 41 | Kernel-Power — unclean shutdown | L2 | `chkdsk`, `sfc_scan` |
| 43 | Windows Update driver error | L2 | `sfc_scan`, `dism_health` |
| 55 | NTFS file system corruption | L3 | `chkdsk`, `sfc_scan`, `dism_health` |
| 131 | Device Setup — metadata download error | L1 | `release_renew_ip`, `flush_dns`, `reset_winsock` |
| 137 | NTFS transaction resource manager error | L3 | `chkdsk`, `sfc_scan`, `dism_health` |
| 153 | Disk — IO retry | L2 | `chkdsk`, `sfc_scan` |
| 157 | Disk — bad sector reallocation | L3 | `chkdsk` |
| 219 | Kernel-PnP driver load failure | L2 | `sfc_scan`, `dism_health`, `register_dlls` |
| 372 | Print driver error | L1 | `restart_spooler`, `clear_print_queue`, `sfc_scan` |
| 430 | Device Setup — staging error | L2 | `sfc_scan`, `dism_health` |
| 432 | Device driver package install failed | L2 | `sfc_scan`, `dism_health`, `register_dlls` |
| 455 | ESENT database corruption | L4 | `sfc_scan`, `chkdsk`, `dism_health` |
| 472 | ESENT engine terminated abnormally | L4 | `sfc_scan`, `chkdsk`, `dism_health` |
| 486 | ESENT corruption during recovery | L4 | `sfc_scan`, `chkdsk`, `dism_health` |
| 489 | ESENT catalog corruption | L4 | `sfc_scan`, `chkdsk`, `dism_health` |
| 513 | Windows shutting down (audit) | L1 | *(informational — no fix needed)* |
| 1000 | Application Error — crash | L2 | `sfc_scan`, `dism_health`, `register_dlls` |
| 1001 | Windows Error Reporting | L2 | `chkdsk`, `sfc_scan`, `dism_health` |
| 1014 | DNS name resolution timeout | L1 | `flush_dns`, `release_renew_ip`, `reset_winsock` |
| 1023 | .NET Runtime fatal error | L3 | `sfc_scan`, `dism_health`, `register_dlls` |
| 1026 | .NET Runtime application crash | L3 | `sfc_scan`, `dism_health`, `register_dlls` |
| 1053 | Group Policy — AD unavailable | L2 | `release_renew_ip`, `flush_dns`, `renew_kerberos` |
| 1058 | Group Policy — registry access denied | L2 | `sfc_scan`, `dism_health` |
| 1085 | Group Policy — driver/service dependency | L2 | `sfc_scan`, `dism_health` |
| 1101 | Event log overload — audit events dropped | L2 | `clear_temp`, `disk_cleanup` |
| 1129 | Group Policy — network not available | L2 | `restart_nic`, `reset_winsock`, `release_renew_ip` |
| 1500 | Group Policy processing aborted | L2 | `sfc_scan`, `dism_health`, `restart_nic` |
| 2004 | Resource exhaustion — out of memory | L3 | `clear_temp`, `disk_cleanup` |
| 2019 | Server nonpaged pool exhaustion | L3 | `disk_cleanup`, `clear_temp`, `sfc_scan` |
| 2021 | Service hung on starting | L2 | `sfc_scan`, `dism_health` |
| 4625 | Failed logon attempt (security) | L2 | `renew_kerberos`, `flush_dns` |
| 5612 | WMI repository integrity check failed | L3 | `repair_wmi`, `sfc_scan` |
| 5719 | NETLOGON — no domain controller | L3 | `release_renew_ip`, `flush_dns`, `reset_winsock` |
| 5722 | NETLOGON — secure channel broken | L3 | `renew_kerberos` |
| 6008 | Unexpected dirty shutdown | L2 | `chkdsk`, `sfc_scan` |
| 6009 | Windows startup (informational) | L1 | *(informational — no fix needed)* |
| 7000 | Service failed to start | L2 | `sfc_scan`, `dism_health`, `restart_spooler` |
| 7001 | Service dependency not running | L2 | `sfc_scan`, `dism_health` |
| 7011 | Service timeout | L2 | `sfc_scan`, `dism_health` |
| 7022 | Service hung on starting | L2 | `sfc_scan`, `dism_health` |
| 7023 | Service terminated with error | L2 | `sfc_scan`, `dism_health`, `register_dlls` |
| 7024 | Service terminated — service-specific error | L2 | `sfc_scan`, `dism_health`, `register_dlls` |
| 7026 | Boot-start driver failed to load | L3 | `sfc_scan`, `dism_health`, `register_dlls` |
| 7030 | Interactive service marked | L2 | `sfc_scan` |
| 7031 | Service terminated unexpectedly | L1 | `restart_spooler`, `sfc_scan`, `register_dlls` |
| 7034 | Service terminated (generic) | L2 | `sfc_scan`, `dism_health` |
| 7045 | New service installed | L2 | *(informational — no fix needed)* |
| 8000 | DNS resolution failure | L1 | `flush_dns`, `release_renew_ip`, `reset_winsock` |
| 8194 | VSS — volume shadow copy failure | L2 | `sfc_scan`, `dism_health` |
| 8198 | Security SPP — activation/license issue | L2 | `sfc_scan`, `dism_health` |
| 8224 | Security SPP — product key validation | L2 | `sfc_scan`, `dism_health` |
| 8229 | Security SPP — license timer | L2 | `sfc_scan`, `dism_health` |
| 10005 | DCOM error | L2 | `sfc_scan`, `dism_health`, `repair_wmi` |
| 10010 | DCOM server registration timeout | L2 | `sfc_scan`, `dism_health`, `repair_wmi` |
| 10016 | DCOM permission error | L2 | `sfc_scan`, `dism_health`, `repair_wmi` |
| 10400 | Network interface state change | L1 | `restart_nic`, `reset_winsock`, `release_renew_ip`, `flush_arp` |
| 11708 | MSI Installer — install failure | L2 | `sfc_scan`, `disk_cleanup`, `clear_temp` |
| 11724 | MSI Installer — removal failure | L2 | `sfc_scan`, `dism_health` |
| 11935 | MSI Installer — configuration error | L2 | `sfc_scan`, `dism_health` |
| 12289 | VSS writer error | L2 | `sfc_scan`, `dism_health` |
| 20001 | Device driver package error | L2 | `sfc_scan`, `dism_health`, `register_dlls` |
| 36871 | Schannel TLS/SSL fatal alert | L2 | `renew_kerberos`, `sfc_scan` |
| 36874 | Schannel TLS handshake failure | L2 | `renew_kerberos`, `sfc_scan`, `reset_winsock` |

---

## How It Works

```
User reports issue → Triage Agent scans Event Logs → RCA Agent (LLM) diagnoses
    ↓
LLM outputs fixCommands with fixId (e.g., "restart_spooler")
    ↓
Rust sanitize_fix_commands() validates fixId against library above
    ↓
If valid → passes to React UI
If hallucinated (e.g., "Get-HardDisk") → stripped → event-fix-map.json lookup → safe fix
```

## Adding New Fixes

1. Add the PowerShell command to `build_rca_system_prompt()` in `src-tauri/src/rca.rs` (KNOWN FIX IDS section)
2. Add the fixId to `valid_fix_ids()` in `src-tauri/src/rca.rs`
3. Map known Event IDs to the fixId in `src-tauri/src/event-fix-map.json`
4. Update this reference document
5. If using Ollama: re-run `ollama create shiroscout-engine -f ./Modelfile`