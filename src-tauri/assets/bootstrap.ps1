# ShiroScout Bootstrap Script
# Uses $TargetHost and $Credential set by the calling wrapper.
# Remotely enables WinRM, sets LocalAccountTokenFilterPolicy, and sets network to Private.
# Requires existing admin credentials on the target.

$ErrorActionPreference = "Stop"

$result = @{ Steps = @(); Success = $true }

# 1. Enable WinRM
try {
    $output = Invoke-Command -ComputerName $TargetHost -Credential $Credential -ScriptBlock {
        Enable-PSRemoting -Force -SkipNetworkProfileCheck 4>&1 2>&1 | Out-String
    } -ErrorAction Stop
    $result.Steps += "Enabled PSRemoting"
} catch {
    $result.Steps += "Failed to enable PSRemoting: $($_.Exception.Message)"
    $result.Success = $false
}

# 2. Set LocalAccountTokenFilterPolicy (allows remote UAC bypass for admins)
try {
    Invoke-Command -ComputerName $TargetHost -Credential $Credential -ScriptBlock {
        $path = "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System"
        $existing = Get-ItemProperty -Path $path -Name "LocalAccountTokenFilterPolicy" -ErrorAction SilentlyContinue
        if (-not $existing -or $existing.LocalAccountTokenFilterPolicy -ne 1) {
            New-ItemProperty -Path $path -Name "LocalAccountTokenFilterPolicy" -Value 1 -PropertyType DWord -Force
        }
    } -ErrorAction Stop
    $result.Steps += "Set LocalAccountTokenFilterPolicy = 1"
} catch {
    $result.Steps += "Failed to set registry key: $($_.Exception.Message)"
    $result.Success = $false
}

# 3. Set network profile to Private (required for WinRM firewall rules)
try {
    Invoke-Command -ComputerName $TargetHost -Credential $Credential -ScriptBlock {
        Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Private
    } -ErrorAction Stop
    $result.Steps += "Set network profile to Private"
} catch {
    $result.Steps += "Warning: Could not set network profile to Private (may already be correct): $($_.Exception.Message)"
}

# 4. Verify WinRM is listening
try {
    $winrmStatus = Invoke-Command -ComputerName $TargetHost -Credential $Credential -ScriptBlock {
        Get-Service -Name WinRM | Select-Object Status, StartType
    } -ErrorAction Stop
    $result.Steps += "WinRM service: $($winrmStatus.Status) (StartType: $($winrmStatus.StartType))"
} catch {
    $result.Steps += "Warning: Could not verify WinRM status: $($_.Exception.Message)"
}

$result | ConvertTo-Json -Compress