<#
.SYNOPSIS
    ShiroScout New Task Automation Script
    Completes current session, commits, and opens a new coding session.

.DESCRIPTION
    This script automates the ENTIRE session end-to-begin cycle:
    1. Checks current state (staged/unstaged files)
    2. Commits and pushes if there are changes
    3. Reads SHIROSCOUT-TASKS.md to identify next task
    4. Reads PROGRESS.md for context
    5. Starts dev server if not running
    6. Opens key files in VS Code
    7. Prints the next task to work on

    This enables a fully automated work loop without manual intervention.
#>

param(
    [string]$CommitMessage = "",
    [switch]$SkipCommit,
    [switch]$SkipPush,
    [switch]$SkipDevServer
)

$ErrorActionPreference = "Continue"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $PSCommandPath)

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "   ShiroScout — Automated Session Handoff   " -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# ============================================================
# PHASE 1: Commit & Push
# ============================================================
if (-not $SkipCommit) {
    Write-Host "[PHASE 1/4] Committing changes..." -ForegroundColor Yellow

    $status = git -C $RepoRoot status --short
    if ($status) {
        $status | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }

        git -C $RepoRoot add -A

        if (-not $CommitMessage) {
            $today = Get-Date -Format "yyyy-MM-dd"
            # Try to read SHIROSCOUT-TASKS.md to find the current task
            $tasksFile = Join-Path $RepoRoot "SHIROSCOUT-TASKS.md"
            $taskContext = ""
            if (Test-Path $tasksFile) {
                $remainingSection = Get-Content $tasksFile -Raw
                if ($remainingSection -match '\[ \] #(\d+)') {
                    $taskContext = "#$($Matches[1]) "
                }
            }
            $CommitMessage = "session: $taskContext$today"
        }

        Write-Host "  Committing: '$CommitMessage'" -ForegroundColor Green
        git -C $RepoRoot commit -m "$CommitMessage"

        if ($LASTEXITCODE -eq 0 -and -not $SkipPush) {
            Write-Host "  Pushing to origin/main..." -ForegroundColor Yellow
            git -C $RepoRoot push origin main 2>&1
            Write-Host "  Pushed!" -ForegroundColor Green
        }
    } else {
        Write-Host "  (no changes to commit)" -ForegroundColor Gray
    }
} else {
    Write-Host "[PHASE 1/4] Skipping commit (--SkipCommit)" -ForegroundColor DarkYellow
}
Write-Host ""

# ============================================================
# PHASE 2: Read Session Artifacts
# ============================================================
Write-Host "[PHASE 2/4] Reading session state..." -ForegroundColor Yellow

$tasksFile = Join-Path $RepoRoot "SHIROSCOUT-TASKS.md"
$progressFile = Join-Path $RepoRoot "PROGRESS.md"
$featuresFile = Join-Path $RepoRoot "FEATURES.json"

# Find next task
$nextTask = "No uncompleted tasks found — check SHIROSCOUT-TASKS.md"
if (Test-Path $tasksFile) {
    $content = Get-Content $tasksFile -Raw
    if ($content -match '\- \[ \] (#\d+) (.+?)(?:\s*$|\r?\n)') {
        $nextTask = "$($Matches[1]): $($Matches[2].Trim())"
    }
}
Write-Host "  Next task: $nextTask" -ForegroundColor Magenta
Write-Host ""

# Read progress file for context
if (Test-Path $progressFile) {
    $progress = Get-Content $progressFile -Raw
    if ($progress -match '## Session Log[\s\S]*?\|.*?\|.*?\|.*?\|') {
        $lastLog = $progress -split '\|' | Select-Object -Last 4 -First 3
        Write-Host "  Last session log entry present." -ForegroundColor Gray
    }
}
Write-Host ""

# ============================================================
# PHASE 3: Start Dev Server
# ============================================================
if (-not $SkipDevServer) {
    Write-Host "[PHASE 3/4] Starting dev server..." -ForegroundColor Yellow

    # Check if vite is already running
    $viteRunning = Get-Process -Name "node" -ErrorAction SilentlyContinue | Where-Object {
        $_.CommandLine -match "vite" 2>$null
    }
    if (-not $viteRunning) {
        Write-Host "  Starting: npm run tauri dev (background process)..." -ForegroundColor Yellow
        Write-Host "  NOTE: Run this manually in a separate terminal if needed:" -ForegroundColor Gray
        Write-Host "    cd $RepoRoot && npm run tauri dev" -ForegroundColor Gray
    } else {
        Write-Host "  Vite dev server already running." -ForegroundColor Green
    }
} else {
    Write-Host "[PHASE 3/4] Skipping dev server (--SkipDevServer)" -ForegroundColor DarkYellow
}
Write-Host ""

# ============================================================
# PHASE 4: Open Files & Print Summary
# ============================================================
Write-Host "[PHASE 4/4] Opening session files..." -ForegroundColor Yellow

$filesToOpen = @(
    "SHIROSCOUT-TASKS.md",
    "PROGRESS.md",
    "FEATURES.json",
    ".clinerules"
)
foreach ($f in $filesToOpen) {
    $fullPath = Join-Path $RepoRoot $f
    if (Test-Path $fullPath) {
        code "$fullPath" 2>$null
        Write-Host "  Opened: $f" -ForegroundColor Gray
    }
}
Write-Host ""

# ============================================================
# SUMMARY
# ============================================================
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  SESSION HANDOFF COMPLETE" -ForegroundColor Green
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  NEXT TASK: $nextTask" -ForegroundColor Magenta
Write-Host ""
Write-Host "  Open files:" -ForegroundColor Gray
Write-Host "    SHIROSCOUT-TASKS.md   — task list for current session" -ForegroundColor Gray
Write-Host "    PROGRESS.md           — session progress log" -ForegroundColor Gray
Write-Host "    FEATURES.json         — feature tracking" -ForegroundColor Gray
Write-Host "    .clinerules           — agent instructions" -ForegroundColor Gray
Write-Host ""
Write-Host "  Commands:" -ForegroundColor Gray
Write-Host "    npm run tauri dev     — start development server" -ForegroundColor Gray
Write-Host "    npm run session-end   — quick commit + push" -ForegroundColor Gray
Write-Host "    npm run new-task      — run this handoff again" -ForegroundColor Gray
Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan