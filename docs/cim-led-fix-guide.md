# ShiroScout — Complete CIM* LED Fix Guide

> **Problem:** After running the initial `shiroscout-client-config.ps1` on the target machine, CIM-WinRM and/or CIM-DCOM LEDs remain red even when other LEDs (DNS, ICMP, SMB, RDP, DCOM port, WSMan) show green.

> **Root Cause:** The initial config script was missing 4 critical steps required for CIM (WMI over WinRM/DCOM) to work across non-domain machines. This guide documents every step needed to make ALL 9 readiness LEDs green.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Prerequisites](#2-prerequisites)
3. [Step 1: Configure the TARGET Machine](#3-step-1-configure-the-target-machine)
4. [Step 2: Configure the SHIROSCOUT Machine (Your PC)](#4-step-2-configure-the-shiroscout-machine-your-pc)
5. [Step 3: Reboot the Target Machine](#5-step-3-reboot-the-target-machine)
6. [Step 4: Verify Each LED](#6-step-4-verify-each-led)
7. [Troubleshooting by LED](#7-troubleshooting-by-led)
8. [Appendix: Complete Scripts](#8-appendix-complete-scripts)

---

## 1. Architecture Overview

### What Each LED Actually Tests

| LED | What It Proves | Protocol | Port/Source |
|-----|---------------|----------|-------------|
| **DNS** | Hostname resolves to an IP | DNS | UDP 53 |
| **ICMP** | Machine responds to ping | ICMP v4 | Protocol 1 |
| **SMB** | TCP port 445 open | SMB over TCP | TCP 445 |
| **RDP** | TCP port 3389 open | RDP | TCP 3389 |
| **WinRM** | TCP port 5985 open | WinRM HTTP | TCP 5985 |
| **DCOM** | TCP port 135 open | RPC Endpoint Mapper | TCP 135 |
| **WSMan** | WinRM service responds to `Test-WSMan` | WS-Management | TCP 5985 (requires WinRM responder) |
| **CIM-WinRM** | `Get-CimInstance` succeeds over WinRM | WMI over WS-Management | TCP 5985 + WinRM auth |
| **CIM-DCOM** | `Get-CimInstance` succeeds over DCOM | WMI over DCOM/RPC | TCP 135 + Dynamic RPC (49152-65535) |

### Why CIM* LEDs Stay Red

Two different protocols, two different failure modes:

**CIM-WinRM (red):**
- Target machine: `LocalAccountTokenFilterPolicy` missing → "Access Denied" (0x80070005)
- Target machine: WinRM Basic auth disabled → connection rejected
- Local machine: TrustedHosts not set → WinRM refuses to connect

**CIM-DCOM (red):**
- Target machine: DCOM not enabled in registry
- Target machine: WMI firewall rules not active
- Target machine: RPC dynamic ports blocked (e.g., on corporate firewalls)
- Local machine: No credential cache → DCOM auth fails

---

## 2. Prerequisites

- **Windows 10/11** on both target and ShiroScout machine
- **Administrator access** on both machines
- **Network connectivity** between machines (same subnet or routable)
- **PowerShell 7.x** (recommended) or PowerShell 5.1

---

## 3. Step 1: Configure the TARGET Machine

Run the **revised** `shiroscout-client-config.ps1` on the target machine **as Administrator**. This script now includes all missing steps.

### What the Revised Script Does (Step by Step)

#### 3.1 Enable ICMP (Ping) Response
```powershell
Enable-NetFirewallRule -DisplayName "Core Networking - Echo Request (ICMPv4-In)"
```
- **LED affected:** ICMP
- **Why:** Allows the target to respond to ping requests
- **Verify:** `ping <target>` from ShiroScout machine

#### 3.2 Enable SMB (File Sharing)
```powershell
Set-Service -Name LanmanServer -StartupType Automatic
Start-Service -Name LanmanServer
Enable-NetFirewallRule -DisplayGroup "File and Printer Sharing"
```
- **LED affected:** SMB
- **Why:** Opens TCP 445 for SMB file/print sharing
- **Verify:** `Test-NetConnection <target> -Port 445`

#### 3.3 Enable RDP (Remote Desktop)
```powershell
Set-ItemProperty -Path 'HKLM:\System\CurrentControlSet\Control\Terminal Server' -Name "fDenyTSConnections" -Value 0
Set-Service -Name TermService -StartupType Automatic
Start-Service -Name TermService
Enable-NetFirewallRule -DisplayGroup "Remote Desktop"
```
- **LED affected:** RDP
- **Why:** Opens TCP 3389
- **Verify:** `Test-NetConnection <target> -Port 3389`

#### 3.4 Enable WinRM + WSMan (PowerShell Remoting) ⚠️ EXPANDED
```powershell
# Step 4a: Enable PowerShell Remoting (creates WinRM listener + opens firewall)
Enable-PSRemoting -Force

# Step 4b: Force open WinRM firewall rules (needed for Public network profile)
Enable-NetFirewallRule -DisplayGroup "Windows Remote Management" -ErrorAction SilentlyContinue

# Step 4c: Ensure WinRM service is running
Set-Service -Name WinRM -StartupType Automatic
Start-Service -Name WinRM

# Step 4d: ⭐ NEW — Enable Basic Authentication (REQUIRED for workgroup)
# Workgroup/non-domain machines MUST use Basic auth over WinRM
# NOTE: Use the WSMan PowerShell provider, NOT the winrm.exe command-line tool
# (winrm.exe's @{} syntax conflicts with PowerShell's splatting operator)
Set-Item WSMan:\localhost\Service\Auth\Basic -Value $true
Set-Item WSMan:\localhost\Client\Auth\Basic -Value $true

# Step 4e: ⭐ NEW — Allow Unencrypted Traffic (REQUIRED for workgroup without HTTPS)
# Without this, WinRM refuses connections from non-domain machines
Set-Item WSMan:\localhost\Service\AllowUnencrypted -Value $true

# Step 4f: ⭐ NEW — Set MaxEnvelopeSize (prevents large WMI queries from failing)
Set-Item WSMan:\localhost\MaxEnvelopeSizekb -Value 2048

# Step 4g: Restart WinRM to apply changes
Restart-Service -Name WinRM -Force
```
- **LEDs affected:** WinRM, WSMan, CIM-WinRM
- **Why steps 4d-4e are critical:** On a domain-joined machine, Kerberos handles authentication automatically. On workgroup machines, WinRM requires Basic auth (username/password sent over the wire). Without enabling it, `Get-CimInstance -ComputerName <target>` returns "Access Denied" even though the port is open and the service is listening.
- **Security note:** AllowUnencrypted=true means traffic is sent as plaintext. For production, configure HTTPS (port 5986) with certificates instead.
- **Verify:** `Test-WSMan -ComputerName <target>`

#### 3.5 Enable DCOM + CIM-DCOM (Legacy WMI) ⚠️ EXPANDED
```powershell
# Step 5a: Enable DCOM globally
Set-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Ole" -Name "EnableDCOM" -Value "Y"

# Step 5b: Enable WMI firewall rules (opens port 135 + WMI traffic)
Enable-NetFirewallRule -DisplayGroup "Windows Management Instrumentation (WMI)"

# Step 5c: Enable Remote Administration rules (RPC Endpoint Mapper)
Enable-NetFirewallRule -DisplayGroup "Remote Administration" -ErrorAction SilentlyContinue

# Step 5d: ⭐ NEW — Open RPC Dynamic Ports (REQUIRED for DCOM)
# DCOM does NOT use only port 135. Port 135 is just the RPC Endpoint Mapper.
# The actual WMI/DCOM communication happens on randomly assigned ports
# in the high range (49152-65535 on modern Windows).
New-NetFirewallRule -DisplayName "RPC Dynamic Ports (DCOM/WMI)" `
  -Direction Inbound -Protocol TCP -LocalPort 49152-65535 -Action Allow

# Step 5e: ⭐ NEW — Add explicit RPC Endpoint Mapper rule (belt and suspenders)
New-NetFirewallRule -DisplayName "RPC Endpoint Mapper (DCOM)" `
  -Direction Inbound -Protocol TCP -LocalPort 135 -Action Allow

# Step 5f: Ensure required services are running
Set-Service -Name RpcSs -StartupType Automatic   # Remote Procedure Call (RPC)
Start-Service -Name RpcSs
Set-Service -Name RpcEptMapper -StartupType Automatic  # RPC Endpoint Mapper
Start-Service -Name RpcEptMapper
Set-Service -Name Winmgmt -StartupType Automatic  # Windows Management Instrumentation
Start-Service -Name Winmgmt
```
- **LEDs affected:** DCOM, CIM-DCOM
- **Why step 5d is critical:** The readiness check tests TCP 135 and reports it as "DCOM port open". But when it then tries to create a DCOM session via `New-CimSession -Protocol Dcom`, the actual WMI data transfer happens on a RANDOM high port. If the firewall blocks the dynamic range, the session creation succeeds (port 135 is open) but the data query (`Get-CimInstance -CimSession $session`) fails silently.
- **Verify:** See Step 6 below.

#### 3.6 ⭐ NEW — Set LocalAccountTokenFilterPolicy (REQUIRED for remote CIM)
```powershell
# This is the single most common fix for "Access Denied" on remote WMI/CIM
New-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' `
  -Name LocalAccountTokenFilterPolicy -Value 1 -PropertyType DWord -Force
```
- **LEDs affected:** CIM-WinRM, CIM-DCOM
- **Why this matters:** On Windows Vista and later, when a user connects to a remote machine using a **local** (non-domain) account with administrative privileges, UAC strips the administrator token. The remote connection runs with a filtered token (standard user), not an elevated admin token. This causes "Access Denied" (0x80070005) on ANY WMI/CIM operation, even when:
  - The account IS a local Administrator
  - The password is correct
  - WinRM is responding to `Test-WSMan`
  - Port 5985 is open

  `LocalAccountTokenFilterPolicy = 1` disables this filtering, allowing remote admin connections to pass through with full admin rights.

- **⚠️ Security warning:** This reduces security by allowing any local admin account to connect remotely without token filtering. For production, consider:
  - Using domain accounts (Kerberos bypasses this issue)
  - Creating separate admin accounts with "Access this computer from the network" rights
  - Using Windows Defender Firewall to restrict which IPs can connect
- **⚠️ REBOOT REQUIRED:** This registry change does NOT take effect until the machine is restarted. No service restart will apply it.

#### 3.7 ⭐ NEW — Set Network Profile to Private
```powershell
# If the network profile is "Public", Windows Firewall will ignore ALL
# "Private" and "Domain" firewall rules, even if explicitly enabled.
$profile = Get-NetConnectionProfile
if ($profile.NetworkCategory -ne "Private") {
  Set-NetConnectionProfile -InterfaceIndex $profile.InterfaceIndex -NetworkCategory Private
}
```
- **LEDs affected:** All (especially WinRM, CIM-WinRM, CIM-DCOM)
- **Why this matters:** When you run `Enable-NetFirewallRule -DisplayGroup "Windows Remote Management"`, it only enables the rule for the **current network profile**. If the network is "Public", the "Windows Remote Management (HTTP-In)" rule is only active for the Public profile. BUT, many Windows security hardening configurations and group policies disable WinRM rules on Public networks. Setting the network to Private avoids this entire class of issues.

#### 3.8 Verification Tests
The revised script now runs verification tests after each section and a full battery at the end:

```powershell
# After WinRM section:
$wsmanResult = Test-WSMan -ComputerName $env:COMPUTERNAME -ErrorAction SilentlyContinue
Write-Host "  [TEST] Test-WSMan (self): $(if ($wsmanResult) {'PASS'} else {'FAIL'})"

# After DCOM section:
try {
  $cimDcom = Get-CimInstance -ClassName Win32_ComputerSystem -ErrorAction Stop
  Write-Host "  [TEST] CIM/WMI (local): PASS"
} catch { Write-Host "  [TEST] CIM/WMI (local): FAIL - $($_.Exception.Message)" }
```

---

## 4. Step 2: Configure the SHIROSCOUT Machine (Your PC)

**This is the "TrustedHosts Trap"** — even after the target machine is fully configured, your ShiroScout app will refuse WinRM connections to any non-domain machine unless TrustedHosts is configured.

Run the NEW `shiroscout-local-config.ps1` on your ShiroScout machine (where the app runs) **as Administrator**:

```powershell
# ============================================================
# ShiroScout Local Machine Configuration
# Run this on the machine where the ShiroScout app runs.
# ============================================================

# 1. Configure TrustedHosts — allows WinRM to connect to ANY host
#    Security note: You can restrict this to a subnet or specific IPs.
#    Examples:
#      - "*" (any host) — use for lab/testing
#      - "192.168.1.*" (subnet) — tighter
#      - "192.168.1.100,192.168.1.101" (specific hosts)
$currentTh = Get-Item WSMan:\localhost\Client\TrustedHosts
if ($currentTh.Value -ne "*") {
  Set-Item WSMan:\localhost\Client\TrustedHosts -Value "*" -Force
  Write-Host "[+] TrustedHosts set to *" -ForegroundColor Green
} else {
  Write-Host "[*] TrustedHosts already configured" -ForegroundColor Yellow
}

# 2. Enable Basic auth on CLIENT side (allows outbound Basic auth)
# NOTE: Use WSMan PS provider, NOT winrm.exe (avoids @{} parsing conflict)
Set-Item WSMan:\localhost\Client\Auth\Basic -Value $true

# 3. Verify WinRM client is properly configured
$th = Get-Item WSMan:\localhost\Client\TrustedHosts
Write-Host "[INFO] TrustedHosts: $($th.Value)" -ForegroundColor Cyan
```

**LEDs affected:** CIM-WinRM

**Why this is mandatory:** WinRM on the client machine maintains a list of "trusted" hosts it will connect to. Any host not on this list is summarily rejected — no connection attempt is even made. On a domain-joined machine, this list is managed by Group Policy. On a workgroup machine, it's empty by default. Setting it to `*` tells WinRM "connect to any host". Without this, `Get-CimInstance -ComputerName <target>` returns:

```
Get-CimInstance : WinRM cannot complete the operation. Verify that the specified computer name is valid, that the computer is accessible over the network, and that a firewall exception for the WinRM service is enabled on the target computer. By default, WinRM firewall exceptions for public profiles limit access to remote computers within the same local subnet.
```

This error message is notoriously misleading — it says "firewall exception" when the real problem is TrustedHosts.

---

## 5. Step 3: Reboot the Target Machine

**This is NOT optional.** The `LocalAccountTokenFilterPolicy` registry change only takes effect after reboot. No service restart can apply it.

```
Restart-Computer -Force
```

To verify the change took effect after reboot:
```powershell
Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' `
  -Name LocalAccountTokenFilterPolicy
```
Should return: `LocalAccountTokenFilterPolicy = 1`

---

## 6. Step 4: Verify Each LED

After both scripts have run and the target has rebooted, test each LED from the **ShiroScout machine** using these commands:

### 6.1 DNS
```powershell
[System.Net.Dns]::GetHostAddresses("<target>")
```
**Expected:** Returns one or more IP addresses
**Failure:** Exception — "No such host is known"

### 6.2 ICMP
```powershell
Test-Connection -ComputerName "<target>" -Count 1 -Quiet -TimeoutMilliSecs 1000
```
**Expected:** `$true`
**Failure:** `$false` — check firewall on target

### 6.3 SMB (Port 445)
```powershell
$tcp = New-Object System.Net.Sockets.TcpClient; $tcp.BeginConnect("<target>", 445, $null, $null); $tcp.AsyncWaitHandle.WaitOne(1000) -and $tcp.Connected
```
**Expected:** `$true`
**Failure:** `$false` — check "File and Printer Sharing" firewall rule

### 6.4 RDP (Port 3389)
```powershell
$tcp = New-Object System.Net.Sockets.TcpClient; $tcp.BeginConnect("<target>", 3389, $null, $null); $tcp.AsyncWaitHandle.WaitOne(1000) -and $tcp.Connected
```
**Expected:** `$true`
**Failure:** `$false` — check "Remote Desktop" firewall rule + fDenyTSConnections registry

### 6.5 WinRM (Port 5985)
```powershell
$tcp = New-Object System.Net.Sockets.TcpClient; $tcp.BeginConnect("<target>", 5985, $null, $null); $tcp.AsyncWaitHandle.WaitOne(1000) -and $tcp.Connected
```
**Expected:** `$true`
**Failure:** `$false` — check WinRM service + "Windows Remote Management" firewall rule

### 6.6 DCOM (Port 135)
```powershell
$tcp = New-Object System.Net.Sockets.TcpClient; $tcp.BeginConnect("<target>", 135, $null, $null); $tcp.AsyncWaitHandle.WaitOne(1000) -and $tcp.Connected
```
**Expected:** `$true`
**Failure:** `$false` — check "Windows Management Instrumentation (DCOM-In)" firewall rule + RPC Endpoint Mapper service

### 6.7 WSMan (WinRM functional)
```powershell
Test-WSMan -ComputerName "<target>" -ErrorAction Stop
```
**Expected:** Returns a `WSManIdentity` object with `ProductVersion`, `ProtocolVersion`, etc.
**Failure:** Exception — see troubleshooting below

### 6.8 CIM-WinRM (WMI over WinRM) ⭐ The critical test
```powershell
Get-CimInstance -ClassName Win32_ComputerSystem -ComputerName "<target>" -ErrorAction Stop
```
**Expected:** Returns computer system info (model, manufacturer, RAM, domain, etc.)
**Failure:** Three possible errors with three different fixes:

| Error | Root Cause | Fix |
|-------|-----------|-----|
| `Access is denied (0x80070005)` | LocalAccountTokenFilterPolicy missing | Set registry key + reboot target |
| `WinRM cannot complete the operation` | TrustedHosts not set | Configure TrustedHosts on ShiroScout machine |
| `The WS-Management service cannot process the request` | Basic auth disabled / AllowUnencrypted not set | Configure WinRM auth on target |

### 6.9 CIM-DCOM (WMI over DCOM)
```powershell
$option = New-CimSessionOption -Protocol Dcom
$session = New-CimSession -ComputerName "<target>" -SessionOption $option -ErrorAction Stop
Get-CimInstance -ClassName Win32_ComputerSystem -CimSession $session -ErrorAction Stop
Remove-CimSession $session
```
**Expected:** Returns computer system info
**Failure:** Two possible errors:

| Error | Root Cause | Fix |
|-------|-----------|-----|
| `Access is denied (0x80070005)` | LocalAccountTokenFilterPolicy missing, OR DCOM permissions | Set registry + reboot, OR configure DCOM security |
| `Cannot connect (0x800706BA)` | RPC/DCOM firewall blocked | Check port 135 + dynamic ports 49152-65535 |

---

## 7. Troubleshooting by LED

### 🔴 CIM-WinRM Red, Everything Else Green

**This is the most common scenario** — DNS, ICMP, SMB, RDP, WinRM port, DCOM port, and WSMan all green, but CIM-WinRM stays red.

**Most likely cause (90% of cases):** `LocalAccountTokenFilterPolicy` not set on the **target** machine.

**Fix:**
1. Run the revised `shiroscout-client-config.ps1` on the target
2. **Reboot the target** (this is mandatory)
3. Verify: `Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name LocalAccountTokenFilterPolicy` returns 1

**If still red after reboot:**

| Check This | Command | Expected | If Wrong |
|-----------|---------|----------|----------|
| TrustedHosts on YOUR machine | `Get-Item WSMan:\localhost\Client\TrustedHosts` | `*` or your target IP | Run `shiroscout-local-config.ps1` on YOUR machine |
| WinRM Basic auth on target | `winrm get winrm/config/service/auth` | `Basic = true` | Run revised config script on target |
| AllowUnencrypted on target | `winrm get winrm/config/service` | `AllowUnencrypted = true` | Run revised config script on target |
| WinRM listener exists on target | `winrm enumerate winrm/config/Listener` | At least one listener on HTTP (5985) | `Enable-PSRemoting -Force` on target |
| WinRM service running on target | `Get-Service WinRM` | `Running` | `Start-Service WinRM` on target |

### 🔴 CIM-DCOM Red, DCOM Port 135 Green

**This is the second most common scenario** — TCP port 135 shows green (the readiness TCP probe passes) but the actual DCOM session fails.

**Most likely cause:** RPC dynamic ports (49152-65535) are blocked by firewall on the target.

**Fix:**
1. Verify the target has the RPC dynamic ports rule:
   ```powershell
   Get-NetFirewallRule -DisplayName "RPC Dynamic Ports (DCOM/WMI)"
   ```
2. If missing, add it:
   ```powershell
   New-NetFirewallRule -DisplayName "RPC Dynamic Ports (DCOM/WMI)" `
     -Direction Inbound -Protocol TCP -LocalPort 49152-65535 -Action Allow
   ```
3. On a **corporate network**, your network firewall may block these high ports. Test from your ShiroScout machine:
   ```powershell
   Test-NetConnection <target> -Port 49152
   ```
4. If corporate firewall blocks the high ports, you have three options:
   - **Option A:** Restrict DCOM to a specific port range via registry (advanced)
   - **Option B:** Use WinRM/CIM-WinRM instead (WMI over WinRM uses only port 5985)
   - **Option C:** Contact your network team to open 49152-65535

### 🔴 CIM-DCOM Red, DCOM Port 135 Red

**Most likely cause:** WMI firewall rules not enabled, or RPC services not running.

**Fix:**
```powershell
Enable-NetFirewallRule -DisplayGroup "Windows Management Instrumentation (WMI)"
Get-Service RpcSs, RpcEptMapper, Winmgmt | Start-Service
```

### 🔴 CIM-DCOM Red with "Access Denied" Error

**Most likely cause:** DCOM permissions not configured for remote access.

**Fix:**
```powershell
# Enable DCOM remote access via registry
Set-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Ole" -Name "EnableDCOM" -Value "Y"

# The above registry key + LocalAccountTokenFilterPolicy usually fixes this.
# If still failing, check DCOM launch/access permissions via dcomcnfg:
#   dcomcnfg → Component Services → Computers → My Computer → Properties → COM Security
# Under "Access Permissions" → "Edit Limits" → Add "Authenticated Users" with Remote Access
```

### 🔴 WSMan Green But CIM-WinRM Red

This means `Test-WSMan` succeeds (WinRM service is responding) but `Get-CimInstance` fails. This is 100% a **LocalAccountTokenFilterPolicy** issue.

### 🔴 WinRM Port Green But WSMan Red

This means port 5985 is open but WinRM is not responding on it. This is unusual — if the port is open, WinRM should respond.

**Check:**
```powershell
# On the target machine, check WinRM listener
winrm enumerate winrm/config/Listener

# Check if WinRM service is running
Get-Service WinRM
```

### 🔴 Multiple LEDs Red (Not Just CIM*)

If DNS, ICMP, SMB, RDP, WinRM, and DCOM are all red, you have a **network connectivity** issue, not a configuration issue. Check:
1. Can you ping the target at all?
2. Is the target powered on?
3. Are you on the same subnet or is there a router in between?
4. Is there a corporate firewall blocking all traffic?

---

## 8. Appendix: Complete Scripts

### 8.1 Revised `shiroscout-client-config.ps1` (Target Machine)

The complete revised script is at `C:\Powershell-React-Material-Dashboard\shiroscout-client-config.ps1`. It has been updated to include all missing steps documented above.

### 8.2 New `shiroscout-local-config.ps1` (ShiroScout Machine)

This new script is at `C:\Powershell-React-Material-Dashboard\shiroscout\docs\shiroscout-local-config.ps1`. It configures TrustedHosts and WinRM client auth on the machine running the ShiroScout app.

### 8.3 Execution Order

```
1. Run shiroscout-client-config.ps1 on TARGET machine (as Admin)
2. REBOOT the target machine
3. Run shiroscout-local-config.ps1 on YOUR machine (as Admin)
4. Click "Discover" in ShiroScout
5. All 9 LEDs should be green
```

---

## Quick Reference Card

| LED | Service | Firewall Rule | Registry Key | Extra Config |
|-----|---------|---------------|-------------|-------------|
| DNS | DNS Client | Core Networking | — | — |
| ICMP | — | Core Networking - Echo Request | — | — |
| SMB | LanmanServer | File and Printer Sharing | — | — |
| RDP | TermService | Remote Desktop | `fDenyTSConnections = 0` | — |
| WinRM | WinRM | Windows Remote Management | — | Enable-PSRemoting |
| DCOM | RpcSs, RpcEptMapper | WMI (DCOM-In) + Remote Admin | `EnableDCOM = Y` | RPC dynamic ports |
| WSMan | WinRM | Windows Remote Management | — | Enable-PSRemoting |
| **CIM-WinRM** | WinRM | Windows Remote Management | `LocalAccountTokenFilterPolicy = 1` | Basic auth + AllowUnencrypted + **TrustedHosts** |
| **CIM-DCOM** | Winmgmt, RpcSs | WMI (WMI-In + ASync-In) + RPC dynamic | `LocalAccountTokenFilterPolicy = 1` + `EnableDCOM = Y` | DCOM permissions |

---

*Document version 1.0 — Last updated 2026-06-20*