<#
.SYNOPSIS
    ShiroScout Session Start Automation Script
    Reads all session artifacts to get up to speed quickly.

.DESCRIPTION
    This script automates the session-start ritual:
    1. Displays the last 3 entries from the session log
    2. Shows current state and active issues
    3. Checks git log
    4. Checks running processes
    5. Opens key files in VS Code
#>

$ErrorActionPreference = "Continue"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $PSCommandPath)

Write-Host "=== ShiroScout Session Start ===" -ForegroundColor Cyan
Write-Host "Repo: $RepoRoot" -ForegroundColor Gray
Write-Host ""

# Step 1: Read SHIROSCOUT-TASKS.md session log
Write-Host "[1/6] Session Log (last 3 entries):" -ForegroundColor Yellow
$tasksPath = Join-Path $RepoRoot "SHIROSCOUT-TASKS.md"
if (Test-Path $tasksPath) {
    $logLines = Get-Content $tasksPath | Select-String -Pattern "^\| \d{4}-\d{2}-\d{2}" | Select-Object -Last 3
    foreach ($line in $logLines) {
        Write-Host "  $($line.Line.Trim())" -ForegroundColor Gray
    }
}
Write-Host ""

# Step 2: Current priority
Write-Host "[2/6] Next Priority (from last log entry):" -ForegroundColor Yellow
$lastEntry = $logLines | Select-Object -Last 1
if ($lastEntry) {
    $parts = $lastEntry.Line.Split("|")
    if ($parts.Count -ge 4) {
        Write-Host "  $($parts[3].Trim())" -ForegroundColor Magenta
    }
}
Write-Host ""

# Step 3: Check git log
Write-Host "[3/6] Recent git commits:" -ForegroundColor Yellow
git -C $RepoRoot log --oneline -5 2>&1 | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
if ($LASTEXITCODE -ne 0) {
    Write-Host "  (no commits yet or git repo issue)" -ForegroundColor DarkYellow
}
Write-Host ""

# Step 4: Check running processes
Write-Host "[4/6] Running processes (shiroscout, vite, node):" -ForegroundColor Yellow
$procs = Get-Process | Where-Object { $_.ProcessName -match "^(shiroscout|vite|node)$" } | Select-Object ProcessName, Id, @{N="StartTime";E={$_.StartTime.ToString("HH:mm:ss")}}
if ($procs) {
    $procs | ForEach-Object { Write-Host "  $($_.ProcessName) (PID: $($_.Id)) started at $($_.StartTime)" -ForegroundColor Green }
} else {
    Write-Host "  (none found)" -ForegroundColor DarkYellow
}
Write-Host ""

# Step 5: Show modified files
Write-Host "[5/6] Modified/untracked files:" -ForegroundColor Yellow
git -C $RepoRoot status --short 2>&1 | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
Write-Host ""

# Step 6: Open key files
Write-Host "[6/6] Opening key files in VS Code..." -ForegroundColor Yellow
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

Write-Host "=== Session start complete ===" -ForegroundColor Cyan
Write-Host "Next: Read the files above, check Cline model settings, then start working." -ForegroundColor Magenta
Write-Host "Tip: Use 'npm run new-task' to set up a new working session." -ForegroundColor Magenta