<#
.SYNOPSIS
  ShiroScout Screenshot Capture Tool (Single Shot)
.DESCRIPTION
  Captures the ShiroScout desktop app window to the screenshots/ folder.
  Finds the window by process name (shiroscout.exe), brings it to foreground, and captures it.
  Falls back to full desktop capture if window detection fails.
.PARAMETER Name
  The filename for the screenshot (without extension). E.g. "dashboard" or "services"
.PARAMETER Delay
  Seconds to wait before capture (default 0.5)
.PARAMETER FullScreen
  If set, captures the entire desktop instead of just the ShiroScout window
.EXAMPLE
  .\scripts\capture-screenshot.ps1 -Name "dashboard"
  .\scripts\capture-screenshot.ps1 -Name "services" -Delay 2
  .\scripts\capture-screenshot.ps1 -FullScreen -Name "full-desktop"
#>

param(
    [Parameter(Mandatory)]
    [string]$Name,
    [double]$Delay = 0.5,
    [switch]$FullScreen
)

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not $projectRoot) { $projectRoot = Get-Location }
$outDir = Join-Path $projectRoot "screenshots"
if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}
$outPath = Join-Path $outDir "$Name.png"

# Load assemblies
Add-Type -AssemblyName System.Drawing -ErrorAction Stop
Add-Type -AssemblyName System.Windows.Forms -ErrorAction SilentlyContinue

# Helper: get screen bounds safely
function Get-ScreenBounds {
    try {
        $scr = [System.Windows.Forms.Screen]::PrimaryScreen
        if ($scr) { return $scr.Bounds }
    } catch {}
    try {
        $vc = [System.Windows.Forms.SystemInformation]::VirtualScreen
        if ($vc) { return $vc }
    } catch {}
    return New-Object System.Drawing.Rectangle(0, 0, 1920, 1080)
}

# Capture function
function Capture-ShiroWindow {
    param([string]$FilePath)

    $procs = Get-Process -Name "shiroscout" -ErrorAction SilentlyContinue
    if (-not $procs) {
        $allProcs = Get-Process | Where-Object { $_.MainWindowTitle -match "Shiro|Scout" } -ErrorAction SilentlyContinue
        if (-not $allProcs) { return $false }
        $procs = $allProcs
    }

    $hwnd = $procs[0].MainWindowHandle
    if ($hwnd -eq [IntPtr]::Zero) {
        foreach ($p in $procs) {
            if ($p.MainWindowHandle -ne [IntPtr]::Zero) {
                $hwnd = $p.MainWindowHandle
                break
            }
        }
    }

    if ($hwnd -eq [IntPtr]::Zero) { return $false }

    # Try Win32 interop for window rect
    $apiType = Add-Type -MemberDefinition @"
        [DllImport("user32.dll")]
        public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);
        [DllImport("user32.dll")]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);
        [DllImport("user32.dll")]
        public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder text, int count);
"@ -Name "ShiroWinApi" -Namespace "ShiroScout" -UsingNamespace "System.Runtime.InteropServices" -PassThru -ErrorAction SilentlyContinue

    $rectType = Add-Type -MemberDefinition @"
        [StructLayout(LayoutKind.Sequential)]
        public struct RECT {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }
"@ -Name "WinRect" -Namespace "ShiroScout" -UsingNamespace "System.Runtime.InteropServices" -PassThru -ErrorAction SilentlyContinue

    if ($apiType -and $rectType) {
        try {
            [ShiroScout.ShiroWinApi]::SetForegroundWindow($hwnd) | Out-Null
            Start-Sleep -Milliseconds 300

            $wr = New-Object ShiroScout.WinRect
            [ShiroScout.ShiroWinApi]::GetWindowRect($hwnd, [ref]$wr) | Out-Null

            $bounds = New-Object System.Drawing.Rectangle(
                $wr.Left, $wr.Top,
                $wr.Right - $wr.Left,
                $wr.Bottom - $wr.Top
            )
        } catch {
            Write-Host "  (WinApi call failed: $($_.Exception.Message))" -ForegroundColor DarkYellow
            $bounds = Get-ScreenBounds
        }
    } else {
        Write-Host "  (WinApi Add-Type failed, capturing full desktop)" -ForegroundColor DarkYellow
        $bounds = Get-ScreenBounds
    }

    if ($bounds.Width -le 0 -or $bounds.Height -le 0) {
        $bounds = Get-ScreenBounds
    }

    $bmp = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.CopyFromScreen($bounds.X, $bounds.Y, 0, 0, $bounds.Size)
    $gfx.Dispose()
    $bmp.Save($FilePath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()

    Write-Host "Saved: $FilePath ($($bounds.Width)x$($bounds.Height))" -ForegroundColor Green
    return $true
}

# Wait for UI to settle
Write-Host "Waiting ${Delay}s for UI to settle..." -ForegroundColor Gray
Start-Sleep -Seconds $Delay

if ($FullScreen) {
    Write-Host "Capturing full desktop..." -ForegroundColor Cyan
    $bounds = Get-ScreenBounds
    $bmp = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.CopyFromScreen($bounds.X, $bounds.Y, 0, 0, $bounds.Size)
    $gfx.Dispose()
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "Saved: $outPath ($($bounds.Width)x$($bounds.Height))" -ForegroundColor Green
} else {
    Write-Host "Capturing ShiroScout window..." -ForegroundColor Cyan
    $ok = Capture-ShiroWindow -FilePath $outPath
    if (-not $ok) {
        Write-Host "ERROR: ShiroScout window not found. Is the app running?" -ForegroundColor Red
        $found = Get-Process -Name "shiroscout" -ErrorAction SilentlyContinue
        if ($found) {
            Write-Host "Found shiroscout process (PID: $($found[0].Id)) but MainWindowHandle is 0." -ForegroundColor DarkYellow
            Write-Host "Try running with -FullScreen to capture the entire desktop." -ForegroundColor DarkYellow
        }
        exit 1
    }
}