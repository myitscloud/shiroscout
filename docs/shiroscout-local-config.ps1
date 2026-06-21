<#
.SYNOPSIS
    ShiroScout Local Machine Configuration
    Run this on the machine where the ShiroScout app runs (YOUR PC).
    This configures the WinRM client to allow outbound connections to remote target machines.

.DESCRIPTION
    This script configures the LOCAL ShiroScout host machine (NOT the target) for WinRM/CIM
    remote management. It sets TrustedHosts, enables Basic auth on the client side, and
    verifies the configuration.

    This is REQUIRED for CIM-WinRM to work with non-domain (workgroup) target machines.
    Without this, you will get "WinRM cannot complete the operation" errors even when
    the target is perfectly configured.

.NOTES
    File: shiroscout-local-config.ps1
    Author: ShiroScout Team
    Version: 1.0
    Date: 2026-06-20

.EXAMPLE
    # Run as Administrator:
    .\shiroscout-local-config.ps1
    
    # Dry run (show what would change without making changes):
    .\shiroscout-local-config.ps1 -DryRun

.PARAMETER TrustedHostsValue
    Value to set for TrustedHosts. Default is "*" (all hosts).
    For tighter security, use:
      - "192.168.1.*"  (subnet)
      - "192.168.1.100,192.168.1.101"  (specific hosts)
      - "*.mycompany.local"  (domain pattern)

.PARAMETER DryRun
    If specified, shows what would be changed without actually making changes.
#>

param(
    [string]$TrustedHostsValue = "*",
    [switch]$DryRun
)

# ── Ensure Admin ──────────────────────────────────────────────
if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Error "This script must be run as an Administrator."
    Write-Host "Right-click PowerShell and select 'Run as Administrator', then re-run this script." -ForegroundColor Yellow
    exit 1
}

# ── Header ────────────────────────────────────────────────────
Write-Host "╔══════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║     ShiroScout — LOCAL Machine Configuration               ║" -ForegroundColor Cyan
Write-Host "║     Configure WinRM client for remote management           ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""
Write-Host "This script configures THIS machine (your ShiroScout PC)" -ForegroundColor White
Write-Host "to connect to remote Windows machines via WinRM/CIM." -ForegroundColor White
Write-Host ""

if ($DryRun) {
    Write-Host "[DRY RUN MODE] No changes will be made." -ForegroundColor Yellow
    Write-Host ""
}

$changesMade = 0

# ═══════════════════════════════════════════════════════════════
# 1. Configure TrustedHosts
# ═══════════════════════════════════════════════════════════════
Write-Host "[1/3] Checking TrustedHosts..." -ForegroundColor Green

try {
    $currentTh = Get-Item WSMan:\localhost\Client\TrustedHosts -ErrorAction Stop
    $currentValue = $currentTh.Value

    if ($currentValue -ne $TrustedHostsValue) {
        Write-Host "  Current: $currentValue" -ForegroundColor Yellow
        Write-Host "  Target:  $TrustedHostsValue" -ForegroundColor Cyan

        if (-not $DryRun) {
            Set-Item WSMan:\localhost\Client\TrustedHosts -Value $TrustedHostsValue -Force -ErrorAction Stop
            Write-Host "  ✅ TrustedHosts set to '$TrustedHostsValue'" -ForegroundColor Green
        } else {
            Write-Host "  [DRY RUN] Would set TrustedHosts to '$TrustedHostsValue'" -ForegroundColor Yellow
        }
        $changesMade++
    } else {
        Write-Host "  ✅ Already set to '$currentValue' — no change needed" -ForegroundColor Green
    }
} catch {
    Write-Host "  ❌ Failed to read/update TrustedHosts: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "  Try running: Set-Item WSMan:\localhost\Client\TrustedHosts -Value '$TrustedHostsValue' -Force" -ForegroundColor Yellow
}

Write-Host ""

# ═══════════════════════════════════════════════════════════════
# 2. Enable Basic Authentication on Client
# ═══════════════════════════════════════════════════════════════
Write-Host "[2/3] Enabling Basic auth on WinRM client..." -ForegroundColor Green

try {
    $currentClientBasic = Get-Item WSMan:\localhost\Client\Auth\Basic -ErrorAction SilentlyContinue
    if ($currentClientBasic.Value -eq $true) {
        Write-Host "  ✅ Basic auth already enabled on client" -ForegroundColor Green
    } else {
        if (-not $DryRun) {
            Set-Item WSMan:\localhost\Client\Auth\Basic -Value $true -ErrorAction Stop
            Write-Host "  ✅ Basic auth enabled on WinRM client" -ForegroundColor Green
        } else {
            Write-Host "  [DRY RUN] Would enable Basic auth on WinRM client (Set-Item WSMan:\localhost\Client\Auth\Basic -Value `$true)" -ForegroundColor Yellow
        }
        $changesMade++
    }
} catch {
    Write-Host "  ❌ Error configuring Basic auth: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""

# ═══════════════════════════════════════════════════════════════
# 3. Verify Configuration
# ═══════════════════════════════════════════════════════════════
Write-Host "[3/3] Verifying WinRM client configuration..." -ForegroundColor Green

try {
    $th = Get-Item WSMan:\localhost\Client\TrustedHosts -ErrorAction Stop
    Write-Host "  TrustedHosts: $($th.Value)" -ForegroundColor Cyan

    # Test connection to localhost (confirms WinRM client is working)
    try {
        $wsman = Test-WSMan -ComputerName "localhost" -ErrorAction Stop
        Write-Host "  ✅ WinRM client: Working (Test-WSMan to localhost succeeds)" -ForegroundColor Green
    } catch {
        Write-Host "  ⚠ WinRM client: Test-WSMan to localhost failed: $($_.Exception.Message)" -ForegroundColor Yellow
        Write-Host "    This may be normal if WinRM service is not running on this machine." -ForegroundColor Yellow
        Write-Host "    Run: Enable-PSRemoting -Force (on THIS machine) to fix" -ForegroundColor Yellow
    }
} catch {
    Write-Host "  ❌ Cannot read TrustedHosts: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""

# ── Summary ──────────────────────────────────────────────────
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "Configuration complete." -ForegroundColor White
Write-Host ""

if ($DryRun) {
    Write-Host "This was a DRY RUN — no changes were made." -ForegroundColor Yellow
    Write-Host "Re-run without -DryRun to apply changes." -ForegroundColor Yellow
} else {
    Write-Host "Your ShiroScout machine is now configured to connect to:" -ForegroundColor White
    Write-Host "  TrustedHosts: $TrustedHostsValue" -ForegroundColor Cyan
    Write-Host ""

    if ($changesMade -eq 0) {
        Write-Host "No changes were needed — everything was already configured." -ForegroundColor Green
    } else {
        Write-Host "$changesMade change(s) applied." -ForegroundColor Yellow
        Write-Host ""
        Write-Host "Next step:" -ForegroundColor White
        Write-Host "  1. Run the revised shiroscout-client-config.ps1 on your TARGET machine(s)" -ForegroundColor Cyan
        Write-Host "  2. REBOOT the target machine(s)" -ForegroundColor Cyan
        Write-Host "  3. Come back to ShiroScout and click 'Discover' — all LEDs should be green" -ForegroundColor Cyan
    }
}

Write-Host ""

# ── Quick Test Suggestions ───────────────────────────────────
Write-Host "To test a remote connection from this machine:" -ForegroundColor White
Write-Host "  Test-WSMan -ComputerName <target>" -ForegroundColor Gray
Write-Host "  Get-CimInstance -ClassName Win32_ComputerSystem -ComputerName <target>" -ForegroundColor Gray