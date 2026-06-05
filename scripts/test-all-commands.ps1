# scripts/test-all-commands.ps1
# 
# Tests every PowerShell command used by the ShiroScout app.
# Produces a JSON pass/fail report. No third-party tools required.
#
# Usage: pwsh -File scripts/test-all-commands.ps1
# Output: test-reports/ps-cmdlet-report-YYYYMMDD-HHmmss.json

$ErrorActionPreference = 'Continue'
$script:ReportDir = Join-Path $PSScriptRoot '..' 'test-reports'
$null = New-Item -ItemType Directory -Force -Path $script:ReportDir

# ─── Result collector ────────────────────────────────────────────
$script:Results = [System.Collections.Generic.List[object]]::new()
$script:Started = Get-Date

function Test-Cmdlet {
    param(
        [string]$Name,           # Human-readable label
        [string]$Command,        # The PowerShell command to test
        [string]$Category,       # e.g. "cim", "service", "network", "disk"
        [string]$Mode = "safe",  # "safe" = run, "destructive" = -WhatIf, "external" = exe check
        [int]$TimeoutSecs = 15
    )

    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $status = "unknown"
    $errorMsg = ""
    $output = ""

    try {
        switch ($Mode) {
            "safe" {
                # Run the command and capture output/errors
                $job = Start-Job -ScriptBlock ([scriptblock]::Create($Command))
                $completed = Wait-Job $job -Timeout $TimeoutSecs
                if (-not $completed) {
                    Stop-Job $job
                    $status = "fail"
                    $errorMsg = "Timed out after $TimeoutSecs seconds"
                } else {
                    $result = Receive-Job $job 2>&1
                    $jobErrors = $job.ChildJobs | ForEach-Object { $_.Error } | Where-Object { $_ }
                    Remove-Job $job -Force
                    
                    if ($jobErrors) {
                        $status = "fail"
                        $errorMsg = ($jobErrors | Select-Object -First 1 | Out-String).Trim()
                    } else {
                        $status = "pass"
                        $output = if ($result) { "$($result.Count) objects returned" } else { "OK" }
                    }
                }
            }
            "destructive" {
                # Test with -WhatIf appended
                $testCmd = "$Command -WhatIf -ErrorAction Stop"
                $job = Start-Job -ScriptBlock ([scriptblock]::Create($testCmd))
                $completed = Wait-Job $job -Timeout $TimeoutSecs
                if (-not $completed) {
                    Stop-Job $job
                    $status = "fail"
                    $errorMsg = "Timed out"
                } else {
                    $null = Receive-Job $job 2>&1
                    $jobErrors = $job.ChildJobs | ForEach-Object { $_.Error } | Where-Object { $_ }
                    Remove-Job $job -Force
                    if ($jobErrors) {
                        $status = "fail"
                        $errorMsg = ($jobErrors | Select-Object -First 1 | Out-String).Trim()
                    } else {
                        $status = "pass"
                        $output = "WhatIf test"
                    }
                }
            }
            "external" {
                # Check if the external executable exists
                $exeName = ($Command -split '\s+')[0]
                $found = Get-Command $exeName -ErrorAction SilentlyContinue
                if ($found) {
                    $status = "pass"
                    $output = ($found.Source ?? $found.Name)
                } else {
                    $status = "fail"
                    $errorMsg = "Executable not found: $exeName"
                }
            }
            "skip" {
                $status = "skip"
                $output = "Destructive — skipped"
            }
        }
    } catch {
        $status = "fail"
        $errorMsg = $_.Exception.Message
    }

    $sw.Stop()
    $entry = [PSCustomObject]@{
        command     = $Name
        category    = $Category
        status      = $status
        error       = if ($errorMsg) { $errorMsg.Substring(0, [Math]::Min(500, $errorMsg.Length)) } else { "" }
        output      = "$output"
        duration_ms = $sw.ElapsedMilliseconds
    }
    $script:Results.Add($entry)

    $color = if ($status -eq "pass") { "Green" } elseif ($status -eq "fail") { "Red" } else { "Yellow" }
    Write-Host "  [$color] $status" -ForegroundColor $color -NoNewline
    Write-Host " — $Name ($($sw.ElapsedMilliseconds)ms)"
    if ($errorMsg) { Write-Host "         $errorMsg" -ForegroundColor DarkGray }
}

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: CIM / WMI Queries (Read-only)
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── CIM / WMI Queries ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Win32_OperatingSystem" -Command "Get-CimInstance Win32_OperatingSystem | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "Win32_ComputerSystem" -Command "Get-CimInstance Win32_ComputerSystem | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "Win32_Processor" -Command "Get-CimInstance Win32_Processor | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "Win32_BIOS" -Command "Get-CimInstance Win32_BIOS | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "Win32_PhysicalMemory" -Command "Get-CimInstance Win32_PhysicalMemory | Measure-Object | Select-Object Count" -Category "cim"
Test-Cmdlet -Name "Win32_VideoController" -Command "Get-CimInstance Win32_VideoController | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "Win32_BaseBoard" -Command "Get-CimInstance Win32_BaseBoard | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "Win32_LogicalDisk" -Command "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "Win32_StartupCommand" -Command "Get-CimInstance Win32_StartupCommand -ErrorAction SilentlyContinue | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "Win32_Service (CIM)" -Command "Get-CimInstance Win32_Service | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "Win32_Perf_Processor" -Command "Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -ErrorAction SilentlyContinue | Where-Object Name -eq '_Total' | Select-Object -First 1" -Category "cim"
Test-Cmdlet -Name "SoftwareLicensingProduct" -Command "Get-CimInstance SoftwareLicensingProduct -Filter `"Name like 'Windows%' and LicenseStatus = 1`" -ErrorAction SilentlyContinue | Select-Object -First 1" -Category "cim"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Network Cmdlets (Read-only)
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Network Cmdlets ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Get-NetIPAddress" -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object IPAddress -ne '127.0.0.1' | Select-Object -First 1" -Category "network"
Test-Cmdlet -Name "Get-NetAdapter" -Command "Get-NetAdapter | Where-Object Status -eq 'Up' | Select-Object -First 1" -Category "network"
Test-Cmdlet -Name "Get-NetIPConfiguration" -Command "Get-NetIPConfiguration | Where-Object IPv4DefaultGateway | Select-Object -First 1" -Category "network"
Test-Cmdlet -Name "Get-DnsClientServerAddress" -Command "Get-DnsClientServerAddress -AddressFamily IPv4 | Select-Object -First 1" -Category "network"
Test-Cmdlet -Name "Get-NetRoute (Default)" -Command "Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Select-Object -First 1" -Category "network"
Test-Cmdlet -Name "Test-NetConnection" -Command "Test-NetConnection localhost -Port 445 -WarningAction SilentlyContinue" -Category "network"
Test-Cmdlet -Name "Resolve-DnsName" -Command "Resolve-DnsName localhost -ErrorAction SilentlyContinue" -Category "network"
Test-Cmdlet -Name "Test-Connection (ping)" -Command "Test-Connection localhost -Count 1 -ErrorAction SilentlyContinue" -Category "network"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Network Repair (Destructive — test with WhatIf or skip)
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Network Repair ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Clear-DnsClientCache" -Command "Clear-DnsClientCache" -Category "network-repair" -Mode "destructive"
Test-Cmdlet -Name "ipconfig /flushdns" -Command "ipconfig /flushdns" -Category "network-repair" -Mode "external"
Test-Cmdlet -Name "netsh winsock reset" -Command "netsh winsock reset catalog" -Category "network-repair" -Mode "external"
Test-Cmdlet -Name "netsh int ip reset" -Command "netsh int ip reset" -Category "network-repair" -Mode "external"
Test-Cmdlet -Name "arp" -Command "arp -d" -Category "network-repair" -Mode "external"
Test-Cmdlet -Name "netstat" -Command "netstat -ano" -Category "network-repair" -Mode "external"
Test-Cmdlet -Name "Restart-NetAdapter" -Command "Restart-NetAdapter -Confirm:`$false" -Category "network-repair" -Mode "skip"
Test-Cmdlet -Name "ipconfig /release" -Command "ipconfig /release" -Category "network-repair" -Mode "external"
Test-Cmdlet -Name "ipconfig /renew" -Command "ipconfig /renew" -Category "network-repair" -Mode "external"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Services
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Services ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Get-Service" -Command "Get-Service | Select-Object -First 1" -Category "service"
Test-Cmdlet -Name "Start-Service" -Command "Start-Service -Name Spooler" -Category "service" -Mode "destructive"
Test-Cmdlet -Name "Stop-Service" -Command "Stop-Service -Name Spooler -Force" -Category "service" -Mode "destructive"
Test-Cmdlet -Name "Restart-Service" -Command "Restart-Service -Name Spooler -Force" -Category "service" -Mode "destructive"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Processes
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Processes ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Get-Process" -Command "Get-Process | Select-Object -First 1" -Category "process"
Test-Cmdlet -Name "Stop-Process" -Command "Stop-Process -Id `$PID" -Category "process" -Mode "destructive"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Disk & Storage
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Disk & Storage ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Get-PSDrive C:" -Command "Get-PSDrive C -ErrorAction SilentlyContinue" -Category "disk"
Test-Cmdlet -Name "Get-Disk" -Command "Get-Disk | Select-Object -First 1" -Category "disk"
Test-Cmdlet -Name "Get-Partition" -Command "Get-Partition -DriveLetter C -ErrorAction SilentlyContinue | Select-Object -First 1" -Category "disk"
Test-Cmdlet -Name "Get-Volume" -Command "Get-Volume -DriveLetter C -ErrorAction SilentlyContinue | Select-Object -First 1" -Category "disk"
Test-Cmdlet -Name "Get-StorageReliabilityCounter" -Command "Get-Disk | Select-Object -First 1 | Get-StorageReliabilityCounter -ErrorAction SilentlyContinue" -Category "disk"
Test-Cmdlet -Name "Optimize-Volume" -Command "Optimize-Volume -DriveLetter C -Analyze -ErrorAction SilentlyContinue" -Category "disk" -Mode "destructive"
Test-Cmdlet -Name "cleanmgr" -Command "cleanmgr" -Category "disk" -Mode "external"
Test-Cmdlet -Name "chkdsk" -Command "chkdsk" -Category "disk" -Mode "external"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Event Logs
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Event Logs ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Get-WinEvent (System)" -Command "Get-WinEvent -LogName System -MaxEvents 5 -ErrorAction SilentlyContinue | Measure-Object | Select-Object Count" -Category "events"
Test-Cmdlet -Name "Get-WinEvent (Application)" -Command "Get-WinEvent -LogName Application -MaxEvents 5 -ErrorAction SilentlyContinue | Measure-Object | Select-Object Count" -Category "events"
Test-Cmdlet -Name "Get-WinEvent (Security)" -Command "Get-WinEvent -LogName Security -MaxEvents 5 -ErrorAction SilentlyContinue | Measure-Object | Select-Object Count" -Category "events"
Test-Cmdlet -Name "Get-EventLog" -Command "Get-EventLog -LogName System -Newest 5 -ErrorAction SilentlyContinue | Measure-Object | Select-Object Count" -Category "events"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Security (Defender)
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Security ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Get-MpComputerStatus" -Command "Get-MpComputerStatus -ErrorAction SilentlyContinue" -Category "security"
Test-Cmdlet -Name "Start-MpScan" -Command "Start-MpScan -ScanType QuickScan" -Category "security" -Mode "destructive"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Software / Packages
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Software ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Get-Package" -Command "Get-Package | Select-Object -First 1" -Category "software"
Test-Cmdlet -Name "Uninstall-Package" -Command "Uninstall-Package -Name 'nonexistent-pkg' -Force" -Category "software" -Mode "destructive"
Test-Cmdlet -Name "HKLM Uninstall (registry)" -Command "Get-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Select-Object -First 1" -Category "software"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Users & Groups
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Users ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Get-LocalUser" -Command "Get-LocalUser | Select-Object -First 1" -Category "users"
Test-Cmdlet -Name "Get-LocalGroupMember" -Command "Get-LocalGroupMember -Group Administrators -ErrorAction SilentlyContinue | Select-Object -First 1" -Category "users"
Test-Cmdlet -Name "Enable-LocalUser" -Command "Enable-LocalUser -Name Guest" -Category "users" -Mode "destructive"
Test-Cmdlet -Name "Disable-LocalUser" -Command "Disable-LocalUser -Name Guest" -Category "users" -Mode "destructive"
Test-Cmdlet -Name "Set-LocalUser" -Command "Set-LocalUser -Name Guest -PasswordNeverExpires `$true" -Category "users" -Mode "destructive"
Test-Cmdlet -Name "net user" -Command "net user" -Category "users" -Mode "external"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Quick Fixes
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Quick Fixes ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Clear-RecycleBin" -Command "Clear-RecycleBin -Force" -Category "quick-fix" -Mode "destructive"
Test-Cmdlet -Name "sfc" -Command "sfc" -Category "quick-fix" -Mode "external"
Test-Cmdlet -Name "DISM" -Command "DISM" -Category "quick-fix" -Mode "external"
Test-Cmdlet -Name "winmgmt" -Command "winmgmt" -Category "quick-fix" -Mode "external"
Test-Cmdlet -Name "klist" -Command "klist" -Category "quick-fix" -Mode "external"
Test-Cmdlet -Name "regsvr32" -Command "regsvr32" -Category "quick-fix" -Mode "external"
Test-Cmdlet -Name "Get-PrintJob" -Command "Get-PrintJob -PrinterName * -ErrorAction SilentlyContinue" -Category "quick-fix"
Test-Cmdlet -Name "Remove-PrintJob" -Command "Remove-PrintJob -PrinterName * -ErrorAction SilentlyContinue" -Category "quick-fix" -Mode "destructive"
Test-Cmdlet -Name "net stop/start (wuauserv)" -Command "net stop wuauserv" -Category "quick-fix" -Mode "external"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Group Policy
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Group Policy ──" -ForegroundColor Cyan

Test-Cmdlet -Name "gpresult" -Command "gpresult" -Category "gpo" -Mode "external"
Test-Cmdlet -Name "gpupdate" -Command "gpupdate" -Category "gpo" -Mode "external"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Windows Update (COM)
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Windows Update ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Microsoft.Update.Session (COM)" -Command "`$session = New-Object -ComObject Microsoft.Update.Session -ErrorAction Stop; `$session.CreateUpdateSearcher().QueryHistory(0,1)" -Category "windows-update"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Startup / Registry
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Startup ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Set-ItemProperty (registry)" -Command "Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' -Name 'Hidden' -Value 1 -ErrorAction SilentlyContinue" -Category "startup" -Mode "destructive"
Test-Cmdlet -Name "Remove-ItemProperty (registry)" -Command "Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' -Name 'NonExistentKey' -ErrorAction SilentlyContinue" -Category "startup" -Mode "destructive"
Test-Cmdlet -Name "schtasks" -Command "schtasks" -Category "startup" -Mode "external"

# ═══════════════════════════════════════════════════════════════
#  CATEGORY: Environment
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Environment ──" -ForegroundColor Cyan

Test-Cmdlet -Name "Ping (ICMP)" -Command "Test-Connection localhost -Count 1" -Category "env"
Test-Cmdlet -Name "TCP port test" -Command "Test-NetConnection localhost -Port 445 -WarningAction SilentlyContinue" -Category "env"
Test-Cmdlet -Name "WSMan test" -Command "Test-WSMan -ComputerName localhost -ErrorAction SilentlyContinue" -Category "env"
Test-Cmdlet -Name "RDP registry check" -Command "Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server' -Name fDenyTSConnections -ErrorAction SilentlyContinue" -Category "env"

# ═══════════════════════════════════════════════════════════════
#  REPORT GENERATION
# ═══════════════════════════════════════════════════════════════
Write-Host "`n── Generating Report ──" -ForegroundColor Cyan

$passed  = ($script:Results | Where-Object { $_.status -eq "pass" }).Count
$failed  = ($script:Results | Where-Object { $_.status -eq "fail" }).Count
$skipped = ($script:Results | Where-Object { $_.status -eq "skip" }).Count
$total   = $script:Results.Count
$elapsed = [math]::Round(((Get-Date) - $script:Started).TotalSeconds, 1)

$report = [PSCustomObject]@{
    generated   = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ss')
    hostname    = $env:COMPUTERNAME
    ps_version  = $PSVersionTable.PSVersion.ToString()
    summary     = [PSCustomObject]@{
        total    = $total
        passed   = $passed
        failed   = $failed
        skipped  = $skipped
        duration_s = $elapsed
    }
    results     = $script:Results
}

$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$reportPath = Join-Path $script:ReportDir "ps-cmdlet-report-$timestamp.json"
$report | ConvertTo-Json -Depth 4 | Out-File -FilePath $reportPath -Encoding UTF8

Write-Host "`n═══ RESULTS ═══" -ForegroundColor Cyan
Write-Host "  Total:   $total" -ForegroundColor White
Write-Host "  Passed:  $passed" -ForegroundColor Green
Write-Host "  Failed:  $failed" -ForegroundColor Red
Write-Host "  Skipped: $skipped" -ForegroundColor Yellow
Write-Host "  Time:    ${elapsed}s" -ForegroundColor Gray
Write-Host "`n  Report: $reportPath" -ForegroundColor Cyan

if ($failed -gt 0) {
    Write-Host "`n── FAILED COMMANDS ──" -ForegroundColor Red
    $script:Results | Where-Object { $_.status -eq "fail" } | ForEach-Object {
        Write-Host "  ✗ $($_.command)" -ForegroundColor Red
        if ($_.error) { Write-Host "    $($_.error)" -ForegroundColor DarkRed }
    }
}