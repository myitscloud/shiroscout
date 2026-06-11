<#
.SYNOPSIS
    Initialize the ShiroScout git repository with initial commit and push.
#>

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $PSCommandPath)

Write-Host "=== Git Init ===" -ForegroundColor Cyan

# Step 1: Create initial commit
Write-Host "[1/4] Creating initial commit..." -ForegroundColor Yellow
git -C $RepoRoot add -A
git -C $RepoRoot commit -m "init: initial ShiroScout project setup

- Tauri v2 + React 18 + TypeScript + Vite
- PowerShell bridge (run_local, run_remote, run_ps)
- SCCM features, AD/GP tools
- LLM integration (OpenRouter/DeepSeek)
- Multi-provider AI diagnostics
- Session artifact system (FEATURES.json, PROGRESS.md, SHIROSCOUT-TASKS.md)
- Automation scripts (session-start, session-end, new-task)
- Anthropic Long-Running Agent Pattern"
Write-Host "  Done." -ForegroundColor Green

# Step 2: Set up main branch
Write-Host "[2/4] Setting branch to main..." -ForegroundColor Yellow
git -C $RepoRoot branch -M main
Write-Host "  Done." -ForegroundColor Green

# Step 3: Push
Write-Host "[3/4] Pushing to origin/main..." -ForegroundColor Yellow
git -C $RepoRoot push -u origin main 2>&1
Write-Host "  Done." -ForegroundColor Green

# Step 4: Verify
Write-Host "[4/4] Verifying..." -ForegroundColor Yellow
git -C $RepoRoot log --oneline -3
Write-Host "  Done." -ForegroundColor Green

Write-Host "=== Git init complete ===" -ForegroundColor Cyan