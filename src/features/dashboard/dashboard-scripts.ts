// ─── Dashboard PowerShell Scripts ──────────────────────────────

/** Quick stats: OS, RAM, disk, uptime, BIOS, IP, current user */
export const STATS_PS = `
$os  = Get-CimInstance Win32_OperatingSystem
$tR  = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
$uR  = [math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB, 1)
$d   = Get-PSDrive C -ErrorAction SilentlyContinue
$dT  = if ($d) { [math]::Round(($d.Used + $d.Free) / 1GB) } else { 0 }
$dU  = if ($d) { [math]::Round($d.Used / 1GB) } else { 0 }
$up  = (Get-Date) - $os.LastBootUpTime
$cs  = Get-CimInstance Win32_ComputerSystem
$bio = Get-CimInstance Win32_BIOS
$ip  = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1).IPAddress
$un  = $cs.UserName -replace '.*\\\\',''
$lu  = Get-LocalUser $un -EA 0
$ll  = if ($lu -and $lu.LastLogon) { $lu.LastLogon.ToString('MMM dd HH:mm') } else { '' }
[PSCustomObject]@{
  totalRAM    = $tR
  usedRAM     = $uR
  diskTotalGB = $dT
  diskUsedGB  = $dU
  uptimeDays  = $up.Days
  uptimeHours = $up.Hours
  lastBoot    = $os.LastBootUpTime.ToString('MMM dd HH:mm')
  osCaption   = ($os.Caption -replace 'Microsoft Windows ','Windows ')
  loggedUser  = ($cs.UserName -replace '.*\\\\','')
  lastLogon   = $ll
  ipAddress   = if ($ip) { $ip } else { '' }
  serialNum   = $bio.SerialNumber
  manufacturer = $cs.Manufacturer
  model       = $cs.Model
  biosVer     = $bio.SMBIOSBIOSVersion
  biosDate    = $bio.ReleaseDate.ToString('yyyy-MM-dd')
} | ConvertTo-Json -Compress
`.trim();

/** Active issues scan: Spooler, disk, Windows Update, failed logons, Defender, event errors */
export const ISSUES_PS = `
$issues = @()
$spl = Get-Service Spooler -EA 0
if ($spl -and $spl.Status -ne 'Running') {
  $issues += [PSCustomObject]@{ label='Print Spooler stopped'; badge='Error'; variant='err' }
}
$d = Get-PSDrive C -EA 0
if ($d) {
  $pct = [math]::Round($d.Used / ($d.Used + $d.Free) * 100)
  if ($pct -gt 90) { $issues += [PSCustomObject]@{ label="High disk usage C: ($pct%)"; badge='Critical'; variant='err' } }
  elseif ($pct -gt 75) { $issues += [PSCustomObject]@{ label="High disk usage C: ($pct%)"; badge='Warning'; variant='warn' } }
}
if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') {
  $issues += [PSCustomObject]@{ label='Windows Update: reboot required'; badge='Pending'; variant='warn' }
}
try {
  $fail = (Get-WinEvent -LogName Security -MaxEvents 500 -EA 0 |
    Where-Object { $_.Id -eq 4625 -and $_.TimeCreated -gt (Get-Date).AddHours(-24) } |
    Measure-Object).Count
  if ($fail -ge 3) { $issues += [PSCustomObject]@{ label="Security: $fail failed logons (24h)"; badge='Alert'; variant='err' } }
  elseif ($fail -gt 0) { $issues += [PSCustomObject]@{ label="Security: $fail failed logon(s) (24h)"; badge='Note'; variant='warn' } }
} catch {}
try {
  $def = Get-MpComputerStatus -EA Stop
  $age = [math]::Round(((Get-Date) - $def.AntivirusSignatureLastUpdated).TotalDays)
  if ($age -gt 7) { $issues += [PSCustomObject]@{ label="Defender signatures $age days old"; badge='Outdated'; variant='err' } }
  elseif ($age -gt 3) { $issues += [PSCustomObject]@{ label="Defender signatures $age days old"; badge='Stale'; variant='warn' } }
  else { $issues += [PSCustomObject]@{ label='Defender definitions'; badge='Current'; variant='ok' } }
} catch { $issues += [PSCustomObject]@{ label='Defender status unknown'; badge='Unknown'; variant='info' } }
try {
  $evts = Get-WinEvent -FilterHashtable @{ LogName='Application','System'; Level=1,2; StartTime=(Get-Date).AddHours(-4) } -MaxEvents 100 -EA 0
  if ($evts) {
    $cnt  = ($evts | Measure-Object).Count
    $crit = ($evts | Where-Object { $_.Level -eq 1 } | Measure-Object).Count
    $lbl  = if ($crit -gt 0) { "$cnt events ($crit critical) in last 4h" } else { "$cnt errors in last 4h" }
    $var  = if ($crit -gt 0) { 'err' } else { 'warn' }
    $bdg  = if ($crit -gt 0) { 'Critical' } else { 'Errors' }
    $issues += [PSCustomObject]@{ label=$lbl; badge=$bdg; variant=$var }
  }
} catch {}
if ($issues.Count -eq 0) {
  $issues += [PSCustomObject]@{ label='No active issues detected'; badge='All Clear'; variant='ok' }
}
$issues | ConvertTo-Json -Compress
`.trim();