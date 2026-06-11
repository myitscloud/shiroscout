<#
.SYNOPSIS
    ShiroScout Session End Automation Script
    Commits changes, pushes to origin, and logs the session end.

.DESCRIPTION
    This script automates the session-end ritual:
    1. Shows git status
    2. Staged all unstaged/untracked files
    3. Creates a commit with a descriptive message
    4. Pushes to origin/main
    5. Confirms success

.PARAMETER CommitMessage
    Custom commit message. If not provided, prompts for one.

.EXAMPLE
    ./scripts/session-end.ps1 -CommitMessage "feat: fix DeepSeek freezing issue"
#>

param(
    [string]$CommitMessage = ""
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $PSCommandPath)

Write-Host "=== ShiroScout Session End ===" -ForegroundColor Cyan
Write-Host "Repo: $RepoRoot" -ForegroundColor Gray
Write-Host ""

# Step 1: Show status
Write-Host "[1/5] Checking git status..." -ForegroundColor Yellow
$status = git -C $RepoRoot status --short
if (-not $status) {
    Write-Host "  No changes to commit." -ForegroundColor Green
    exit 0
}
$status | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
Write-Host ""

# Step 2: Stage all files
Write-Host "[2/5] Staging all changes..." -ForegroundColor Yellow
git -C $RepoRoot add -A
Write-Host "  Done." -ForegroundColor Green
Write-Host ""

# Step 3: Get commit message
Write-Host "[3/5] Commit message..." -ForegroundColor Yellow
if (-not $CommitMessage) {
    $today = Get-Date -Format "yyyy-MM-dd"
    $defaultMessage = "session: work from $today"
    Write-Host "  Default: '$defaultMessage'" -ForegroundColor Gray
    $input = Read-Host "  Press Enter for default, or type custom message"
    if ($input.Trim()) {
        $CommitMessage = $input.Trim()
    } else {
        $CommitMessage = $defaultMessage
    }
}

# Step 4: Commit
Write-Host "[4/5] Committing..." -ForegroundColor Yellow
git -C $RepoRoot commit -m "$CommitMessage"
if ($LASTEXITCODE -ne 0) {
    Write-Host "  Commit failed (maybe nothing to commit?)" -ForegroundColor Red
    exit 1
}
Write-Host "  Committed: $CommitMessage" -ForegroundColor Green
Write-Host ""

# Step 5: Push
Write-Host "[5/5] Pushing to origin/main..." -ForegroundColor Yellow
git -C $RepoRoot push origin main 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "  Push failed — you may need to pull first." -ForegroundColor Red
    Write-Host "  Try: git pull --rebase origin main" -ForegroundColor Yellow
    exit 1
}
Write-Host "  Pushed successfully!" -ForegroundColor Green
Write-Host ""

Write-Host "=== Session end complete ===" -ForegroundColor Cyan
Write-Host "Next: Start a new task with 'npm run new-task' or read SHIROSCOUT-TASKS.md" -ForegroundColor Magenta