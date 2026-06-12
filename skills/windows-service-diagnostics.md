# Skill: Windows Service Diagnostics

**Domain**: Windows System Administration
**Category**: Diagnostics
**Triggers**: "service not running", "service failed", "why did X stop", "check service Y", "service won't start"

## Purpose
Diagnose why a Windows service has failed, is not running, or won't start. This skill guides the systematic investigation of service failures using ShiroScout's PowerShell tools.

## Diagnostic Process

### Phase 1: Gather Service State
Run these diagnostics in order:

1. **Check current status**
   ```powershell
   Get-Service -Name "<ServiceName>" | Select-Object Name, DisplayName, Status, StartType
   ```
   - Status values: Running, Stopped, Paused, StartPending, StopPending
   - If StartType is "Disabled", the service cannot start until changed to Manual or Automatic

2. **Check service dependencies**
   ```powershell
   Get-Service -Name "<ServiceName>" -RequiredServices | Select-Object Name, Status
   ```
   - If any dependency is Stopped, restart it first, then the target service

3. **Check dependent services** (services that need this one)
   ```powershell
   Get-Service -Name "<ServiceName>" -DependentServices | Select-Object Name, Status
   ```
   - If dependents are in "StartPending", they're waiting for this service

### Phase 2: Investigate Failure Cause

4. **Check Event Log for service errors**
   ```powershell
   Get-WinEvent -LogName System -MaxEvents 50 | Where-Object { $_.ProviderName -eq "Service Control Manager" -and $_.Message -like "*<ServiceName>*" } | Select-Object TimeCreated, Id, LevelDisplayName, Message
   ```
   - Event ID 7034: Service terminated unexpectedly
   - Event ID 7031: Service terminated unexpectedly (with restart count)
   - Event ID 7036: Service entered stopped state
   - Event ID 7045: New service installed

5. **Check Application Event Log for related errors**
   ```powershell
   Get-WinEvent -LogName Application -MaxEvents 50 | Where-Object { $_.Message -like "*<ServiceName or related process>*" } | Select-Object TimeCreated, Id, LevelDisplayName, Message
   ```
   - Look for .NET runtime errors, access violations, or missing DLLs

6. **Check the service binary exists**
   ```powershell
   $svc = Get-CimInstance Win32_Service -Filter "Name='<ServiceName>'"
   Test-Path $svc.PathName
   ```
   - If PathName points to a missing executable, reinstall the service

### Phase 3: Common Root Causes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Status: Stopped, StartType: Disabled | Administrator disabled it | Set `StartType` to Automatic or Manual |
| Status: Stopped, dependency is also Stopped | Cascade failure | Start the dependency first |
| Started then immediately stopped | Crash on startup, corrupt config | Check Event Log Application for crash details |
| Stuck on StartPending | Deadlock, waiting for unavailable resource | Kill process and restart |
| "Access Denied" on start | Service account password expired or permissions changed | Check service account in services.msc |
| "Dependency service or group failed to start" | Missing dependency | Install or enable the dependency service |

### Phase 4: Safe Remediation (Always Confirm with User First)

7. **Restart a stopped service**
   ```powershell
   Restart-Service -Name "<ServiceName>" -Force
   ```
   Only use `-Force` if the service is hung.

8. **Change start type**
   ```powershell
   Set-Service -Name "<ServiceName>" -StartupType Automatic
   ```

9. **If all else fails, check Windows Update**
   - Some service failures are fixed by patches
   - Check for pending reboots: `Test-Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending"`

## When to Escalate
- Service repeatedly crashes after restart (3+ times in 24 hours)
- Service requires specialized vendor troubleshooting (SQL Server, Exchange, etc.)
- Service account or permission issues requiring domain admin
- DLL/component registration issues requiring DISM or SFC