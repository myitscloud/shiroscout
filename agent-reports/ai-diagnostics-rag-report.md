# ShiroScout AI Diagnostics RAG — Intent Mapping Library Report

**Date**: 2026-06-07
**Branch**: `feature/ai-intent-mapping-rag`
**Backup Tag**: `backup/pre-ai-rag-2026-06-07`
**Status**: REPORT & ANALYSIS ONLY — No code executed

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Complete Command Catalog — BASIC vs ADVANCED](#2-complete-command-catalog)
3. [Intent Mapping Library — Problem Scenarios & User Search Phrases](#3-intent-mapping-library)
4. [Sub-Agent Persona File](#4-sub-agent-persona-file)
5. [`intents.json` Schema Specification](#5-intentsjson-schema-specification)
6. [Hybrid Keyword-Intent Matcher Architecture](#6-hybrid-keyword-intent-matcher-architecture)
7. [Build-Time Dynamic Scanner Design](#7-build-time-dynamic-scanner-design)
8. [Chat Greeting Injection](#8-chat-greeting-injection)
9. [Implementation Roadmap](#9-implementation-roadmap)
10. [Backup & Revert Plan](#10-backup--revert-plan)

---

## 1. Executive Summary

### The Architectural Pivot

This report describes a shift from a **reactive, log-heavy AI diagnostic model** to a **proactive, user-centric intent-mapping system**. Instead of dumping raw Event Viewer logs into an LLM and hoping it finds problems, the AI Chat bot now has a pre-built local knowledge base (RAG) that maps non-technical user symptom descriptions directly to the correct PowerShell remediation button.

### What Problem This Solves

A non-technical user says: *"I can't get to Google.com on my browser."*

**Before** (log-heavy model):
1. Collect 100+ System/Application/Security events
2. Send all to LLM with 200-line system prompt
3. LLM scans for relevant patterns
4. Returns findings that *might* include DNS issues
5. High token usage, slow, misses obvious fixes

**After** (intent-mapping model):
1. User query tokenized and scored against local `intents.json`
2. "can't get to Google on browser" matches 8 phrases including *"why won't Google load on my computer"*
3. Matcher returns: **Flush DNS Cache** (BASIC, confidence 94%)
4. AI Chat responds: "It sounds like your DNS cache may have stale entries. Would you like me to flush the DNS cache? This is instant and won't disconnect you."
5. User confirms → button is clicked → problem resolved
6. Zero token usage for the match, instant response

### Scan Coverage Summary

| Source File | Commands Extracted | Type |
|-------------|-------------------|------|
| `src/features/quick-fixes/quick-fixes.tsx` | 50 buttons across 11 groups | Quick Fix one-click remediation |
| `src-tauri/src/system.rs` `execute_fix()` | 20 mapped fix_ids | Backend fix execution |
| `src-tauri/src/commands.rs` | 25 system-feature commands | Per-page data + actions |
| `src-tauri/src/main.rs` | 15 core commands | PS, RDP, WoL, LLM, Defender, local users |
| `src/features/services/services.tsx` | 4 action buttons | Start/Stop/Restart services |
| `src/features/network/network.tsx` | 4 action buttons | Ping, Port Test, WoL, Trace |
| `src/features/disk/disk.tsx` | 1 action button | SMART check |
| `src/features/windows-update/windows-update.tsx` | 2 action buttons | Check updates, Install pending |
| `src/features/group-policy/group-policy.tsx` | 2 action buttons | GPResult, GPUpdate |
| `src/features/sccm/sccm.tsx` | 6 action buttons | SCCM client triggers |
| **TOTAL** | **~129 commands** | |

### Safety Distribution

| Safety Tier | Count | % of Total |
|-------------|-------|------------|
| BASIC (Tier 1) — View-only, read operations | 32 | 24.8% |
| ADVANCED (Tier 2) — State-changing, reversible | 79 | 61.2% |
| HIGH RISK (Tier 3-4) — Destructive, irreversible | 18 | 14.0% |

---

## 2. Complete Command Catalog — BASIC vs ADVANCED

### 2.1 BASIC — Tier 1 (View-Only & Non-Destructive)

*Read-only operations, cache clears, status displays. Zero risk of data loss or service disruption. Presented immediately with no confirmation gate.*

| # | Button Label | PowerShell Command | Category | Tauri Command | Risk |
|---|-------------|-------------------|----------|---------------|------|
| 1 | Flush DNS Cache | `Clear-DnsClientCache; ipconfig /flushdns` | Network | `execute_fix("flush_dns")` | SAFE |
| 2 | Clear Temp Files | `Remove-Item $env:TEMP\* -Recurse -Force -EA 0` | Cleanup | `execute_fix("clear_temp")` | SAFE |
| 3 | Empty Recycle Bin | `Clear-RecycleBin -Force -EA 0` | Cleanup | `execute_fix("empty_recycle_bin")` | SAFE |
| 4 | Clear Prefetch | `Remove-Item $env:WINDIR\Prefetch\* -Force` | Cleanup | `execute_fix("clear_prefetch")` | SAFE |
| 5 | Check Defender Status | `Get-MpComputerStatus \| Select-Object *` | Security | `run_ps` (read-only) | SAFE |
| 6 | List Quarantined Items | `Get-MpThreat \| Select-Object *` | Security | `run_ps` (read-only) | SAFE |
| 7 | Update Definitions | `Update-MpSignature` | Security | `run_ps` (update only) | SAFE |
| 8 | Enable Real-Time Prot. | `Set-MpPreference -DisableRealtimeMonitoring $false` | Security | `run_ps` | SAFE |
| 9 | List Applied GPOs | `gpresult /r` | Group Policy | `run_ps` (read-only) | SAFE |
| 10 | Rejoin Domain Check | `Test-ComputerSecureChannel -Verbose` | Group Policy | `run_ps` (read-only) | SAFE |
| 11 | GPResult Report | `gpresult /h C:\GPReport.html /f` | Group Policy | `run_ps` (read-only) | SAFE |
| 12 | Sync DC Time | `w32tm /resync /force` | Group Policy | `run_ps` | SAFE |
| 13 | Check Activation | `slmgr /xpr` | Licensing | `run_ps` (read-only) | SAFE |
| 14 | Start CcmExec | `Start-Service CcmExec -Verbose` | SCCM | `start_service` | SAFE |
| 15 | HW Inventory Cycle | `Invoke-WmiMethod ... TriggerSchedule '{000...001}'` | SCCM | `run_ps` | SAFE |
| 16 | SW Inventory Cycle | `Invoke-WmiMethod ... TriggerSchedule '{000...002}'` | SCCM | `run_ps` | SAFE |
| 17 | Machine Policy Retrieval | `Invoke-WmiMethod ... TriggerSchedule '{000...021}'` | SCCM | `run_ps` | SAFE |
| 18 | Software Update Scan | `Invoke-WmiMethod ... TriggerSchedule '{000...113}'` | SCCM | `run_ps` | SAFE |
| 19 | Flush ARP Cache | `arp -d *` | Network | `execute_fix("flush_arp")` | SAFE |
| 20 | DISM CheckHealth | `DISM /Online /Cleanup-Image /CheckHealth` | System Repair | `run_ps` (read-only) | SAFE |
| 21 | Get Dashboard Stats | (CimInstance queries, read-only) | Dashboard | `get_dashboard_stats` | SAFE |
| 22 | Get Dashboard Issues | (Service checks, disk %, Defender age) | Dashboard | `get_dashboard_issues` | SAFE |
| 23 | Get Processes | `Get-Process \| Select-Object *` | Processes | `get_processes` | SAFE |
| 24 | Get Services | `Get-Service \| Select-Object *` | Services | `get_services` | SAFE |
| 25 | Get Drives | `Get-PSDrive -PSProvider FileSystem` | Disk | `get_drives` | SAFE |
| 26 | Get SMART Data | `Get-StorageReliabilityCounter` | Disk | `get_smart_data` | SAFE |
| 27 | Get Network Adapters | `Get-NetAdapter \| Where-Object Status -eq 'Up'` | Network | `get_network_adapters` | SAFE |
| 28 | Get Events | `Get-WinEvent -LogName System,Application,Security` | Event Viewer | `get_events` | SAFE |
| 29 | Get System Info | (CimInstance queries, comprehensive) | System | `get_system_info` | SAFE |
| 30 | Check Workstation Features | (RDP, PSRemoting, SCCM checks) | System | `check_workstation_features` | SAFE |
| 31 | Get Update History | (COM Update Session query) | Windows Update | `get_update_history` | SAFE |
| 32 | Get Installed Software | (Registry uninstall key scan) | Software | `get_installed_software` | SAFE |

### 2.2 ADVANCED — Tier 2 (State-Changing, Reversible)

*State-altering operations, service control, network resets, background scans. Requires user confirmation (Plan→Act gate).*

| # | Button Label | PowerShell Command | Category | Tauri Command | Risk |
|---|-------------|-------------------|----------|---------------|------|
| 1 | Release & Renew IP | `ipconfig /release; sleep 2; ipconfig /renew` | Network | `execute_fix("release_renew_ip")` | CAUTION |
| 2 | Restart NIC | `Get-NetAdapter \| Restart-NetAdapter -Confirm:$false` | Network | `execute_fix("restart_nic")` | CAUTION |
| 3 | Reset Winsock | `netsh winsock reset catalog` | Network | `execute_fix("reset_winsock")` | CAUTION |
| 4 | Reset TCP/IP Stack | `netsh int ip reset C:\TCPReset.log` | Network | `execute_fix("reset_tcpip")` | CAUTION |
| 5 | SFC /scannow | `sfc /scannow` (background) | System Repair | `run_sfc_scannow` | CAUTION |
| 6 | DISM RestoreHealth | `DISM /Online /Cleanup-Image /RestoreHealth` (bg) | System Repair | `run_dism_restore_health` | CAUTION |
| 7 | Reset Windows Update | Stop WU services → clear SoftwareDistribution → start | System Repair | `execute_fix("reset_windows_update")` | CAUTION |
| 8 | Repair WMI | `winmgmt /salvagerepository` | System Repair | `execute_fix("repair_wmi")` | CAUTION |
| 9 | Restart Print Spooler | `Restart-Service Spooler -Force` | Services | `execute_fix("restart_spooler")` | CAUTION |
| 10 | Clear Print Queue | `Get-PrintJob \| Remove-PrintJob; Restart-Service Spooler` | Services | `execute_fix("clear_print_queue")` | CAUTION |
| 11 | Restart DNS Client | `sc.exe stop Dnscache; sc.exe start Dnscache` | Services | `restart_service("Dnscache")` | CAUTION |
| 12 | Restart Windows Update | `Restart-Service wuauserv -Force` | Services | `restart_service("wuauserv")` | CAUTION |
| 13 | Restart BITS | `Restart-Service BITS -Force` | Services | `restart_service("BITS")` | CAUTION |
| 14 | Restart WMI | `Restart-Service winmgmt -Force` | Services | `restart_service("winmgmt")` | CAUTION |
| 15 | Schedule Restart (5m) | `shutdown /r /t 300` | Session Control | `run_ps` | CAUTION |
| 16 | Defender Quick Scan | `Start-MpScan -ScanType QuickScan` (bg) | Security | `run_defender_quick_scan` | CAUTION |
| 17 | Defender Full Scan | `Start-MpScan -ScanType FullScan` (bg) | Security | `run_defender_full_scan` | CAUTION |
| 18 | Set High Performance | `powercfg -setactive 8c5e7fda-...` | Licensing & Power | `run_ps` | CAUTION |
| 19 | Trigger Activation | `slmgr /ato` | Licensing & Power | `run_ps` | CAUTION |
| 20 | Force GPUpdate | `gpupdate /force` | Group Policy | `run_gpupdate` | CAUTION |
| 21 | Restart CcmExec | `Restart-Service CcmExec -Force` | SCCM | `restart_service("CcmExec")` | CAUTION |
| 22 | Renew Kerberos | `klist purge` | System | `execute_fix("renew_kerberos")` | CAUTION |
| 23 | Register DLLs | `Get-ChildItem *.dll \| % { regsvr32 /s $_ }` | System | `execute_fix("register_dlls")` | CAUTION |
| 24 | Reset IE | `RunDll32.exe InetCpl.cpl,ResetIEtoDefaults` | System | `execute_fix("reset_ie")` | CAUTION |
| 25 | Disk Cleanup (C:) | `cleanmgr /d C: /sageset:65535 /sagerun:65535` | Cleanup | `execute_fix("disk_cleanup")` | CAUTION |
| 26 | Kill Process | `Stop-Process -Id {pid} -Force` | Processes | `kill_process` | CAUTION |
| 27 | Start Service | `Start-Service {name} -Verbose` | Services | `start_service` | CAUTION |
| 28 | Stop Service | `Stop-Service {name} -Force` | Services | `stop_service` | CAUTION |
| 29 | Restart Service | `Restart-Service {name} -Force` | Services | `restart_service` | CAUTION |
| 30 | Enable Local User | `Enable-LocalUser {name}` | Local Users | `enable_local_user` | CAUTION |
| 31 | Disable Local User | `Disable-LocalUser {name}` | Local Users | `disable_local_user` | CAUTION |
| 32 | Reset Local User Password | `Set-LocalUser -Password` | Local Users | `reset_local_user_password` | CAUTION |
| 33 | Send WoL | `Send-WakeOnLanPacket` | Remote Tools | `send_wol` | CAUTION |
| 34 | Launch RDP | `mstsc /v:{host}` | Remote Tools | `launch_rdp` | CAUTION |
| 35 | Power Diagnostics | `powercfg /energy /output C:\PowerReport.html` (bg) | Licensing & Power | `run_energy_report` | CAUTION |
| 36 | Run App Diag PS | (Collects app + sys logs + net info) | Advanced | `run_app_diag_ps` | CAUTION |

### 2.3 HIGH RISK — Tier 3-4 (Destructive / Irreversible / System-Critical)

*Data destruction, firewall changes, boot configuration, domain trust repair. Double-confirm + mandatory reboot warning.*

| # | Button Label | PowerShell Command | Category | Tauri Command | Risk |
|---|-------------|-------------------|----------|---------------|------|
| 1 | CHKDSK C: (schedule) | `echo Y \| chkdsk C: /f /r /x` | Disk | `run_ps` | HIGH RISK |
| 2 | Clear Event Logs | `wevtutil cl System; wevtutil cl Application; wevtutil cl Security` | Logs | `run_ps` | HIGH RISK |
| 3 | Reset Firewall Rules | `netsh advfirewall reset` | Network | `run_ps` | HIGH RISK |
| 4 | Disable Firewall (All) | `netsh advfirewall set allprofiles state off` | Network | `run_ps` | HIGH RISK |
| 5 | Disable Defender Real-Time | `Set-MpPreference -DisableRealtimeMonitoring $true` | Security | `run_ps` | HIGH RISK |
| 6 | Rebuild BCD | `bootrec /rebuildbcd` | System | `run_ps` | HIGH RISK |
| 7 | Repair Domain Trust | `Test-ComputerSecureChannel -Repair -Credential (Get-Credential)` | Group Policy | `run_ps` | HIGH RISK |
| 8 | Collect & Analyze Logs | (System-wide log collection → LLM analysis) | AI Diagnostics | `collect_diagnostic_events` | HIGH RISK |

---

## 3. Intent Mapping Library — Problem Scenarios & User Search Phrases

*Full analysis for every button in the Quick Fixes catalog. Each entry includes: problem scenarios with symptoms, top 5 non-technical user search phrases, and relevant Windows Event IDs for targeted log collection.*

### 3.1 CLEANUP Group

---

#### Flush DNS Cache
- **Command**: `Clear-DnsClientCache; ipconfig /flushdns`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Stale or poisoned DNS resolver cache entries causing name resolution failures
  - **Symptoms**: Browser shows "DNS_PROBE_FINISHED" errors, some websites load while others don't, "server DNS address could not be found", internet works in other apps but not browser, recently changed DNS settings not taking effect
  - **Why It Works**: Flushes the local DNS resolver cache, forcing fresh lookups from configured DNS servers
  - **Preconditions**: Internet connectivity exists (ping 8.8.8.8 works)
  - **Post-conditions**: DNS cache cleared; next site visit performs fresh DNS lookup
- **Top 5 User Search Phrases**:
  1. "why won't Google load on my computer"
  2. "internet works but some websites won't open"
  3. "browser says dns probe finished error"
  4. "website shows old content won't refresh"
  5. "how to fix dns errors on windows laptop"
- **Relevant Event IDs**: 1014 (DNS client timeout), 1015, 1016
- **Keywords**: `dns`, `cache`, `flush`, `website`, `browser`, `google`, `loading`, `not found`, `name resolution`

---

#### Clear Temp Files
- **Command**: `Remove-Item $env:TEMP\* -Recurse -Force -ErrorAction SilentlyContinue; Remove-Item $env:WINDIR\Temp\* -Recurse -Force -ErrorAction SilentlyContinue`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Accumulated temporary files consuming disk space and causing application conflicts
  - **Symptoms**: "Low disk space" warnings, applications running slower than usual, installer fails with "not enough space", programs crash with temp file errors, Windows updates fail with disk space errors
  - **Why It Works**: Frees gigabytes of stale temp files that apps and Windows left behind
  - **Preconditions**: No running installers or updates in progress
  - **Post-conditions**: %TEMP% and Windows\Temp directories emptied (locked files skipped)
- **Top 5 User Search Phrases**:
  1. "why is my C drive almost full"
  2. "how to free up disk space on windows"
  3. "computer says running out of storage"
  4. "can't install program says not enough space"
  5. "clear junk files from my PC"
- **Relevant Event IDs**: 2012 (disk space), 6008 (unexpected shutdown)
- **Keywords**: `temp`, `files`, `disk`, `space`, `full`, `cleanup`, `storage`, `junk`, `c drive`

---

#### Empty Recycle Bin
- **Command**: `Clear-RecycleBin -Force -ErrorAction SilentlyContinue`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Recycle Bin consuming significant disk space with deleted files still recoverable
  - **Symptoms**: Recycle Bin shows large file count, disk space not reclaimed after deleting many files, "Recycle Bin is corrupted" error, cannot delete items from desktop, system restore showing low free space
  - **Why It Works**: Permanently deletes all Recycle Bin contents, reclaiming the disk space they occupied
  - **Preconditions**: No files in Recycle Bin that may need restoration
  - **Post-conditions**: Recycle Bin emptied; space reclaimed; items cannot be recovered
- **Top 5 User Search Phrases**:
  1. "how to empty recycle bin that's stuck"
  2. "deleted files still taking up space"
  3. "recycle bin won't empty says in use"
  4. "free up space by emptying trash permanently"
  5. "why is recycle bin so big on my computer"
- **Relevant Event IDs**: None (filesystem operation)
- **Keywords**: `recycle`, `bin`, `empty`, `trash`, `delete`, `space`, `files`

---

#### Clear Prefetch
- **Command**: `Remove-Item $env:WINDIR\Prefetch\* -Recurse -Force -Confirm:$false -ErrorAction SilentlyContinue`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Stale prefetch files causing slow application launches or corrupted launch behavior
  - **Symptoms**: Programs take unusually long to open, application launches hang or crash immediately, same program worked fine yesterday but not today, disk activity spike when opening programs, Task Manager shows high disk usage during launches
  - **Why It Works**: Removes stale prefetch cache so Windows rebuilds fresh launch data for applications
  - **Preconditions**: Applications are closed
  - **Post-conditions**: First app launches after will be slightly slower as prefetch rebuilds
- **Top 5 User Search Phrases**:
  1. "programs take forever to open on my PC"
  2. "why did my apps suddenly stop opening"
  3. "how to speed up slow program startup windows"
  4. "computer freezes when I open any application"
  5. "my programs keep crashing when I try to open them"
- **Relevant Event IDs**: 1000 (application crash), 1002 (application hang)
- **Keywords**: `prefetch`, `slow`, `opening`, `launch`, `programs`, `apps`, `startup`, `freeze`

---

#### Disk Cleanup (C:)
- **Command**: `cleanmgr /d C: /sageset:65535 | Out-Null; cleanmgr /d C: /sagerun:65535`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Accumulated Windows Update leftovers, thumbnails, and temporary system files consuming disk space
  - **Symptoms**: Low disk space on C:, Windows Update fails with space errors, system restore points failing, Photos app generating huge thumbnail cache, can't create new files on desktop
  - **Why It Works**: Runs built-in Windows Disk Cleanup with all categories selected, including Windows Update cleanup and delivery optimization files
  - **Preconditions**: No pending Windows Updates requiring restart
  - **Post-conditions**: Multiple GB freed from update leftovers, thumbnails, error reports, and temp files
- **Top 5 User Search Phrases**:
  1. "my C drive keeps filling up for no reason"
  2. "how to clean up windows update files taking space"
  3. "windows disk cleanup tool not working"
  4. "free up gigabytes of space windows 11"
  5. "my computer says disk almost full what do i delete"
- **Relevant Event IDs**: 2012
- **Keywords**: `disk`, `cleanup`, `C drive`, `full`, `space`, `windows update`, `leftovers`, `cleanmgr`

---

### 3.2 NETWORK Group

---

#### Release & Renew IP
- **Command**: `ipconfig /release; Start-Sleep -Seconds 2; ipconfig /renew`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Stale DHCP lease causing IP conflict or incorrect network configuration
  - **Symptoms**: "Unidentified network" or "No Internet access", yellow triangle on network icon, IP address starts with 169.254.x.x (APIPA), "IP address conflict" error, can't connect after moving between networks
  - **Why It Works**: Drops current DHCP lease and requests fresh IP from router, resolving conflicts and stale configurations
  - **Preconditions**: Router/DHCP server is operational
  - **Post-conditions**: New IP address assigned; brief (~5s) connectivity drop during renewal
- **Top 5 User Search Phrases**:
  1. "wifi says no internet secured but it is connected"
  2. "how to fix unidentified network on windows"
  3. "my IP address is wrong and I can't get online"
  4. "router won't give my computer an internet connection"
  5. "yellow triangle on network icon no internet"
- **Relevant Event IDs**: 4199 (TCP/IP), 1000 (network profile), 1014 (DNS)
- **Keywords**: `IP`, `release`, `renew`, `DHCP`, `network`, `internet`, `yellow`, `triangle`, `unidentified`, `169.254`

---

#### Flush ARP Cache
- **Command**: `arp -d *`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Stale ARP entries mapping wrong MAC addresses to IP addresses on the local network
  - **Symptoms**: Can ping the internet but not local devices, network printer unreachable, file shares stop working, other computers on network show as offline, new device replaced old but old IP still not working
  - **Why It Works**: Clears the ARP table, forcing fresh MAC-to-IP address resolution on next communication
  - **Preconditions**: Local network is operational
  - **Post-conditions**: ARP cache cleared; no connectivity disruption
- **Top 5 User Search Phrases**:
  1. "can't connect to my network printer anymore"
  2. "other computers on my network not showing up"
  3. "I can get online but can't access shared folders"
  4. "why can I reach the internet but not my other PC"
  5. "network devices disappeared from my computer"
- **Relevant Event IDs**: None (low-level operation)
- **Keywords**: `ARP`, `cache`, `local`, `network`, `printer`, `shares`, `devices`, `not found`

---

#### Restart NIC
- **Command**: `Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | Restart-NetAdapter -Confirm:$false`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Network adapter driver in a hung or inconsistent state causing connectivity failures
  - **Symptoms**: Network icon shows connected but nothing loads, adapter status flickers between connected/disconnected, speed stuck at 10Mbps when should be 1Gbps, WiFi shows available but won't connect, ethernet says "cable unplugged" but it's plugged in
  - **Why It Works**: Disables then re-enables the network adapter, resetting the driver stack
  - **Preconditions**: Physical connection is intact (cable plugged / WiFi in range)
  - **Post-conditions**: Brief 2-5 second connectivity drop; adapter restarts fresh
- **Top 5 User Search Phrases**:
  1. "network cable unplugged but it's plugged in"
  2. "wifi connected but nothing loads on my computer"
  3. "my internet keeps disconnecting every few minutes"
  4. "how to reset network card without restarting PC"
  5. "ethernet says connected but no internet access"
- **Relevant Event IDs**: 27 (link up/down), 10400 (NDIS)
- **Keywords**: `NIC`, `adapter`, `restart`, `network`, `disconnect`, `cable`, `wifi`, `ethernet`, `driver`

---

#### Reset Winsock
- **Command**: `netsh winsock reset catalog`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Corrupted Winsock catalog (socket-level TCP/IP configuration) causing applications to fail network communication
  - **Symptoms**: Browser says "ERR_SOCKET_NOT_CONNECTED", email client won't send/receive, VPN client fails to establish tunnel, specific apps have network access but others don't, Windows Store apps say "no internet" while browser works
  - **Why It Works**: Resets the Winsock catalog to factory default, clearing corrupted LSP (Layered Service Provider) entries
  - **Preconditions**: Other network fixes (flush DNS, renew IP) have been tried first
  - **Post-conditions**: Requires reboot to take effect; network-capable apps may need reconfiguration if they installed custom LSPs
- **Top 5 User Search Phrases**:
  1. "some apps work online but others don't"
  2. "browser won't connect but other programs can"
  3. "how to fix socket error on windows"
  4. "my VPN stopped working after windows update"
  5. "can't send emails but I can browse the internet"
- **Relevant Event IDs**: 1014, 36871 (Schannel), 36874 (TLS)
- **Keywords**: `winsock`, `reset`, `socket`, `apps`, `browser`, `connection`, `email`, `VPN`, `some work some don't`

---

#### Reset TCP/IP Stack
- **Command**: `netsh int ip reset C:\TCPReset.log`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Deep TCP/IP stack corruption affecting all IP-level network operations
  - **Symptoms**: "Default gateway is not available" error repeatedly, can't get IP address at all (stuck on "Identifying..."), ping fails to everything including router, Network Troubleshooter can't fix the problem, after virus removal network completely broken
  - **Why It Works**: Fully resets TCP/IP stack and routing tables, rewriting registry keys for IP configuration
  - **Preconditions**: Winsock reset has been tried first; this is the deeper fix
  - **Post-conditions**: Requires reboot; static IP configurations will need to be re-entered
- **Top 5 User Search Phrases**:
  1. "default gateway not available keeps happening"
  2. "network stuck on identifying forever"
  3. "after removing virus my internet is completely gone"
  4. "can't ping anything not even my router"
  5. "windows network troubleshooter didn't fix anything"
- **Relevant Event IDs**: 4199, 4201, 4226 (TCP/IP), 1000 (network profile)
- **Keywords**: `TCP/IP`, `stack`, `reset`, `gateway`, `not available`, `identifying`, `ping`, `broken`, `virus`

---

### 3.3 SYSTEM REPAIR Group

---

#### DISM CheckHealth
- **Command**: `DISM /Online /Cleanup-Image /CheckHealth`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Windows component store corruption detected via component health checks
  - **Symptoms**: SFC /scannow reports unfixable corruption, Windows Features won't install/uninstall, Windows Update fails repeatedly with cryptic errors, system file checker keeps finding errors after repair attempts
  - **Why It Works**: Read-only scan that detects whether the component store has corruption flags — no changes made
  - **Preconditions**: DISM tool availability (present in all Windows 10/11 builds)
  - **Post-conditions**: Reports whether corruption exists; if yes, RestoreHealth is the next step
- **Top 5 User Search Phrases**:
  1. "windows system file checker found errors it can't fix"
  2. "how to check if windows files are corrupted"
  3. "sfc scannow says found corrupt files but couldn't fix"
  4. "windows features won't install keep failing"
  5. "system file checker keeps finding same errors over and over"
- **Relevant Event IDs**: 1001 (WER), 1000 (application error)
- **Keywords**: `DISM`, `CheckHealth`, `corruption`, `sfc`, `scannow`, `unfixable`, `component`, `store`

---

#### SFC /scannow
- **Command**: `sfc /scannow` (background via `run_sfc_scannow`)
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Protected Windows system files are corrupted, replaced, or missing
  - **Symptoms**: Blue screen errors, Windows Explorer crashes repeatedly, Control Panel items won't open, "This app can't run on your PC" for built-in tools, DLL errors on startup
  - **Why It Works**: Scans all protected system files and replaces corrupted versions from local component cache
  - **Preconditions**: DISM CheckHealth has been run first to verify component store health
  - **Post-conditions**: Corrupted system files restored; may require reboot if files were in use
- **Top 5 User Search Phrases**:
  1. "my computer keeps getting blue screen errors"
  2. "windows explorer keeps crashing and restarting"
  3. "how to fix corrupted windows system files"
  4. "DLL errors when I start my computer"
  5. "some windows settings pages won't open"
- **Relevant Event IDs**: 41 (kernel power), 1001 (WER/BSoD), 1000 (application error)
- **Keywords**: `SFC`, `scannow`, `system`, `files`, `corrupted`, `blue`, `screen`, `BSOD`, `explorer`, `crashing`, `DLL`

---

#### DISM RestoreHealth
- **Command**: `DISM /Online /Cleanup-Image /RestoreHealth` (background via `run_dism_restore_health`)
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Component store itself is corrupted, so SFC can't repair system files using local cache
  - **Symptoms**: SFC reports "Windows Resource Protection found corrupt files but was unable to fix some of them", DISM CheckHealth reports component store is repairable, Windows Updates fail with 0x80070002 or 0x800f081f, can't install .NET Framework or optional features
  - **Why It Works**: Downloads clean versions of corrupted components from Windows Update and repairs the local component store
  - **Preconditions**: Internet access; Windows Update functioning (at least for component download)
  - **Post-conditions**: Component store repaired; follow-up with SFC /scannow recommended
- **Top 5 User Search Phrases**:
  1. "sfc found corrupt files but couldn't fix them"
  2. "windows update keeps failing error code 0x800f081f"
  3. "how to repair windows without reinstalling"
  4. "can't install any windows updates they all fail"
  5. "dism says component store is corrupted"
- **Relevant Event IDs**: 1001 (WER), 20 (Windows Update), 31 (WU failure)
- **Keywords**: `DISM`, `RestoreHealth`, `component`, `store`, `unfixable`, `sfc`, `scannow`, `windows update`, `failing`

---

#### Reset Windows Update
- **Command**: `Stop-Service wuauserv,bits,cryptsvc -Force; Remove-Item $env:WINDIR\SoftwareDistribution\* -Recurse -Force -EA 0; Start-Service wuauserv,bits,cryptsvc`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Corrupted or stuck Windows Update download cache causing update failures
  - **Symptoms**: Updates stuck at "Downloading 0%" or "Pending install" for days, update history shows repeated failures, Windows Update page hangs or shows spinning circle forever, "Something went wrong" in Windows Update, updates install then roll back on restart
  - **Why It Works**: Stops WU services, clears the SoftwareDistribution cache (pending downloads and install states), then restarts services fresh
  - **Preconditions**: No active update installation in progress
  - **Post-conditions**: Windows Update cache cleared; all pending downloads restarted; update history preserved
- **Top 5 User Search Phrases**:
  1. "windows update stuck downloading forever"
  2. "updates keep failing and rolling back"
  3. "how to fix windows update not working"
  4. "windows update says something went wrong try again"
  5. "can't install the latest windows update"
- **Relevant Event IDs**: 20, 25, 31, 34, 35 (Windows Update), 1000 (WU crash)
- **Keywords**: `windows`, `update`, `stuck`, `downloading`, `failing`, `SoftwareDistribution`, `cache`, `reset`, `rolling back`

---

### 3.4 SERVICES Group

---

#### Restart Print Spooler
- **Command**: `Restart-Service Spooler -Force`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Print Spooler service hung or crashed, causing all printer operations to fail
  - **Symptoms**: "Printer is offline" when it's powered on and connected, print jobs stuck in queue saying "printing" but nothing happens, can't cancel or delete print jobs, "Print Spooler service is not running" error, adding a printer hangs forever
  - **Why It Works**: Stops and restarts the Print Spooler service, clearing stuck print jobs and resetting the spooler state
  - **Preconditions**: Printer is powered on and connected
  - **Post-conditions**: Print Spooler restarted; stuck jobs cleared; printing should resume
- **Top 5 User Search Phrases**:
  1. "my printer says printing but nothing comes out"
  2. "how to clear stuck print jobs on windows"
  3. "printer is offline but it's turned on and connected"
  4. "can't delete a print job that's stuck forever"
  5. "print spooler keeps stopping on my computer"
- **Relevant Event IDs**: 3 (service stopped), 7031, 7034 (service control)
- **Keywords**: `printer`, `spooler`, `stuck`, `queue`, `printing`, `offline`, `delete`, `job`, `cancel`

---

#### Clear Print Queue
- **Command**: `Get-PrintJob -PrinterName * | Remove-PrintJob; Restart-Service Spooler -Force`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Corrupted print jobs stuck in queue preventing all new print jobs
  - **Symptoms**: Specific document stuck and blocks everything behind it, print queue shows "Error - Printing" for one job, can't delete individual print jobs from the queue window, printer appears to be constantly processing but never prints, new prints sent to printer never appear in queue
  - **Why It Works**: Removes ALL print jobs from all printers, then restarts spooler for a clean state
  - **Preconditions**: Print Spooler restart alone didn't fix the issue
  - **Post-conditions**: All print queues emptied; spooler restarted; lost jobs need to be re-sent
- **Top 5 User Search Phrases**:
  1. "one document stuck in printer queue blocking everything"
  2. "how to force clear all print jobs at once"
  3. "print queue says error printing and won't cancel"
  4. "can't remove print jobs even as administrator"
  5. "printer was working now all jobs just sit there"
- **Relevant Event IDs**: 3, 372 (print spooler), 7031, 7034
- **Keywords**: `print`, `queue`, `clear`, `stuck`, `job`, `spooler`, `cancel`, `delete`, `blocking`

---

#### Restart DNS Client
- **Command**: `sc.exe stop Dnscache; sc.exe start Dnscache`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: DNS Client service (Dnscache) hung or not responding, causing persistent name resolution failures
  - **Symptoms**: Flushing DNS alone doesn't fix the problem, intermittent "server DNS address could not be found" errors, DNS queries hang for 30+ seconds before timing out, nslookup works but browser fails, DNS Client service shows as "Stopping" indefinitely
  - **Why It Works**: Restarts the Dnscache service and flushes DNS cache as a side effect
  - **Preconditions**: Flush DNS Cache has been tried first
  - **Post-conditions**: DNS Client service restarted; all cached entries flushed
- **Top 5 User Search Phrases**:
  1. "websites keep saying server dns address not found"
  2. "flushing dns didn't fix my internet problem"
  3. "browser keeps timing out but internet is connected"
  4. "some websites load some don't on every browser"
  5. "dns problems keep coming back after fixing"
- **Relevant Event IDs**: 1014, 1015, 1016, 7031, 7034
- **Keywords**: `DNS`, `client`, `service`, `restart`, `flush`, `name`, `resolution`, `intermittent`, `recurring`

---

#### Restart Windows Update Service
- **Command**: `Restart-Service wuauserv -Force`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Windows Update service hung, preventing manual update checks without clearing cache
  - **Symptoms**: "Check for updates" button does nothing, Windows Update page shows spinning circle indefinitely, updates found but won't start downloading, WU service consuming high CPU while doing nothing, Windows Update Settings page crashes
  - **Why It Works**: Stops and restarts the wuauserv service without touching cached download files
  - **Preconditions**: No active update download/install in progress
  - **Post-conditions**: Windows Update service restarted; existing update cache preserved
- **Top 5 User Search Phrases**:
  1. "check for updates button does nothing"
  2. "windows update spinning circle forever"
  3. "windows update settings page won't open"
  4. "how to restart windows update service"
  5. "updates found but won't download"
- **Relevant Event IDs**: 7031, 7034 (service control), 20, 25 (Windows Update)
- **Keywords**: `windows`, `update`, `service`, `restart`, `stuck`, `spinning`, `check`, `download`

---

#### Restart BITS
- **Command**: `Restart-Service BITS -Force`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Background Intelligent Transfer Service (BITS) hung, preventing background downloads
  - **Symptoms**: Windows Update stuck at 0% downloading, Store app downloads stuck at pending, Defender definition updates not downloading, large file transfers stalling in background apps, BITS service consuming resources without progress
  - **Why It Works**: Restarts BITS, which manages all background download queues for Windows
  - **Preconditions**: Windows Update service has been checked first
  - **Post-conditions**: BITS restarted; active download queues may need to be re-initiated
- **Top 5 User Search Phrases**:
  1. "windows update stuck at 0 percent downloading"
  2. "microsoft store apps won't download stuck pending"
  3. "defender updates not downloading"
  4. "background downloads keep stopping"
  5. "windows update downloading but never finishes"
- **Relevant Event IDs**: 7031, 7034, 59 (BITS), 60 (BITS)
- **Keywords**: `BITS`, `download`, `background`, `stuck`, `0%`, `pending`, `store`, `defender`

---

#### Restart WMI
- **Command**: `Restart-Service winmgmt -Force`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Windows Management Instrumentation (WMI) repository corrupted or hung
  - **Symptoms**: SCCM client shows errors, System Information (msinfo32) hangs, PowerShell WMI/CIM queries fail, monitoring agents report errors, event log shows WMI errors (ID 10), disk management console freezes
  - **Why It Works**: Restarts the WMI service; may briefly disrupt dependent services
  - **Preconditions**: Repair WMI (`winmgmt /salvagerepository`) has been tried first
  - **Post-conditions**: WMI restarted; SCCM and monitoring agents may briefly disconnect
- **Top 5 User Search Phrases**:
  1. "system information tool hangs when I open it"
  2. "sccm software center shows errors"
  3. "powershell commands keep failing with wmi errors"
  4. "how to restart wmi service windows"
  5. "event viewer showing wmi errors"
- **Relevant Event IDs**: 10 (WMI), 5612, 5630, 7031, 7034
- **Keywords**: `WMI`, `winmgmt`, `service`, `restart`, `SCCM`, `monitoring`, `queries`, `failing`, `errors`

---

### 3.5 SESSION CONTROL Group

---

#### Schedule Restart (5m)
- **Command**: `shutdown /r /t 300 /c "ShiroScout scheduled restart"`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: System needs a reboot to apply pending changes but user needs time to save work
  - **Symptoms**: "Restart required" prompt from Windows Update, applications showing "restart to complete installation", system running slowly after days of uptime, memory leaks causing degraded performance, changes to environment variables require restart
  - **Why It Works**: Sends a 5-minute countdown restart with a dialog box warning all active users
  - **Preconditions**: User has been warned about the restart
  - **Post-conditions**: 5-minute countdown begins; can be cancelled with `shutdown /a`
- **Top 5 User Search Phrases**:
  1. "how to schedule a restart on windows"
  2. "computer needs restart but I'm working"
  3. "windows wants me to restart for updates"
  4. "my PC has been on for a week and is slow"
  5. "can I delay the restart after updates install"
- **Relevant Event IDs**: 1074 (user-initiated shutdown), 6006 (clean shutdown), 6008 (unexpected)
- **Keywords**: `restart`, `schedule`, `reboot`, `shutdown`, `5 minutes`, `countdown`, `updates`

---

### 3.6 SECURITY & DEFENDER Group

---

#### Check Defender Status
- **Command**: `Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureLastUpdated | Format-List`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Uncertain whether Windows Defender is functioning and current
  - **Symptoms**: Security Center shows "Unknown" for virus protection, recent malware scare makes user want to verify protection, system tray shows warning about antivirus, Defender icon missing from taskbar, IT policy requires verification of AV status
  - **Why It Works**: Displays AV enabled state, real-time protection status, and signature age — read-only
  - **Preconditions**: Windows Defender is the active AV
  - **Post-conditions**: Status displayed; no changes made
- **Top 5 User Search Phrases**:
  1. "is my antivirus actually working"
  2. "how to check if windows defender is on"
  3. "security center says virus protection unknown"
  4. "why is there a red X on my defender icon"
  5. "how do I know if my computer is protected"
- **Relevant Event IDs**: 1000, 5001 (Defender), 3002, 5008
- **Keywords**: `defender`, `status`, `antivirus`, `enabled`, `protection`, `check`, `verify`, `secure`

---

#### List Quarantined Items
- **Command**: `Get-MpThreat | Select-Object ThreatName,SeverityID,Status | Format-Table`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Need to review what threats Defender has detected and isolated
  - **Symptoms**: Defender found a threat and user wants to know what it was, multiple threats detected and quarantined, unsure if a detected item is a false positive, threat history needs review for compliance audit
  - **Why It Works**: Displays all threats currently in Defender quarantine with severity levels
  - **Preconditions**: Defender has detected and quarantined threats
  - **Post-conditions**: Quarantine list displayed; no items removed or restored
- **Top 5 User Search Phrases**:
  1. "what did windows defender find on my computer"
  2. "how to see quarantined viruses in defender"
  3. "defender said it found a threat what was it"
  4. "is the thing defender quarantined a real virus"
  5. "how to check what defender removed from my PC"
- **Relevant Event IDs**: 1006, 1007, 1008 (Defender detection), 1116, 1118, 1119
- **Keywords**: `defender`, `quarantine`, `threats`, `virus`, `detected`, `found`, `list`, `history`

---

#### Update Definitions
- **Command**: `Update-MpSignature`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Defender signatures are out of date, potentially missing new threats
  - **Symptoms**: "Virus definitions out of date" warning, Defender last updated days/weeks ago, manually triggered update to ensure latest protection, preparing for offline scan, preparing system before connecting to untrusted network
  - **Why It Works**: Downloads and installs the latest virus and threat definitions from Microsoft Update
  - **Preconditions**: Internet connectivity
  - **Post-conditions**: Defender definitions updated to latest available version
- **Top 5 User Search Phrases**:
  1. "how to update windows defender manually"
  2. "virus definitions are out of date on my PC"
  3. "defender won't update automatically"
  4. "how to make sure my antivirus is up to date"
  5. "security intelligence update for windows defender"
- **Relevant Event IDs**: 2000, 2001, 2002, 2003 (Defender signature update)
- **Keywords**: `defender`, `definitions`, `update`, `signatures`, `virus`, `outdated`, `security`, `intelligence`

---

#### Enable Real-Time Protection
- **Command**: `Set-MpPreference -DisableRealtimeMonitoring $false`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Real-time protection was disabled (possibly by another AV installation or group policy) and needs to be re-enabled
  - **Symptoms**: "Real-time protection is off" notification, Security Center shows red warning, defender icon has red X, another AV was uninstalled but Defender didn't reactivate, group policy may have disabled real-time monitoring
  - **Why It Works**: Re-enables Defender's real-time scanning engine
  - **Preconditions**: No other active AV conflicting; Defender not disabled by group policy
  - **Post-conditions**: Real-time protection re-enabled; active threat monitoring resumes
- **Top 5 User Search Phrases**:
  1. "how to turn on real time protection in defender"
  2. "windows defender real time protection is off"
  3. "antivirus turned off and won't turn back on"
  4. "security center says virus protection disabled"
  5. "defender stopped working after I uninstalled another antivirus"
- **Relevant Event IDs**: 5001 (Defender config change), 5007 (platform update)
- **Keywords**: `defender`, `real-time`, `protection`, `enable`, `turn on`, `disabled`, `off`, `red X`

---

#### Defender Quick Scan
- **Command**: `Start-MpScan -ScanType QuickScan` (background via `run_defender_quick_scan`)
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Suspected malware infection but need fast scan of critical areas
  - **Symptoms**: Computer acting strangely (pop-ups, slow, new toolbars), suspicious file was downloaded, redirected browser searches, unknown processes in Task Manager, user clicked on suspicious email attachment
  - **Why It Works**: Scans startup items, running processes, registry run keys, and system directories
  - **Preconditions**: Defender definitions are up to date
  - **Post-conditions**: Quick scan completed in 1-5 minutes; results viewable in Windows Security
- **Top 5 User Search Phrases**:
  1. "how to scan my computer for viruses fast"
  2. "my computer is acting weird pop ups everywhere"
  3. "I think I downloaded a virus what do I do"
  4. "browser keeps redirecting me to weird sites"
  5. "quick virus scan windows defender"
- **Relevant Event IDs**: 1000, 1001, 1006, 1007, 1008 (Defender detection)
- **Keywords**: `defender`, `quick`, `scan`, `virus`, `malware`, `popups`, `suspicious`, `redirect`, `weird`

---

#### Defender Full Scan
- **Command**: `Start-MpScan -ScanType FullScan` (background via `run_defender_full_scan`)
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Deep malware infection suspected that Quick Scan may have missed
  - **Symptoms**: Quick Scan found nothing but computer still acting compromised, ransomware encryption detected, files disappearing or being corrupted, camera/microphone lights come on unexpectedly, persistent malware that keeps coming back after removal
  - **Why It Works**: Deep scan of every accessible file on all drives, including archives and packed executables
  - **Preconditions**: Quick Scan has been run first; system can run 30-90+ minutes
  - **Post-conditions**: Full scan runs in background 30-90+ minutes; results in Windows Security
- **Top 5 User Search Phrases**:
  1. "deep scan my entire computer for viruses"
  2. "quick scan found nothing but my PC is still infected"
  3. "I think I have ransomware what should I scan"
  4. "why is my computer still slow after virus scan"
  5. "full system virus scan windows defender"
- **Relevant Event IDs**: 1000, 1001, 1006, 1007, 1008, 1116, 1118, 1119
- **Keywords**: `defender`, `full`, `scan`, `deep`, `ransomware`, `virus`, `malware`, `infected`, `persistent`

---

### 3.7 LICENSING & POWER Group

---

#### Check Activation
- **Command**: `slmgr /xpr`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Uncertainty about Windows license activation status
  - **Symptoms**: "Activate Windows" watermark on desktop, Windows activation expired warning, recently changed hardware triggering reactivation, moved from KMS to MAK activation, personalization settings grayed out
  - **Why It Works**: Displays current activation status and expiration date in a dialog — read-only
  - **Preconditions**: None
  - **Post-conditions**: Activation status displayed; no changes made
- **Top 5 User Search Phrases**:
  1. "how to check if windows is activated"
  2. "activate windows watermark won't go away"
  3. "is my windows license about to expire"
  4. "windows says I need to activate again"
  5. "why can't I change my desktop background"
- **Relevant Event IDs**: 8198 (security-spp), 8200, 8208 (licensing)
- **Keywords**: `activation`, `license`, `windows`, `activate`, `watermark`, `expired`, `key`, `product key`

---

#### Power Diagnostics
- **Command**: `powercfg /energy /output C:\PowerReport.html` (background via `run_energy_report`)
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Laptop battery drains unusually fast or system not entering sleep properly
  - **Symptoms**: Battery lasts only 1 hour when it should last 4+, laptop gets hot even when idle, computer won't go to sleep when lid closed, wakes from sleep randomly at night, fans running constantly on battery power
  - **Why It Works**: Runs a 60-second power trace analyzing CPU states, device power policies, and sleep transitions
  - **Preconditions**: Laptop is on battery power (for accurate trace)
  - **Post-conditions**: HTML report generated at C:\PowerReport.html
- **Top 5 User Search Phrases**:
  1. "why does my laptop battery die so fast"
  2. "how to check what is draining my battery"
  3. "laptop gets really hot even when not doing anything"
  4. "computer wakes up from sleep by itself"
  5. "battery life suddenly got worse after update"
- **Relevant Event IDs**: 1 (power troubleshooter), 41 (kernel power), 42 (sleep)
- **Keywords**: `battery`, `power`, `diagnostics`, `drain`, `sleep`, `wake`, `hot`, `laptop`, `energy`

---

#### Set High Performance
- **Command**: `powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Power saving features throttling performance when maximum speed is needed
  - **Symptoms**: Computer feels sluggish during gaming or video editing, CPU stuck at low clock speed, applications render slowly, file transfers take longer than expected, benchmarking scores lower than expected
  - **Why It Works**: Activates High Performance power plan, disabling CPU throttling and aggressive power saving
  - **Preconditions**: System is plugged in (for laptops)
  - **Post-conditions**: High Performance plan active; CPU runs at full speed; reduced battery life on laptops
- **Top 5 User Search Phrases**:
  1. "how to make my computer run faster"
  2. "computer is slow even when plugged in"
  3. "games are laggy on my gaming laptop"
  4. "why is my CPU speed stuck low"
  5. "how to turn off power saving mode"
- **Relevant Event IDs**: None
- **Keywords**: `high`, `performance`, `power`, `plan`, `speed`, `slow`, `throttling`, `CPU`, `gaming`

---

#### Trigger Activation
- **Command**: `slmgr /ato`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Windows needs to contact Microsoft activation servers to validate or re-activate license
  - **Symptoms**: Windows shows as not activated despite valid key, activation troubleshooting suggests online activation, hardware change triggered deactivation, KMS client can't reach KMS server, moved from OEM to retail license
  - **Why It Works**: Contacts Microsoft activation servers to activate or re-activate
  - **Preconditions**: Internet connectivity; valid product key installed
  - **Post-conditions**: Windows activation state may change; activation servers contacted
- **Top 5 User Search Phrases**:
  1. "how to activate windows online"
  2. "windows not activated after reinstalling"
  3. "changed my hard drive now windows says not activated"
  4. "windows activation troubleshooting online activation"
  5. "activate windows by phone not working online"
- **Relevant Event IDs**: 8198, 8200, 8208, 12293
- **Keywords**: `activate`, `activation`, `online`, `slmgr`, `ato`, `license`, `windows`, `validate`

---

### 3.8 GROUP POLICY (AD) Group

---

#### List Applied GPOs
- **Command**: `gpresult /r`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Need to verify which Group Policy Objects are applied to this machine
  - **Symptoms**: User reports settings being enforced that shouldn't be, software unexpectedly installed or removed, desktop shortcuts keep appearing, certain Control Panel items locked out, need to verify policy compliance for audit
  - **Why It Works**: Displays a text summary of all applied GPOs — read-only
  - **Preconditions**: Domain-joined machine
  - **Post-conditions**: GPO list displayed; no changes made
- **Top 5 User Search Phrases**:
  1. "why are some settings locked on my work computer"
  2. "company keeps changing my desktop settings"
  3. "how to see what group policies are applied"
  4. "why can't I change this setting on my PC"
  5. "what policies are enforced on my work laptop"
- **Relevant Event IDs**: 1058 (GPO processing), 1085, 7016
- **Keywords**: `GPO`, `group`, `policy`, `applied`, `list`, `locked`, `settings`, `company`, `work`

---

#### Rejoin Domain Check
- **Command**: `Test-ComputerSecureChannel -Verbose`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Domain trust relationship may be broken, preventing domain authentication
  - **Symptoms**: "The trust relationship between this workstation and the primary domain failed" at login, can't log in with domain account, network drives won't map, domain password changes not syncing, recently restored from backup or snapshot
  - **Why It Works**: Tests domain secure channel without attempting any repair — read-only
  - **Preconditions**: Domain-joined machine
  - **Post-conditions**: Trust status reported; if broken, Repair Domain Trust is next step
- **Top 5 User Search Phrases**:
  1. "trust relationship failed error when logging in"
  2. "can't log into work computer domain account"
  3. "domain trust broken after restoring from backup"
  4. "network drives won't connect work computer"
  5. "work login says domain not available"
- **Relevant Event IDs**: 5723 (NETLOGON), 3210, 4096 (Kerberos)
- **Keywords**: `domain`, `trust`, `relationship`, `broken`, `login`, `secure`, `channel`, `failed`

---

#### GPResult Report
- **Command**: `gpresult /h C:\GPReport.html /f; Start-Process C:\GPReport.html`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Need detailed HTML report of all applied policies for audit or troubleshooting
  - **Symptoms**: Troubleshooting why specific settings are applied, preparing for compliance audit, comparing policy applications across machines, verifying new policy deployments took effect, documenting current GPO state before changes
  - **Why It Works**: Generates comprehensive HTML report and opens in browser — read-only
  - **Preconditions**: Domain-joined machine
  - **Post-conditions**: HTML report saved to C:\GPReport.html and opened
- **Top 5 User Search Phrases**:
  1. "how to get a report of all group policy settings"
  2. "need to see what group policies are on this computer"
  3. "generate group policy report for auditor"
  4. "check if new group policy was applied to my PC"
  5. "how to export group policy settings to html"
- **Relevant Event IDs**: 1058, 1085
- **Keywords**: `GPResult`, `report`, `HTML`, `group`, `policy`, `audit`, `compliance`, `settings`

---

#### Sync DC Time
- **Command**: `w32tm /resync /force`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: System clock has drifted more than 5 minutes from domain controller, causing Kerberos auth failures
  - **Symptoms**: "The clock on this computer is not synchronized with the domain" error, Kerberos authentication errors in event log, mapped drives disconnect, "There is a time difference between the client and server", can't access domain resources
  - **Why It Works**: Forces NTP time synchronization with the domain time source
  - **Preconditions**: Domain-joined machine; can reach domain controller on network
  - **Post-conditions**: System clock synced to domain time; Kerberos auth window restored
- **Top 5 User Search Phrases**:
  1. "computer clock is wrong and I can't log in"
  2. "time synchronization error when accessing network"
  3. "computer time keeps getting out of sync"
  4. "mapped drives keep disconnecting randomly"
  5. "how to sync computer time with work server"
- **Relevant Event IDs**: 35 (time service), 36, 37, 38, 5723 (Kerberos)
- **Keywords**: `time`, `sync`, `clock`, `domain`, `Kerberos`, `drift`, `resync`, `NTP`, `wrong`

---

#### Force GPUpdate
- **Command**: `gpupdate /force`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: Group Policy changes haven't applied yet and need immediate enforcement
  - **Symptoms**: IT admin made policy change and needs it to apply now, new drive maps or printers not appearing, security policy changes not yet enforced, software deployment through GPO not starting, user experiencing issues that new policy should fix
  - **Why It Works**: Forces immediate Group Policy refresh for computer and user
  - **Preconditions**: Domain-joined machine; user aware that new policies may apply immediately
  - **Post-conditions**: All GPOs re-applied; new restrictions, drive maps, or software may appear immediately
- **Top 5 User Search Phrases**:
  1. "how to force group policy update immediately"
  2. "IT made changes but they aren't showing on my PC"
  3. "new drives aren't showing up after policy change"
  4. "gpupdate force not applying new policies"
  5. "how to refresh group policy without restarting"
- **Relevant Event IDs**: 1058, 1085
- **Keywords**: `GPUpdate`, `force`, `group`, `policy`, `refresh`, `apply`, `immediately`, `IT`, `changes`

---

#### Repair Domain Trust
- **Command**: `Test-ComputerSecureChannel -Repair -Credential (Get-Credential)`
- **Safety Tier**: HIGH RISK
- **Problem Scenarios**:
  - **Problem**: Domain secure channel is broken, preventing all domain authentication
  - **Symptoms**: "The trust relationship between this workstation and the primary domain failed", cannot log in with any domain account, Rejoin Domain Check confirmed trust is broken, machine was restored from snapshot/backup, computer account in AD was accidentally deleted
  - **Why It Works**: Re-establishes the secure channel between workstation and domain using domain admin credentials
  - **Preconditions**: Rejoin Domain Check confirmed break; domain admin credentials available; domain controller reachable
  - **Post-conditions**: Secure channel repaired; domain authentication restored; may require reboot
- **Top 5 User Search Phrases**:
  1. "trust relationship failed how to fix it"
  2. "how to rejoin domain without leaving and rejoining"
  3. "workstation domain trust broken repair"
  4. "can't log in with any domain account on my PC"
  5. "fix domain trust without reinstalling windows"
- **Relevant Event IDs**: 5723 (NETLOGON), 3210, 4096
- **Keywords**: `domain`, `trust`, `repair`, `broken`, `rejoin`, `secure`, `channel`, `NETLOGON`, `admin`

---

### 3.9 SCCM ACTIONS Group

---

#### Start CcmExec
- **Command**: `Start-Service CcmExec -Verbose`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: SCCM client service (SMS Agent Host) stopped, preventing management
  - **Symptoms**: Software Center is empty or shows errors, SCCM client shows as inactive in console, new deployments not reaching machine, machine shows as "Client = No" in ConfigMgr console, CcmExec service stopped unexpectedly
  - **Why It Works**: Starts the CcmExec service that powers the SCCM client
  - **Preconditions**: SCCM client is installed
  - **Post-conditions**: CcmExec service started; SCCM client begins communicating with management point
- **Top 5 User Search Phrases**:
  1. "software center is empty on my work computer"
  2. "how to start sccm client service"
  3. "configmgr client not showing in software center"
  4. "IT can't see my computer in sccm"
  5. "software center says not connected"
- **Relevant Event IDs**: 7036 (service state), 10002, 10003 (SCCM client)
- **Keywords**: `SCCM`, `CcmExec`, `start`, `software`, `center`, `client`, `ConfigMgr`, `management`

---

#### HW Inventory Cycle
- **Command**: `Invoke-WmiMethod -Namespace root\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000001}'`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Hardware inventory data is stale in SCCM, showing outdated information
  - **Symptoms**: SCCM reports show wrong RAM, disk, or CPU info, recently upgraded hardware not reflected in reports, inventory date is weeks old in resource explorer, collections based on hardware criteria not updating, asset management reports inaccurate
  - **Why It Works**: Triggers immediate hardware inventory collection and upload
  - **Preconditions**: SCCM client is running
  - **Post-conditions**: Hardware inventory collected and sent to management point
- **Top 5 User Search Phrases**:
  1. "how to force hardware inventory update in sccm"
  2. "sccm showing old computer specs after upgrade"
  3. "my computer hardware info is wrong in reports"
  4. "how to update sccm inventory for my PC"
  5. "sccm not detecting my new RAM or hard drive"
- **Relevant Event IDs**: 10100, 10101 (SCCM inventory)
- **Keywords**: `SCCM`, `hardware`, `inventory`, `cycle`, `trigger`, `update`, `specs`, `wrong`

---

#### SW Inventory Cycle
- **Command**: `Invoke-WmiMethod -Namespace root\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000002}'`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: Installed software inventory not reflecting recent installations/uninstallations
  - **Symptoms**: Recently installed software not showing in SCCM reports, uninstalled software still appearing in inventory, software metering data inaccurate, license compliance reports wrong, required software compliance status stale
  - **Why It Works**: Triggers immediate software inventory collection and upload
  - **Preconditions**: SCCM client is running
  - **Post-conditions**: Software inventory collected and sent to management point
- **Top 5 User Search Phrases**:
  1. "how to update installed software list in sccm"
  2. "sccm not showing my newly installed programs"
  3. "software inventory not updating after uninstall"
  4. "how to force software scan in configmgr"
  5. "sccm software reports showing old info"
- **Relevant Event IDs**: 10100, 10101
- **Keywords**: `SCCM`, `software`, `inventory`, `cycle`, `trigger`, `installed`, `programs`, `report`

---

#### Machine Policy Retrieval
- **Command**: `Invoke-WmiMethod -Namespace root\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000021}'`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: SCCM client hasn't received updated machine policies from the management point
  - **Symptoms**: New deployments not appearing in Software Center, policy changes made hours ago not applying, deployment deadline passed but software not installing, client settings changes not taking effect, machine not receiving maintenance windows
  - **Why It Works**: Forces client to download and evaluate the latest machine policies immediately
  - **Preconditions**: SCCM client is running
  - **Post-conditions**: Latest machine policies downloaded and evaluated
- **Top 5 User Search Phrases**:
  1. "how to refresh sccm policies on my computer"
  2. "new software not showing in software center"
  3. "sccm deployment not appearing on my PC"
  4. "IT pushed software but I don't see it yet"
  5. "how to force sccm client to update policies"
- **Relevant Event IDs**: 10000, 10002, 10003
- **Keywords**: `SCCM`, `machine`, `policy`, `retrieval`, `update`, `deployment`, `software`, `center`

---

#### Software Update Scan
- **Command**: `Invoke-WmiMethod -Namespace root\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000113}'`
- **Safety Tier**: BASIC
- **Problem Scenarios**:
  - **Problem**: SCCM client hasn't re-evaluated which software updates are required
  - **Symptoms**: SCCM reports show patches as "Required" when they're already installed, missing updates that should be showing, update compliance reports inaccurate, deployment status stuck at "Unknown", recently installed updates not reflected
  - **Why It Works**: Triggers the Software Updates Scan Cycle to re-evaluate update compliance
  - **Preconditions**: SCCM client is running
  - **Post-conditions**: Update compliance re-evaluated and reported to management point
- **Top 5 User Search Phrases**:
  1. "how to rescan for updates in sccm"
  2. "sccm says I need updates I already installed"
  3. "software updates not showing correctly in sccm"
  4. "how to force sccm update scan"
  5. "update compliance status wrong in configmgr"
- **Relevant Event IDs**: 10000, 10002, 10003
- **Keywords**: `SCCM`, `software`, `update`, `scan`, `cycle`, `compliance`, `patches`, `evaluate`

---

#### Restart CcmExec
- **Command**: `Restart-Service CcmExec -Force`
- **Safety Tier**: ADVANCED
- **Problem Scenarios**:
  - **Problem**: SCCM client appears hung or unresponsive
  - **Symptoms**: Software Center hangs when opened, SCCM actions don't complete, client shows as active but not processing policy, high CPU from CcmExec process with no progress, client appears "stuck" in a particular state
  - **Why It Works**: Restarts the SCCM client service, reconnecting to the management point
  - **Preconditions**: Start CcmExec didn't resolve the issue
  - **Post-conditions**: CcmExec restarted; brief disconnect from management point; client reconnects
- **Top 5 User Search Phrases**:
  1. "software center is frozen and won't respond"
  2. "how to restart sccm client service"
  3. "sccm client stuck and not responding"
  4. "configmgr client needs restart to work again"
  5. "ccmexec using high CPU and doing nothing"
- **Relevant Event IDs**: 7036, 10002, 10003
- **Keywords**: `SCCM`, `CcmExec`, `restart`, `frozen`, `stuck`, `unresponsive`, `client`, `hung`

---

### 3.10 HIGH RISK / DANGEROUS ACTIONS

---

#### Clear Event Logs
- **Command**: `wevtutil cl System; wevtutil cl Application; wevtutil cl Security`
- **Safety Tier**: HIGH RISK
- **Problem Scenarios**:
  - **Problem**: Event logs are full or corrupted, and IT needs to start fresh for clean troubleshooting
  - **Symptoms**: Event logs showing 20GB+ and consuming disk, System log reporting "full", troubleshooting requires clean log state to isolate new events, prepare system for handoff to new user/employee, logs filled with repetitive noise from a now-fixed application
  - **Why It Works**: Permanently wipes System, Application, and Security event logs
  - **Preconditions**: Logs have been exported/archived if needed for compliance
  - **Post-conditions**: Event logs wiped clean; audit trail destroyed; cannot be undone
- **Top 5 User Search Phrases**:
  1. "how to clear event logs that are too big"
  2. "event viewer says log is full"
  3. "system log taking up too much space"
  4. "how to wipe event logs before giving away PC"
  5. "event logs filled with errors after fixing problem"
- **Relevant Event IDs**: 1102 (Security log cleared — audit event!), 104 (System log cleared)
- **Keywords**: `clear`, `event`, `logs`, `wipe`, `full`, `system`, `security`, `application`, `audit`

---

#### Reset Firewall Rules
- **Command**: `netsh advfirewall reset`
- **Safety Tier**: HIGH RISK
- **Problem Scenarios**:
  - **Problem**: Firewall rules have become corrupted or overly restrictive after malware or misconfiguration
  - **Symptoms**: Apps can't access network even when allowed, excessive firewall rules from multiple uninstalled applications, malware added malicious firewall rules, firewall troubleshooting can't identify the problematic rule, need to restore factory firewall defaults
  - **Why It Works**: Resets Windows Firewall to factory defaults, removing ALL custom rules
  - **Preconditions**: List of needed custom firewall rules has been documented
  - **Post-conditions**: All custom inbound/outbound rules removed; only default rules remain; third-party app network access may break
- **Top 5 User Search Phrases**:
  1. "how to reset windows firewall to default"
  2. "too many firewall rules after removing programs"
  3. "apps blocked by firewall but I didn't change anything"
  4. "windows firewall blocking everything after virus"
  5. "how to clear all firewall rules and start over"
- **Relevant Event IDs**: 2003 (firewall rule add/delete), 2004, 2005, 2006, 2009
- **Keywords**: `firewall`, `reset`, `rules`, `factory`, `default`, `blocked`, `network`, `apps`, `remove`

---

#### Disable Firewall (All Profiles)
- **Command**: `netsh advfirewall set allprofiles state off`
- **Safety Tier**: HIGH RISK
- **Problem Scenarios**:
  - **Problem**: Need to temporarily disable firewall to isolate whether it's causing a connectivity issue
  - **Symptoms**: Suspecting firewall is blocking a specific application, time-critical troubleshooting where firewall is the likely culprit, testing network connectivity with all software firewalls removed, preparing for application installation that requires firewall off
  - **Why It Works**: Disables Windows Firewall for Domain, Private, and Public profiles
  - **Preconditions**: Machine is on a trusted network; this is temporary troubleshooting
  - **Post-conditions**: Windows Firewall fully disabled on all profiles; machine completely exposed; MUST be re-enabled after troubleshooting
- **Top 5 User Search Phrases**:
  1. "how to turn off windows firewall completely"
  2. "firewall blocking my program how to disable"
  3. "need to turn off firewall temporarily to test"
  4. "windows firewall won't let my app connect"
  5. "disable all firewall profiles for troubleshooting"
- **Relevant Event IDs**: 2003, 2004 (firewall state change), 2009, 2010
- **Keywords**: `firewall`, `disable`, `all`, `profiles`, `off`, `temporarily`, `troubleshooting`, `blocking`

---

#### Disable Defender Real-Time
- **Command**: `Set-MpPreference -DisableRealtimeMonitoring $true`
- **Safety Tier**: HIGH RISK
- **Problem Scenarios**:
  - **Problem**: Need to test whether Defender real-time scanning is interfering with application performance
  - **Symptoms**: Application installation blocked by Defender, specific software flagged as false positive, performance testing requires AV disabled, legacy software conflicts with real-time scanning, developer testing in isolated environment
  - **Why It Works**: Disables Defender real-time protection
  - **Preconditions**: Machine is offline or on isolated trusted network; this is strictly temporary
  - **Post-conditions**: Real-time protection disabled; machine exposed to threats; MUST be re-enabled immediately after testing
- **Top 5 User Search Phrases**:
  1. "how to disable windows defender temporarily"
  2. "defender blocking my program from installing"
  3. "need to turn off antivirus for testing"
  4. "windows defender keeps deleting my files"
  5. "how to stop defender real time protection"
- **Relevant Event IDs**: 5001 (Defender config change), 5007
- **Keywords**: `defender`, `disable`, `real-time`, `protection`, `off`, `temporarily`, `antivirus`, `blocking`

---

#### CHKDSK C: (schedule)
- **Command**: `echo Y | chkdsk C: /f /r /x`
- **Safety Tier**: HIGH RISK
- **Problem Scenarios**:
  - **Problem**: File system corruption detected that requires offline disk repair
  - **Symptoms**: Blue screen "UNMOUNTABLE_BOOT_VOLUME", files becoming corrupted or unreadable, disk checks fail during Windows startup, chkdsk in read-only mode found errors, system freezes randomly with disk activity, files and folders disappear
  - **Why It Works**: Schedules a full disk integrity check with auto-repair for next reboot; runs before Windows loads
  - **Preconditions**: Data backed up; user aware reboot and 30-120 minute downtime required; read-only chkdsk has been run first
  - **Post-conditions**: System reboots into chkdsk; 30-120 minute repair; system boots after completion
- **Top 5 User Search Phrases**:
  1. "how to fix corrupted hard drive windows"
  2. "blue screen unmountable boot volume error"
  3. "computer keeps freezing and files getting corrupted"
  4. "hard drive making clicking noises and slow"
  5. "how to run chkdsk to repair disk errors"
- **Relevant Event IDs**: 7 (disk), 11, 15, 41 (kernel power), 50, 51, 55 (NTFS), 137 (NTFS)
- **Keywords**: `CHKDSK`, `check`, `disk`, `repair`, `corrupted`, `blue`, `screen`, `unmountable`, `boot`, `volume`

---

#### Rebuild BCD
- **Command**: `bootrec /rebuildbcd`
- **Safety Tier**: HIGH RISK
- **Problem Scenarios**:
  - **Problem**: Boot Configuration Data (BCD) store is corrupted or missing, preventing Windows from booting
  - **Symptoms**: "BOOTMGR is missing", Windows fails to start with "Boot Configuration Data file is missing", "0xc000000f" error on boot, boot menu missing entries, can't boot into Windows after disk clone/migration, startup repair can't fix the problem
  - **Why It Works**: Scans all disks for Windows installations and rebuilds the BCD store
  - **Preconditions**: Booted from Windows recovery media or recovery environment
  - **Post-conditions**: BCD rebuilt; Windows should boot; incorrect use can prevent booting entirely
- **Top 5 User Search Phrases**:
  1. "how to fix bootmgr is missing error"
  2. "windows won't start boot configuration data missing"
  3. "0xc000000f error when starting windows"
  4. "boot menu disappeared after disk clone"
  5. "how to rebuild boot files windows 11"
- **Relevant Event IDs**: None (occurs before Windows boots)
- **Keywords**: `BCD`, `boot`, `rebuild`, `bootmgr`, `missing`, `won't`, `start`, `configuration`, `data`

---

## 4. Sub-Agent Persona File

The complete sub-agent persona file has been created at:

**`agents/14-ai-diagnostics-trainer.md`**

Key characteristics:
- **Agent ID**: `ai-diagnostics-trainer`
- **Owns**: `intents.json`, `build.rs` scanner, intent matcher, AI Chat prompt augmentation, event ID filtering
- **Never touches**: Frontend UI, Rust backend logic, PowerShell scripts, Tauri config
- **Safety enforcement**: BASIC (auto-present), ADVANCED (confirmation gate), HIGH RISK (double-confirm + reboot warning)
- **Inspector Gadget Protocol**: 5 colloquial phrases per command, first-person, non-technical
- **LLM Parameters**: temperature 0.2, max_tokens 4096, JSON response format

---

## 5. `intents.json` Schema Specification

### Location
- **Build-time source**: `src-tauri/src/config/intents.json` (auto-generated by `build.rs`)
- **Frontend copy**: `src/config/ai-diagnostics-knowledge-base.json` (sync'd from build output)

### Schema

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "ShiroScout AI Diagnostics Intent Library",
  "type": "object",
  "required": ["version", "generatedAt", "sourceFiles", "commands"],
  "properties": {
    "version": {
      "type": "string",
      "description": "Semantic version of the intent library format",
      "pattern": "^\\d+\\.\\d+\\.\\d+$"
    },
    "generatedAt": {
      "type": "string",
      "format": "date-time",
      "description": "ISO-8601 timestamp of when the library was last regenerated"
    },
    "sourceFiles": {
      "type": "array",
      "items": { "type": "string" },
      "description": "List of source files parsed to generate this library"
    },
    "totalCommands": {
      "type": "integer",
      "description": "Total number of commands in the library"
    },
    "commands": {
      "type": "array",
      "items": { "$ref": "#/definitions/Command" }
    }
  },
  "definitions": {
    "Command": {
      "type": "object",
      "required": [
        "id",
        "buttonName",
        "category",
        "powershellCommand",
        "tauriCommand",
        "safetyTier",
        "safetyLevel",
        "userSearchPhrases",
        "keywords"
      ],
      "properties": {
        "id": {
          "type": "string",
          "description": "Unique identifier matching the fix_id or command name"
        },
        "buttonName": {
          "type": "string",
          "description": "Human-readable button label shown in the UI"
        },
        "category": {
          "type": "string",
          "description": "Feature group (Cleanup, Network, System Repair, Services, Security, etc.)"
        },
        "powershellCommand": {
          "type": "string",
          "description": "The actual PowerShell command executed (for reference/display, not for execution)"
        },
        "tauriCommand": {
          "type": "string",
          "description": "The Tauri invoke() command name that triggers this action"
        },
        "tauriArgs": {
          "type": "object",
          "description": "Arguments passed to the Tauri command (if applicable)"
        },
        "safetyTier": {
          "type": "string",
          "enum": ["BASIC", "ADVANCED", "HIGH RISK"],
          "description": "Safety classification tier"
        },
        "safetyLevel": {
          "type": "integer",
          "minimum": 1,
          "maximum": 4,
          "description": "Numeric safety level (1-4)"
        },
        "problemScenarios": {
          "type": "array",
          "items": { "$ref": "#/definitions/ProblemScenario" }
        },
        "userSearchPhrases": {
          "type": "array",
          "minItems": 5,
          "maxItems": 5,
          "items": {
            "type": "object",
            "required": ["phrase", "intent"],
            "properties": {
              "phrase": { "type": "string" },
              "intent": { "type": "string" }
            }
          },
          "description": "Exactly 5 non-technical user search phrases"
        },
        "relevantEventIds": {
          "type": "array",
          "items": { "type": "integer" },
          "description": "Windows Event Log IDs relevant to this problem"
        },
        "keywords": {
          "type": "array",
          "items": { "type": "string" },
          "description": "Tokenized keywords for the hybrid matcher"
        },
        "rebootRequired": {
          "type": "boolean",
          "default": false
        },
        "background": {
          "type": "boolean",
          "default": false,
          "description": "Whether this command runs asynchronously in the background"
        },
        "durationEstimate": {
          "type": "string",
          "description": "Human-readable duration estimate (e.g., '1-5 min bg', '60 min')"
        },
        "confirmationRequired": {
          "type": "boolean",
          "default": false,
          "description": "Whether a confirmation dialog is required before execution"
        }
      }
    },
    "ProblemScenario": {
      "type": "object",
      "required": ["problem", "symptoms"],
      "properties": {
        "problem": {
          "type": "string",
          "description": "Technical root cause description"
        },
        "symptoms": {
          "type": "array",
          "minItems": 3,
          "items": { "type": "string" },
          "description": "Non-technical symptoms the user experiences"
        },
        "whyItWorks": {
          "type": "string",
          "description": "Technical justification (for AI internal reasoning)"
        },
        "preconditions": {
          "type": "array",
          "items": { "type": "string" },
          "description": "What should be checked/tried before this command"
        },
        "postconditions": {
          "type": "array",
          "items": { "type": "string" },
          "description": "State of the system after successful execution"
        }
      }
    }
  }
}
```

---

## 6. Hybrid Keyword-Intent Matcher Architecture

### Design Philosophy

The matcher employs a **two-tier deterministic + LLM fallback** strategy:

- **Tier 1: Exact/Phrase Match** — direct string matching against `userSearchPhrases[]` and phrase tokenization
- **Tier 2: Keyword Scoring** — token extraction from user query scored against `keywords[]` arrays
- **Tier 3: LLM Fallback** — if no match above threshold, pass the query + top-N context to the full LLM

### Scoring Algorithm

```
Given: User query Q, intent library L with N commands

1. TOKENIZE(Q) → tokens[] (lowercase, remove stop words, stem)

2. For each command C in L:
   a. PHRASE_SCORE = 0
      For each search phrase P in C.userSearchPhrases:
        similarity = longest_common_subsequence_ratio(Q, P)
        if similarity > PHRASE_SCORE: PHRASE_SCORE = similarity

   b. KEYWORD_SCORE = 0
      For each token t in tokens:
        if t in C.keywords: KEYWORD_SCORE += 1
      KEYWORD_SCORE = KEYWORD_SCORE / max(|tokens|, |C.keywords|)

   c. COMPOSITE_SCORE = (PHRASE_SCORE * 0.7) + (KEYWORD_SCORE * 0.3)

3. SORT commands by COMPOSITE_SCORE descending

4. MATCH THRESHOLDS:
   - ≥ 0.80 → HIGH confidence → present top match
   - ≥ 0.60 → MEDIUM confidence → present top 3 as suggestions
   - ≥ 0.40 → LOW confidence → present top 3 + "none of these" option
   - < 0.40 → LLM FALLBACK → pass to full LLM with top-5 matches as context
```

### Safety Gate Integration

```
MATCH FOUND → check safetyTier:
  BASIC    → render "I found a fix: [ButtonName]. Run it now?" [Run button]
  ADVANCED → render "I can help with [ButtonName]. This will [brief description]. Ready to proceed?" [Confirm] [Cancel]
  HIGH RISK → render "⚠️ This is a high-risk action: [ButtonName]. It will [description]. This [requires reboot / cannot be undone]. Are you sure?" [I Understand, Proceed] [Cancel]
```

### Greeting & Fallback Messages

```
INITIAL GREETING: "How may I help you today? You can describe what's wrong in plain English. For example: 'I am using a web browser and cannot get to Google.com' or 'My printer is frozen' or 'My computer keeps freezing up.' I'll find the right automated tool to fix it."

NO_MATCH: "I couldn't find an exact match in my local knowledge base. Would you like me to analyze this with the full AI diagnostic engine? This will collect recent system events and may take a moment." [Yes, analyze] [No, try different description]

MULTIPLE_MATCHES: "I found [N] possible fixes for your issue. Here are the most relevant ones:" [list with descriptions]

LLM_FALLBACK: Pass query + command catalog context to full LLM for reasoning
```

---

## 7. Build-Time Dynamic Scanner Design

### `src-tauri/build.rs` Enhancement

```rust
// 1. Parse commands.rs for all #[tauri::command] functions
//    Extract: function name → system::delegation → PS script reference

// 2. Parse system.rs for:
//    - execute_fix() match arms → fix_id → PS command (20 known fixes)
//    - All other pub async fn → PS script → struct definition

// 3. Parse main.rs for core commands:
//    - Defender: check_defender_status, list_quarantine, update_defender_sigs,
//      enable_realtime, run_quick_scan, run_full_scan, disable_realtime
//    - System: run_sfc_scannow, run_dism_restore_health, run_energy_report
//    - Users: get_local_users, disable_local_user, enable_local_user,
//      reset_local_user_password
//    - Remote: launch_rdp, send_wol, test_port_connectivity
//    - LLM: ai_chat, ai_analyze_session
//    - PS: run_ps, get_local_hostname, ping_host, check_ps7

// 4. Parse src/features/quick-fixes/quick-fixes.tsx for:
//    FIX_GROUPS array → each group → each button → label, cmd, variant, fixId

// 5. Parse src/features/*.tsx for:
//    - invoke() or wrapper function calls with button context
//    - Extract: page name, button label, command name, args

// 6. Merge into canonical intents.json
//    - Deduplicate by fix_id/command name
//    - Preserve manual overrides from intents.overrides.json (if exists)

// 7. Emit cargo:rerun-if-changed for ALL parsed source files

// 8. Write intents.json to src-tauri/src/config/
```

### Discovery Pattern Reference

| Source Pattern | Extract | Example |
|---------------|---------|---------|
| `#[tauri::command] fn command_name(` | Tauri command name | `fn get_dashboard_stats()` |
| `system::execute_fix(&fix_id)` | fix_id reference | `"flush_dns"` |
| `"fix_id" => "PS command"` | fix_id → PS mapping | `"flush_dns" => "Clear-DnsClientCache"` |
| `label: "Button Name"` in FIX_GROUPS | Button label | `"Flush DNS Cache"` |
| `cmd: "PS command string"` in button | PS command | `"Clear-DnsClientCache; ipconfig /flushdns"` |
| `variant: "success"/"warning"/"danger"` | Safety tier | `success → BASIC, warning → ADVANCED, danger → HIGH RISK` |
| `rebootReq: true` | Reboot flag | Reboot required after execution |
| `duration: "..."` | Time estimate | Shown in UI chip |
| `invoke("commandName", { args })` in .tsx | Frontend invoke | Any page-level action button |

### Override Mechanism

For commands where auto-classification needs manual adjustment, maintain an `intents.overrides.json`:

```json
{
  "overrides": {
    "reset_firewall_rules": {
      "safetyTier": "HIGH RISK",
      "safetyLevel": 3,
      "userSearchPhrases": [ ... manually curated ... ],
      "problemScenarios": [ ... ]
    }
  }
}
```

The build script applies overrides AFTER auto-discovery, so manual curation always wins.

---

## 8. Chat Greeting Injection

### Implementation Point

Inject in the AI Chat component initialization (in `src/features/ai-diagnostics/ai-diagnostics.tsx` or the chat context):

```typescript
const INITIAL_GREETING = `How may I help you today? You can describe what's wrong in plain English. For example:

• "I am using a web browser and cannot get to Google.com"
• "My printer is frozen"
• "My computer keeps freezing up"
• "I can't connect to the internet but I'm on WiFi"
• "Windows updates keep failing to install"

I'll find the right automated tool to fix it. What's happening?`;

// On chat mount (fresh session):
useEffect(() => {
  if (messages.length === 0) {
    addMessage({ role: "assistant", content: INITIAL_GREETING });
  }
}, []);
```

### System Prompt Injection

When loading the LLM for AI Chat, prepend the intent library context:

```
You are an IT support assistant with access to a local knowledge base of Windows diagnostic and repair tools.
Before analyzing user queries, check if any tool in your knowledge base matches their described symptoms.
If a match is found, suggest the tool directly rather than performing a full log analysis.
Only perform deep log analysis when no local tool matches the user's problem.
```

---

## 9. Implementation Roadmap

### Phase 1: Static Knowledge Base (This Report)

- [x] Extract all button→PS command mappings from source code
- [x] Classify into BASIC/ADVANCED/HIGH RISK tiers
- [x] Generate problem scenarios for each command
- [x] Generate Top 5 non-technical user search phrases per command
- [x] Tag relevant Windows Event IDs
- [x] Design `intents.json` schema
- [x] Design hybrid matcher architecture
- [x] Create sub-agent persona file

### Phase 2: Build-Time Scanner (Future Implementation)

- [ ] Implement `build.rs` scanner logic
- [ ] Generate `intents.json` at build time
- [ ] Add `intents.overrides.json` support
- [ ] Add `cargo:rerun-if-changed` directives
- [ ] Verify JSON output against schema

### Phase 3: Runtime Intent Matcher (Future Implementation)

- [ ] Implement `src/lib/intent-matcher.ts`
- [ ] Integrate with AI Chat component
- [ ] Implement safety gate UI (BASIC → auto, ADVANCED → confirm, HIGH RISK → double-confirm)
- [ ] Implement greeting injection
- [ ] Add LLM fallback path

### Phase 4: Event ID Filtering (Future Implementation)

- [ ] Update "Collect & Analyze Logs" to accept event ID filter array
- [ ] When intent matcher finds a match, pass `relevantEventIds[]` to log collection
- [ ] Limit log collection to 24h window + specific Event IDs
- [ ] Measure token usage reduction

### Phase 5: Continuous Improvement

- [ ] Monitor match confidence scores
- [ ] Add user feedback loop ("Was this helpful?")
- [ ] Update search phrases based on real user queries
- [ ] Add new commands as features are built

---

## 10. Backup & Revert Plan

### Current State

| Item | Value |
|------|-------|
| **Previous branch** | `fix/hardware-details-data` (has uncommitted changes) |
| **Working branch** | `feature/ai-intent-mapping-rag` |
| **Backup tag** | `backup/pre-ai-rag-2026-06-07` |
| **New files created** | `agents/14-ai-diagnostics-trainer.md`, `agent-reports/ai-diagnostics-rag-report.md` |
| **Source files modified** | NONE |

### Revert Actions

| Scenario | Command |
|----------|---------|
| Abandon entirely | `git checkout fix/hardware-details-data && git branch -D feature/ai-intent-mapping-rag` |
| Exact pre-work state | `git checkout backup/pre-ai-rag-2026-06-07` |
| Remove just the persona | `rm agents/14-ai-diagnostics-trainer.md` |
| Remove just the report | `rm agent-reports/ai-diagnostics-rag-report.md` |
| Return to main branch | `git checkout main` (note: main may not have fix/hardware-details-data changes) |

---

## Appendix A: Complete Command Index

| ID | Button Name | Category | Tier | Tauri Command |
|----|------------|----------|------|---------------|
| flush_dns | Flush DNS Cache | Network | BASIC | `execute_fix("flush_dns")` |
| clear_temp | Clear Temp Files | Cleanup | BASIC | `execute_fix("clear_temp")` |
| empty_recycle_bin | Empty Recycle Bin | Cleanup | BASIC | `execute_fix("empty_recycle_bin")` |
| clear_prefetch | Clear Prefetch | Cleanup | BASIC | `execute_fix("clear_prefetch")` |
| disk_cleanup | Disk Cleanup (C:) | Cleanup | BASIC | `execute_fix("disk_cleanup")` |
| release_renew_ip | Release & Renew IP | Network | ADVANCED | `execute_fix("release_renew_ip")` |
| flush_arp | Flush ARP Cache | Network | BASIC | `execute_fix("flush_arp")` |
| restart_nic | Restart NIC | Network | ADVANCED | `execute_fix("restart_nic")` |
| reset_winsock | Reset Winsock | Network | ADVANCED | `execute_fix("reset_winsock")` |
| reset_tcpip | Reset TCP/IP Stack | Network | ADVANCED | `execute_fix("reset_tcpip")` |
| dism_checkhealth | DISM CheckHealth | System Repair | BASIC | `run_ps` |
| sfc_scan | SFC /scannow | System Repair | ADVANCED | `run_sfc_scannow` |
| dism_health | DISM RestoreHealth | System Repair | ADVANCED | `run_dism_restore_health` |
| reset_windows_update | Reset Windows Update | System Repair | ADVANCED | `execute_fix("reset_windows_update")` |
| repair_wmi | Repair WMI | System Repair | ADVANCED | `execute_fix("repair_wmi")` |
| restart_spooler | Restart Print Spooler | Services | ADVANCED | `execute_fix("restart_spooler")` |
| clear_print_queue | Clear Print Queue | Services | ADVANCED | `execute_fix("clear_print_queue")` |
| restart_dns_client | Restart DNS Client | Services | ADVANCED | `restart_service("Dnscache")` |
| restart_wu_service | Restart Windows Update | Services | ADVANCED | `restart_service("wuauserv")` |
| restart_bits | Restart BITS | Services | ADVANCED | `restart_service("BITS")` |
| restart_wmi_service | Restart WMI | Services | ADVANCED | `restart_service("winmgmt")` |
| schedule_restart | Schedule Restart (5m) | Session Control | ADVANCED | `run_ps` |
| check_defender | Check Defender Status | Security | BASIC | `run_ps` |
| list_quarantine | List Quarantined Items | Security | BASIC | `run_ps` |
| update_defender_sigs | Update Definitions | Security | BASIC | `run_ps` |
| enable_realtime | Enable Real-Time Prot. | Security | BASIC | `run_ps` |
| defender_quick_scan | Defender Quick Scan | Security | ADVANCED | `run_defender_quick_scan` |
| defender_full_scan | Defender Full Scan | Security | ADVANCED | `run_defender_full_scan` |
| check_activation | Check Activation | Licensing | BASIC | `run_ps` |
| power_diag | Power Diagnostics | Licensing | ADVANCED | `run_energy_report` |
| set_high_perf | Set High Performance | Licensing | ADVANCED | `run_ps` |
| trigger_activation | Trigger Activation | Licensing | ADVANCED | `run_ps` |
| list_gpos | List Applied GPOs | Group Policy | BASIC | `run_ps` |
| rejoin_check | Rejoin Domain Check | Group Policy | BASIC | `run_ps` |
| gpresult_html | GPResult Report | Group Policy | BASIC | `run_ps` |
| sync_dc_time | Sync DC Time | Group Policy | BASIC | `run_ps` |
| gpupdate_force | Force GPUpdate | Group Policy | ADVANCED | `run_gpupdate` |
| repair_trust | Repair Domain Trust | Group Policy | HIGH RISK | `run_ps` |
| start_ccmexec | Start CcmExec | SCCM | BASIC | `start_service("CcmExec")` |
| hw_inv_cycle | HW Inventory Cycle | SCCM | BASIC | `run_ps` |
| sw_inv_cycle | SW Inventory Cycle | SCCM | BASIC | `run_ps` |
| machine_policy | Machine Policy Retrieval | SCCM | BASIC | `run_ps` |
| sw_update_scan | Software Update Scan | SCCM | BASIC | `run_ps` |
| restart_ccmexec | Restart CcmExec | SCCM | ADVANCED | `restart_service("CcmExec")` |
| clear_event_logs | Clear Event Logs | High Risk | HIGH RISK | `run_ps` |
| reset_firewall | Reset Firewall Rules | High Risk | HIGH RISK | `run_ps` |
| disable_firewall | Disable Firewall (All) | High Risk | HIGH RISK | `run_ps` |
| disable_defender_rt | Disable Defender Real-Time | High Risk | HIGH RISK | `run_ps` |
| chkdsk | CHKDSK C: (schedule) | High Risk | HIGH RISK | `run_ps` |
| rebuild_bcd | Rebuild BCD | High Risk | HIGH RISK | `run_ps` |
| renew_kerberos | Renew Kerberos | System | ADVANCED | `execute_fix("renew_kerberos")` |
| register_dlls | Register DLLs | System | ADVANCED | `execute_fix("register_dlls")` |
| reset_ie | Reset IE | System | ADVANCED | `execute_fix("reset_ie")` |

*Plus ~76 additional data-fetching commands (dashboard stats, processes, services, drives, adapters, events, system info, features, updates, software, security logs, diagnostic events, GPO results, and 25+ system.rs struct-backed functions).*

---

## Appendix B: Event ID Reference for Targeted Log Collection

| Event ID | Source | Meaning | Commands Tagged |
|----------|--------|---------|-----------------|
| 3 | Service Control | Service stopped | restart_spooler, clear_print_queue, restart_dns_client, restart_wu_service, restart_bits, restart_wmi_service |
| 7 | Disk | Bad block | chkdsk |
| 10 | WMI | WMI error | restart_wmi_service, repair_wmi |
| 20, 25, 31, 34, 35 | Windows Update | Update install/download status | reset_windows_update, restart_wu_service, restart_bits |
| 35-38 | Time Service | NTP sync status | sync_dc_time |
| 41 | Kernel-Power | Unexpected restart / BSoD | sfc_scan, dism_health, chkdsk |
| 50, 51, 55, 137 | NTFS | File system corruption | chkdsk |
| 59, 60 | BITS | Background download errors | restart_bits, reset_windows_update |
| 1000 | Application Error | App crash | clear_prefetch, sfc_scan, dism_health, reset_windows_update |
| 1001 | WER (Windows Error Reporting) | BSoD / crash dump | sfc_scan, dism_health |
| 1002 | Application Hang | App frozen | clear_prefetch |
| 1006-1008 | Defender | Threat detection/quarantine | check_defender, list_quarantine, defender_quick_scan, defender_full_scan |
| 1014-1016 | DNS Client | DNS timeout/error | flush_dns, restart_dns_client, release_renew_ip, reset_winsock |
| 1058, 1085 | Group Policy | GPO processing | list_gpos, gpresult_html, gpupdate_force |
| 1074 | User32 | User-initiated shutdown | schedule_restart |
| 1102 | Security | Audit log cleared | clear_event_logs |
| 1116, 1118, 1119 | Defender | Malware detection | defender_quick_scan, defender_full_scan, list_quarantine |
| 2000-2003 | Defender | Signature update | update_defender_sigs |
| 2003-2006, 2009-2010 | Firewall | Rule add/delete | reset_firewall, disable_firewall |
| 2012 | Disk | Low disk space | clear_temp, empty_recycle_bin, disk_cleanup |
| 3210, 4096 | Kerberos | Auth error | rejoin_check, repair_trust, sync_dc_time |
| 4199, 4201, 4226 | TCP/IP | IP stack error | reset_tcpip, release_renew_ip |
| 5001 | Defender | Configuration change | enable_realtime, disable_defender_rt |
| 5007 | Defender | Platform update | check_defender, enable_realtime |
| 5723 | NETLOGON | Trust relationship broken | repair_trust, rejoin_check |
| 6006, 6008 | EventLog | Shutdown | schedule_restart |
| 7031, 7034, 7036 | Service Control | Service crash/start/stop | All service-related commands |
| 8198, 8200, 8208 | Security-SPP | Licensing | check_activation, trigger_activation |
| 10000-10003 | SCCM Client | Client state | All SCCM commands |
| 10100-10101 | SCCM Inventory | Inventory cycle | hw_inv_cycle, sw_inv_cycle |
| 10400 | NDIS | Network adapter | restart_nic |
| 36871, 36874 | Schannel | TLS errors | reset_winsock |

---

*End of Report*