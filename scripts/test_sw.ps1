$64Path = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
$32Path = 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
$Apps = Get-ItemProperty -Path $64Path -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and $_.SystemComponent -ne 1 } | Select-Object DisplayName, DisplayVersion, Publisher, UninstallString, QuietUninstallString, @{Name='Is64Bit';Expression={$true}}
$Apps += Get-ItemProperty -Path $32Path -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and $_.SystemComponent -ne 1 } | Select-Object DisplayName, DisplayVersion, Publisher, UninstallString, QuietUninstallString, @{Name='Is64Bit';Expression={$false}}
Write-Host "Total apps: $($Apps.Count)"
$Apps | Sort-Object DisplayName | Select-Object -First 3 | ConvertTo-Json -Compress