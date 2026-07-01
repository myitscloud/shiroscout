# 🚀 Priority Project: PowerShell → Rust Native Migration

> **Objective:** Replace all `run_ps()` calls with native Rust equivalents (FFI / windows-rs / sysinfo)
> **Target:** 100% elimination of PowerShell from backend Rust code; 0 inline PS strings in frontend TypeScript
> **Current state:** ~30% migrated (per session audit)
> **Target state:** 100% native Rust

---

## 📋 Architecture Rules (from .clinerules)

1. **Native Rust (Win32 APIs / windows-rs):** Primary choice for all system queries
2. **PowerShell (CIM/WMI):** Use only as fallback when Rust FFI is impractical
3. **PowerShell (Standard Cmdlets):** Only for complex AD/Exchange tasks where CIM fails
4. **React/TypeScript:** Exclusively for frontend rendering — **0 inline PowerShell strings**

---

## 🎯 Phase 1: Low-Hanging Fruit — Frontend PS → Backend Commands (Week 1)

### Wave 1.1 — Move inline fix commands from frontend to backend (Priority: Critical)
The file `src/lib/fix-catalog.ts` contains ~20 inline PS fix commands that should be Rust backend commands:

| # | Task | File | Current PS Command |
|---|------|------|-------------------|
| 1.1.1 | Restart-NetAdapter | `fix-catalog.ts` | `Get-NetAdapter \| ... \| Restart-NetAdapter` |
| 1.1.2 | Restart-Spooler | `fix-catalog.ts` | `Restart-Service Spooler -Force` |
| 1.1.3 | Clear-PrintQueue | `fix-catalog.ts` | `Get-PrintJob \| Remove-PrintJob; Restart-Spooler` |
| 1.1.4 | Register-DLLs | `fix-catalog.ts` | `regsvr32 /s` loop via PS |
| 1.1.5 | Set-FirewallOn | `fix-catalog.ts` | `Set-NetFirewallProfile -Enabled True` |
| 1.1.6 | Reset-IE | `fix-catalog.ts` | `RunDll32.exe InetCpl.cpl` |
| 1.1.7 | Reboot-Now | `fix-catalog.ts` | `Restart-Computer -Force` |
| 1.1.8 | Shutdown-Now | `fix-catalog.ts` | `Stop-Computer -Force` |
| 1.1.9 | Enable-RDP | `fix-catalog.ts` | Registry + Firewall via PS |
| 1.1.10 | Disable-RDP | `fix-catalog.ts` | Registry via PS |
| 1.1.11 | Check-RDP | `fix-catalog.ts` | Registry query via PS |
| 1.1.12 | Test-WSMan | `fix-catalog.ts` | `Test-WSMan -ComputerName` |
| 1.1.13 | Test-NetConnection | `fix-catalog.ts` | `Test-NetConnection -Port 5985` |
| 1.1.14 | Invoke-Command hostname | `fix-catalog.ts` | `Invoke-Command { hostname }` |
| 1.1.15 | Get-Remote-Processes | `fix-catalog.ts` | `Get-Process -ComputerName` |
| 1.1.16 | Get-Remote-ComputerInfo | `fix-catalog.ts` | `Get-ComputerInfo` remote |
| 1.1.17 | Get-Remote-EventLog | `fix-catalog.ts` | `Get-WinEvent -ComputerName` |
| 1.1.18 | Get-Remote-Services | `fix-catalog.ts` | `Get-Service -ComputerName` |
| 1.1.19 | Send-Desktop-Popup | `fix-catalog.ts` | `msg * /TIME:15` via PS |
| 1.1.20 | Pending-Restart | `fix-catalog.ts` | Registry checks via PS |

**Strategy:** Create `src-tauri/src/fix_cmds.rs` with native Rust implementations for all 20 fix commands. Keep PS as fallback. Wire through `commands.rs` as Tauri commands. Delete inline PS from `fix-catalog.ts`.

### Wave 1.2 — Move workstation features PS to native Rust (Priority: High)
| # | Task | File | Current |
|---|------|------|---------|
| 1.2.1 | RDP status (registry) | `system.rs` → native | `Get-ItemProperty fDenyTSConnections` → `winreg` |
| 1.2.2 | PSRemoting status | `system.rs` → native | `Get-Service WinRM` + `Test-WSMan` → `windows-rs` (OpenSCManager) |
| 1.2.3 | Domain join status | `system.rs` → native | `Get-CimInstance Win32_ComputerSystem` → `windows-rs` (NetGetJoinInformation) |
| 1.2.4 | SCCM installed check | `system.rs` → native | `Test-Path "$env:SystemRoot\CCM"` + `Get-Service CcmExec` → `std::fs` + `windows-rs` |

### Wave 1.3 — Move remote-tools PS to backend (Priority: High)
| # | Task | Current PS Location | Action |
|---|------|-------------------|--------|
| 1.3.1 | Migrate `remote-tools.tsx` inline PS | 15 PS strings in TSX | Create Rust commands, delete inline PS |
| 1.3.2 | Migrate `services.tsx` inline PS | PS service commands in TSX | Create Rust commands |
| 1.3.3 | Migrate `network.tsx` inline PS | ping/test commands | Create Rust commands |

---

## 🎯 Phase 2: Desktop Health — Full Native Rewrite (Week 2)

| # | Task | Current PS | Native Target |
|---|------|-----------|---------------|
| 2.1 | Firewall check | `Get-NetFirewallProfile` | `windows-rs` (NetFwPolicy2) |
| 2.2 | BitLocker status | `Get-BitLockerVolume` | `windows-rs` (Win32_EncryptableVolume) |
| 2.3 | Windows Defender | `Get-MpComputerStatus` | `windows-rs` (MpClient) |
| 2.4 | Windows Update status | `Get-WindowsUpdateLog` | CIM via Rust or WU API |
| 2.5 | Disk health (SMART) | `Get-StorageReliabilityCounter` | `windows-rs` (MSStorageDriver) |
| 2.6 | Pending reboot | Registry checks | `winreg` (already has pattern) |
| 2.7 | Large temp files | `Get-ChildItem $env:TEMP` | `std::fs` walk |
| 2.8 | Pagefile config | `Get-CimInstance Win32_PageFile` | `winreg` |
| 2.9 | Power plan | `powercfg /list` | `windows-rs` (PowerEnumerate) |
| 2.10 | Event log errors | `Get-WinEvent` | `windows-rs` (EvtQuery) — already exists in `etw_consumer.rs` |
| 2.11 | Time sync | `w32tm /query` | `windows-rs` (GetSystemTime) + NTP |
| 2.12 | DNS resolution | `Resolve-DnsName` | `std::net::lookup_host` |
| 2.13 | SMB shares | `Get-SmbShare` | `windows-rs` (NetShareEnum) |
| 2.14 | Print spooler | `Get-Service Spooler` | `windows-rs` (OpenSCManager) — already exists |

---

## 🎯 Phase 3: SCCM — Native WMI via windows-rs (Week 3)

| # | Task | Current PS | Native Target |
|---|------|-----------|---------------|
| 3.1 | Get collections | WMI `SMS_Collection` | `windows-rs` WMI (IWbemServices) |
| 3.2 | Get deployments | WMI `SMS_Deployment` | `windows-rs` WMI |
| 3.3 | Get updates | WMI `SMS_Update` | `windows-rs` WMI |
| 3.4 | Get compliance | WMI `SMS_CICompliance` | `windows-rs` WMI |
| 3.5 | Trigger actions | `Invoke-WMIMethod` | `windows-rs` WMI method |
| 3.6 | Get software inventory | WMI queries | `windows-rs` WMI |
| 3.7 | Get hardware inventory | WMI queries | `windows-rs` WMI |
| 3.8 | Get status messages | WMI `SMS_StatusMessage` | `windows-rs` WMI |

---

## 🎯 Phase 4: Active Directory — Native LDAP (Week 4)

| # | Task | Current PS | Native Target |
|---|------|-----------|---------------|
| 4.1 | Get-ADUser | `Get-ADUser` | LDAP via `windows-rs` (ADSI) |
| 4.2 | Get-ADComputer | `Get-ADComputer` | LDAP via `windows-rs` |
| 4.3 | Get-ADGroup | `Get-ADGroup` | LDAP via `windows-rs` |
| 4.4 | Get-ADGroupMember | `Get-ADGroupMember` | LDAP via `windows-rs` |
| 4.5 | Search-ADAccount | `Search-ADAccount` | LDAP via `windows-rs` |
| 4.6 | Set-ADUser/Computer | `Set-ADUser` / `Set-ADComputer` | LDAP via `windows-rs` |

---

## 🎯 Phase 5: Compliance, Entra/Intune, Network Monitor (Week 5)

| # | Task | Current PS | Native Target |
|---|------|-----------|---------------|
| 5.1 | Compliance queries | `compliance.rs` PS | Native audit API |
| 5.2 | Entra ID Graph | `entra_intune.rs` PS | Native REST + OAuth |
| 5.3 | Intune MDM | `entra_intune.rs` PS | Native REST API |
| 5.4 | Network monitor | `netmon.rs` PS | `windows-rs` (IP Helper) |
| 5.5 | Tray operations | `tray.rs` PS | `windows-rs` shell |

---

## 🎯 Phase 6: Fleet Remote Execution — Keep PS but Harden (Week 6)

Fleet remote execution (`Invoke-Command`, `Test-Connection` remote) is inherently a remote PS operation. Replace where possible:
- **6.1** `Test-Connection` remote → `ping` / ICMP via socket
- **6.2** `Invoke-Command` for catalog commands → Keep PS (remote WSMAN)
- **6.3** Batch ops / broker / playbook → Keep PS remote execution but add allowlist

---

## 📊 Progress Tracker

```
Phase 1 — Frontend PS → Backend      [░░░░░░░░░░░░░░░░░░░░]  0% (0/20 fix cmds + 3 files)
Phase 2 — Desktop Health Native       [░░░░░░░░░░░░░░░░░░░░]  0% (0/14 checks)
Phase 3 — SCCM Native WMI            [░░░░░░░░░░░░░░░░░░░░]  0% (0/8 commands)
Phase 4 — AD Native LDAP             [░░░░░░░░░░░░░░░░░░░░]  0% (0/6 commands)
Phase 5 — Compliance/Entra/Monitor   [░░░░░░░░░░░░░░░░░░░░]  0% (0/5 components)
Phase 6 — Fleet Remote Hardening     [░░░░░░░░░░░░░░░░░░░░]  0% (0/3 items)
```

---

## 🚨 Expected Outcomes

| Metric | Before | After |
|--------|--------|-------|
| `run_ps()` calls in Rust backend | ~34 | ~6 (remote PS only) |
| Inline PS strings in frontend | ~90+ | 0 |
| Build time (PS dependency) | High (PS execution overhead) | Low (native only) |
| Security (C-1 bypass via `require_allowlist: false`) | 34 bypasses | 0 |
| Test reliability | Flaky (PS parsing errors) | Deterministic (Rust types) |

---

## 📝 How We Execute

Per the Session Protocol in `.clinerules`:
1. Pick **first unchecked item** from Phase 1
2. Implement full working component (Rust backend + remove frontend PS + tests)
3. Run `npm run build` to verify
4. If passing, mark `[x]` and proceed to next item
5. Complete **exactly 4 items** per session, then Handoff