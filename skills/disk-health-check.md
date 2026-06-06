# Skill: Disk Health & Space Analysis

**Domain**: Windows System Administration
**Category**: Diagnostics
**Triggers**: "disk full", "low disk space", "C drive almost full", "disk errors", "slow computer", "check disk health"

## Purpose
Diagnose disk health issues including low free space, failing drives, and performance degradation. This skill covers both space management and physical drive health.

## Diagnostic Process

### Phase 1: Space Analysis

1. **Check all drives' free space**
   ```powershell
   Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Select-Object DeviceID, 
       @{N='SizeGB';E={[math]::Round($_.Size/1GB, 1)}}, 
       @{N='FreeGB';E={[math]::Round($_.FreeSpace/1GB, 1)}}, 
       @{N='UsedPct';E={[math]::Round(($_.Size - $_.FreeSpace)/$_.Size*100, 1)}}
   ```
   - Warning: <20% free on any drive
   - Critical: <10% free on C: drive (Windows needs space for updates and pagefile)
   - Critical: <5% free on any drive (risk of file system corruption)

2. **Largest directories on a drive** (find space hogs)
   ```powershell
   Get-ChildItem -Path C:\ -Directory -ErrorAction SilentlyContinue | 
       ForEach-Object { 
           $size = (Get-ChildItem $_.FullName -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum 
           [PSCustomObject]@{Path=$_.Name; SizeGB=[math]::Round($size/1GB,2)}
       } | Sort-Object SizeGB -Descending | Select-Object -First 10
   ```
   Common space hogs: `C:\Windows\WinSxS`, `C:\Users\<name>\AppData`, `C:\Windows\Temp`

3. **Cleanup recommendations by size** (prioritized)
   | Location | Safe to Clean? | How |
   |----------|---------------|-----|
   | `C:\Windows\Temp` | ✅ Yes | `del /q C:\Windows\Temp\*` or Disk Cleanup |
   | `%TEMP%` | ✅ Yes | `del /q %TEMP%\*` |
   | Recycle Bin | ✅ Yes | `Clear-RecycleBin -Force` |
   | `C:\Windows\SoftwareDistribution\Download` | ✅ Yes (stops updates temporarily) | Stop Windows Update service first, then delete |
   | Windows.old | ✅ Yes (if past 10 days) | Disk Cleanup → "Previous Windows installations" |
   | `C:\Windows\WinSxS` | ⚠️ Partial | `Dism /online /Cleanup-Image /StartComponentCleanup` |
   | User profile AppData | ⚠️ Caution | Check with user first |
   | Program Files | ❌ No | Uninstall via Settings, not manual delete |

### Phase 2: Physical Disk Health (SMART)

4. **Check disk health status**
   ```powershell
   Get-PhysicalDisk | Select-Object FriendlyName, HealthStatus, OperationalStatus, MediaType, Size
   ```
   - HealthStatus values: Healthy, Warning, Unhealthy
   - **Warning** = SMART errors detected, backup now
   - **Unhealthy** = disk is failing, replace immediately

5. **Detailed SMART attributes** (requires admin)
   ```powershell
   Get-WmiObject -Namespace root\wmi -Class MSStorageDriver_FailurePredictStatus | Select-Object InstanceName, PredictFailure, Reason
   ```
   - `PredictFailure=True` = disk is predicting imminent failure

6. **Check for file system errors**
   ```powershell
   Get-Volume | Select-Object DriveLetter, FileSystem, HealthStatus, OperationalStatus, SizeRemaining
   ```
   - If HealthStatus is not "Healthy", run `Repair-Volume -DriveLetter X -OfflineScanAndFix`

### Phase 3: Performance Analysis

7. **Check disk queue length** (how many IO operations are waiting)
   ```powershell
   Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk | 
       Where-Object { $_.Name -ne "_Total" } | 
       Select-Object Name, 
           @{N='QueueLength';E={$_.CurrentDiskQueueLength}}, 
           @{N='DiskTimePct';E={$_.PercentDiskTime}}
   ```
   - Queue length > 2 consistently = disk is bottlenecked
   - PercentDiskTime > 90% = disk is saturated
   - For SSDs, queue length is less meaningful; focus on response time

8. **If disk is slow, identify what's using it**
   ```powershell
   Get-Process | Sort-Object IOReadBytes -Descending | 
       Select-Object -First 5 Name, Id, 
           @{N='ReadMB';E={[math]::Round($_.IOReadBytes/1MB,1)}}, 
           @{N='WriteMB';E={[math]::Round($_.IOWriteBytes/1MB,1)}}
   ```
   This shows cumulative IO — if a single process has terabytes of IO, it may be misbehaving.

### Phase 4: Common Issues & Fixes

| Symptom | Diagnosis | Fix |
|---------|-----------|-----|
| C: drive < 10% free | Space hog consuming disk | Run cleanup tools; identify and remove large files |
| C: drive < 5% free + Windows Update failing | No room for update staging | Free at least 10 GB; run Disk Cleanup as admin |
| Disk Health = Warning | SMART errors | Backup immediately; schedule disk replacement |
| File system errors in Event Log | NTFS corruption | `Repair-Volume -DriveLetter C -OfflineScanAndFix` (schedules boot-time scan on system drive) |
| Pagefile filling drive | Memory pressure | Increase RAM; move pagefile to different drive |
| VSS shadow copies filling drive | System Restore points | `vssadmin delete shadows /all` then reduce max size |
| WinSxS consuming 20+ GB | Component store bloat | `Dism /online /Cleanup-Image /StartComponentCleanup /ResetBase` |

### Phase 5: Safe Cleanup Commands (Always Confirm First)

9. **Run Disk Cleanup (automated)**
   ```powershell
   cleanmgr /sagerun:1
   ```
   This runs a pre-configured set of cleanup operations. Set up with `cleanmgr /sageset:1` first.

10. **Clear Windows Update cache**
    ```powershell
    Stop-Service wuauserv -Force
    Remove-Item -Path "C:\Windows\SoftwareDistribution\Download\*" -Recurse -Force
    Start-Service wuauserv
    ```

11. **Clear all user temp files** (CAUTION: may affect running apps)
    ```powershell
    Get-ChildItem -Path $env:TEMP -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    ```

## When to Escalate
- Physical disk showing SMART failure — escalate to hardware team for replacement
- File system corruption not fixed by Repair-Volume — may need data recovery
- Performance issue in virtualized environment — check hypervisor storage first
- RAID array degradation — requires storage admin intervention
- BitLocker-encrypted drive with errors — requires recovery key