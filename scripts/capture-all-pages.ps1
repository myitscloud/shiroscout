<#
.SYNOPSIS
  ShiroScout -- Capture All Pages
.DESCRIPTION
  Interactive script that captures a screenshot for every menu/page in ShiroScout.
  Navigate to each page in the running ShiroScout app, then press Enter to capture.
  Press 's' to skip a page, 'q' to quit early.
  Uses pure PowerShell + System.Drawing -- no C# Add-Type needed.
.NOTES
  Requires the ShiroScout Tauri app to be running (npx tauri dev).
  The script finds the ShiroScout window by process name (shiroscout.exe).
#>

$ErrorActionPreference = "Continue"

$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not $projectRoot) { $projectRoot = Get-Location }
$outDir = Join-Path $projectRoot "screenshots"
if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  ShiroScout -- Page Screenshot Capture" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "This script will walk you through every page." -ForegroundColor White
Write-Host "Navigate to the page in ShiroScout, then press Enter." -ForegroundColor White
Write-Host "Press 's' to skip | Press 'q' to quit" -ForegroundColor Gray
Write-Host ""

# Load drawing assemblies (no C# compilation needed)
try {
    Add-Type -AssemblyName System.Drawing -ErrorAction Stop
} catch {
    Write-Host "ERROR: Could not load System.Drawing assembly." -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}

# ---- Capture function (pure PowerShell) ----
function Capture-ShiroWindow {
    param([string]$FilePath)

    # Find shiroscout process by name
    $procs = Get-Process -Name "shiroscout" -ErrorAction SilentlyContinue
    if (-not $procs) {
        # Try to find by window title
        $allProcs = Get-Process | Where-Object { $_.MainWindowTitle -match "Shiro|Scout" } -ErrorAction SilentlyContinue
        if (-not $allProcs) {
            return $false
        }
        $procs = $allProcs
    }

    $hwnd = $procs[0].MainWindowHandle
    if ($hwnd -eq [IntPtr]::Zero) {
        # Process exists but no window handle -- try other processes
        foreach ($p in $procs) {
            if ($p.MainWindowHandle -ne [IntPtr]::Zero) {
                $hwnd = $p.MainWindowHandle
                break
            }
        }
    }

    if ($hwnd -eq [IntPtr]::Zero) {
        return $false
    }

    # Get window rect via .NET
    $rect = New-Object -TypeName "System.Drawing.Rectangle" -ArgumentList 0, 0, 0, 0
    $type = Add-Type @"
        using System;
        using System.Runtime.InteropServices;
        [StructLayout(LayoutKind.Sequential)]
        public struct WinRect {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }
        public class WinApi {
            [DllImport("user32.dll")]
            public static extern bool GetWindowRect(IntPtr hWnd, out WinRect lpRect);
            [DllImport("user32.dll")]
            public static extern bool SetForegroundWindow(IntPtr hWnd);
            [DllImport("user32.dll")]
            public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
            [DllImport("user32.dll")]
            public static extern bool IsIconic(IntPtr hWnd);
            [DllImport("user32.dll")]
            public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder text, int count);
        }
"@ -ErrorAction SilentlyContinue

    if (-not ("WinApi" -as [type])) {
        # Add-Type failed -- fall back to full-screen capture
        Write-Host "  (Add-Type failed, capturing full desktop instead)" -ForegroundColor DarkYellow
        $screen = [System.Windows.Forms.Screen]::PrimaryScreen
        if (-not $screen) {
            $bounds = New-Object System.Drawing.Rectangle(0, 0, 1920, 1080)
        } else {
            $bounds = $screen.Bounds
        }
    } else {
        # Use WinApi to get window position
        try {
            [WinApi]::SetForegroundWindow($hwnd) | Out-Null
            Start-Sleep -Milliseconds 300

            $wr = New-Object WinRect
            [WinApi]::GetWindowRect($hwnd, [ref]$wr) | Out-Null

            $bounds = New-Object System.Drawing.Rectangle(
                $wr.Left, $wr.Top,
                $wr.Right - $wr.Left,
                $wr.Bottom - $wr.Top
            )
        } catch {
            $screen = [System.Windows.Forms.Screen]::PrimaryScreen
            if (-not $screen) {
                $bounds = New-Object System.Drawing.Rectangle(0, 0, 1920, 1080)
            } else {
                $bounds = $screen.Bounds
            }
        }
    }

    if ($bounds.Width -le 0 -or $bounds.Height -le 0) {
        Write-Host "  Invalid window bounds, falling back to full desktop" -ForegroundColor DarkYellow
        $screen = [System.Windows.Forms.Screen]::PrimaryScreen
        if ($screen) { $bounds = $screen.Bounds }
        else { $bounds = New-Object System.Drawing.Rectangle(0, 0, 1920, 1080) }
    }

    $bmp = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.CopyFromScreen($bounds.X, $bounds.Y, 0, 0, $bounds.Size)
    $gfx.Dispose()
    $bmp.Save($FilePath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()

    Write-Host "     Size: $($bounds.Width)x$($bounds.Height)" -ForegroundColor DarkGray
    return $true
}

# ---- Page definitions (matches sidenav.tsx) ----

$pages = @(
    @{ Section="Overview";       Label="Dashboard";       File="01-dashboard" }
    @{ Section="Fix It";         Label="Disk";            File="02-disk" }
    @{ Section="Fix It";         Label="Network";         File="03-network" }
    @{ Section="Fix It";         Label="Quick Fixes";     File="04-quick-fixes" }
    @{ Section="Fix It";         Label="Advanced";        File="05-advanced" }
    @{ Section="Fix It";         Label="Windows Update";  File="06-windows-update" }
    @{ Section="Fix It";         Label="Software";        File="07-software" }
    @{ Section="Fix It";         Label="Startup";         File="08-startup" }
    @{ Section="Fix It";         Label="Processes";       File="09-processes" }
    @{ Section="Fix It";         Label="Services";        File="10-services" }
    @{ Section="AI Assistant";   Label="AI Diagnostics";  File="11-ai-diagnostics" }
    @{ Section="AI Assistant";   Label="Fix History";     File="12-fix-history" }
    @{ Section="Tools";          Label="System Info";     File="13-system-info" }
    @{ Section="Tools";          Label="Remote Tools";    File="14-remote-tools" }
    @{ Section="Tools";          Label="Users";           File="15-users" }
    @{ Section="Domain Tools";   Label="Group Policy";    File="16-group-policy" }
    @{ Section="Domain Tools";   Label="AD Users";        File="17-ad-users" }
    @{ Section="Domain Tools";   Label="SCCM Updates";    File="18-sccm-updates" }
    @{ Section="Domain Tools";   Label="Action Items";    File="19-action-items" }
    @{ Section="Domain Tools";   Label="Software Center"; File="20-software-center" }
    @{ Section="Logs";           Label="Event Viewer";    File="21-event-viewer" }
    @{ Section="Logs";           Label="Security";        File="22-security" }
    @{ Section="Logs";           Label="Application";     File="23-application" }
    @{ Section="Logs";           Label="Network Logs";    File="24-network-logs" }
    @{ Section="Logs";           Label="Export Logs";     File="25-export-logs" }
    @{ Section="Logs";           Label="System Files";    File="26-system-files" }
    @{ Section="Integrations";   Label="Integrations";    File="27-integrations" }
    @{ Section="Integrations";   Label="Tickets";         File="28-tickets" }
    @{ Section="Settings";       Label="Settings";        File="29-settings" }
    @{ Section="Other";          Label="Shares (placeholder)"; File="30-shares" }
)

$total = $pages.Count
$captured = 0
$skipped = 0

Write-Host "Total pages: $total" -ForegroundColor White
Write-Host "Screenshots will be saved to: $outDir\" -ForegroundColor Gray
Write-Host ""

for ($i = 0; $i -lt $pages.Count; $i++) {
    $page = $pages[$i]
    $num = $i + 1
    $remaining = $total - $i - 1

    Write-Host "------------------------------------------------------------" -ForegroundColor DarkGray
    Write-Host "[$num/$total] " -NoNewline
    Write-Host "$($page.Section) -> $($page.Label)" -ForegroundColor Yellow
    Write-Host "       File: $($page.File).png  (remaining: $remaining)" -ForegroundColor Gray
    Write-Host ""
    Write-Host "  Navigate to this page in ShiroScout, then:" -ForegroundColor White
    Write-Host "    [Enter] = capture   [s] = skip   [q] = quit" -ForegroundColor Gray

    do {
        $key = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
        $choice = $key.Character.ToString().ToLower()
    } while ($choice -notin @("", "s", "q") -and $key.VirtualKeyCode -ne 13)

    Write-Host ""

    if ($choice -eq "q") {
        Write-Host "Quit requested. Stopping capture." -ForegroundColor Magenta
        break
    }

    if ($choice -eq "s") {
        Write-Host "  SKIPPED: $($page.Label)" -ForegroundColor DarkYellow
        $skipped++
        continue
    }

    # -- Capture --
    $filePath = Join-Path $outDir "$($page.File).png"
    Write-Host "  Capturing..." -NoNewline

    try {
        $ok = Capture-ShiroWindow -FilePath $filePath
        if ($ok) {
            Write-Host " Done" -ForegroundColor Green
            Write-Host "     Saved: $filePath" -ForegroundColor Green
            $captured++
        } else {
            Write-Host " Failed - ShiroScout window not found!" -ForegroundColor Red
            Write-Host "     Make sure ShiroScout is running (npx tauri dev)." -ForegroundColor Red
            Write-Host "     Looking for process named 'shiroscout'..." -ForegroundColor Gray
            $found = Get-Process -Name "shiroscout" -ErrorAction SilentlyContinue
            if ($found) {
                Write-Host "     Found process! PID: $($found[0].Id), Handle: $($found[0].MainWindowHandle)" -ForegroundColor Gray
            } else {
                Write-Host "     No shiroscout process found." -ForegroundColor Red
            }
        }
    } catch {
        Write-Host " Error: $($_.Exception.Message)" -ForegroundColor Red
    }

    Write-Host ""
}

# ---- Summary ----

Write-Host "============================================================" -ForegroundColor DarkGray
Write-Host ""
Write-Host "CAPTURE COMPLETE" -ForegroundColor Cyan
Write-Host "  Captured: $captured / $total" -ForegroundColor Green
Write-Host "  Skipped:  $skipped" -ForegroundColor DarkYellow
Write-Host ""
Write-Host "  Output folder: $outDir\" -ForegroundColor White
Write-Host ""

$files = Get-ChildItem -Path $outDir -Filter "*.png" -ErrorAction SilentlyContinue | Sort-Object Name
if ($files) {
    Write-Host "Files in screenshots/:" -ForegroundColor Gray
    foreach ($f in $files) {
        $sizeKB = [math]::Round($f.Length / 1KB, 1)
        Write-Host "  $($f.Name)  (${sizeKB} KB)" -ForegroundColor DarkGray
    }
} else {
    Write-Host "(No screenshots captured yet)" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "Done!" -ForegroundColor Green