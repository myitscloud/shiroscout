# backup-shiroscout.ps1
# Full backup script for ShiroScout development environment
# Backs up project source, config files, settings, and optional LLM models
# Destination: Microsoft OneDrive

param(
  # OneDrive folder — auto-detected, or override here
  [string]$BackupRoot = "$env:USERPROFILE\OneDrive\ShiroScout-Backup",

  # Skip heavy Ollama model files (several GB). Set to $false to include them.
  [switch]$SkipOllamaModels,

  # Skip Cargo registry cache (can be re-downloaded). Set to $false to include.
  [switch]$SkipCargoRegistry
)

$ErrorActionPreference = "Stop"
$Timestamp = Get-Date -Format "yyyy-MM-dd_HHmm"
$BackupDir = Join-Path $BackupRoot "backup-$Timestamp"

# ─── Pre-flight checks ──────────────────────────────────────

if (-not (Test-Path $BackupRoot)) {
  Write-Host "Creating backup root: $BackupRoot" -ForegroundColor Cyan
  New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
}
New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null

Write-Host ""
Write-Host "╔══════════════════════════════════════════════════╗" -ForegroundColor Green
Write-Host "║    ShiroScout Full Environment Backup           ║" -ForegroundColor Green
Write-Host "║    Destination: $BackupDir" -ForegroundColor Green
Write-Host "╚══════════════════════════════════════════════════╝" -ForegroundColor Green
Write-Host ""

# ─── Backup helper function ─────────────────────────────────

$BackupLog = @()

function Backup-Path {
  param(
    [string]$Source,
    [string]$Label,
    [string]$SubDir = "",
    [switch]$Optional
  )

  $dest = if ($SubDir) { Join-Path $BackupDir $SubDir } else { $BackupDir }

  if (-not (Test-Path $Source)) {
    if ($Optional) {
      Write-Host "  ⊘ $Label — not found (optional, skipped)" -ForegroundColor DarkGray
      $BackupLog += [PSCustomObject]@{ Path = $Source; Status = "Skipped (not found)"; Size = "0 B" }
      return
    }
    Write-Host "  ⚠ $Label — NOT FOUND!" -ForegroundColor Yellow
    $BackupLog += [PSCustomObject]@{ Path = $Source; Status = "NOT FOUND"; Size = "0 B" }
    return
  }

  if (-not (Test-Path $dest)) { New-Item -ItemType Directory -Path $dest -Force | Out-Null }

  Write-Host "  📁 $Label..." -ForegroundColor White -NoNewline
  try {
    robocopy $Source $dest /E /NJH /NJS /NP /NFL /R:1 /W:1 2>&1 | Out-Null
    # Get size without walking tree again — use the copied destination folder
    $size = (Get-ChildItem -Path $dest -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $sizeStr = if ($size -gt 1GB) { "{0:N2} GB" -f ($size / 1GB) }
               elseif ($size -gt 1MB) { "{0:N2} MB" -f ($size / 1MB) }
               elseif ($size -gt 1KB) { "{0:N2} KB" -f ($size / 1KB) }
               else { "$size B" }
    Write-Host " ✓  $sizeStr" -ForegroundColor Green
    $BackupLog += [PSCustomObject]@{ Path = $Source; Status = "Copied"; Size = $sizeStr }
  } catch {
    Write-Host " ✗  Error: $_" -ForegroundColor Red
    $BackupLog += [PSCustomObject]@{ Path = $Source; Status = "Error: $_"; Size = "0 B" }
  }
}

# ══════════════════════════════════════════════════════════
# 1. PROJECT SOURCE (shiroscout repo)
# ══════════════════════════════════════════════════════════

Write-Host "─── Project Source ───" -ForegroundColor Cyan
Backup-Path -Source "C:\Powershell-React-Material-Dashboard\shiroscout" -Label "ShiroScout project" -SubDir "shiroscout"

# ══════════════════════════════════════════════════════════
# 2. VS CODE SETTINGS & EXTENSIONS
# ══════════════════════════════════════════════════════════

Write-Host "─── VS Code Configuration ───" -ForegroundColor Cyan

# Key config files
Backup-Path -Source "$env:APPDATA\Code\User\settings.json" -Label "VS Code settings" -SubDir "vscode-user" -Optional
Backup-Path -Source "$env:APPDATA\Code\User\keybindings.json" -Label "VS Code keybindings" -SubDir "vscode-user" -Optional
Backup-Path -Source "$env:APPDATA\Code\User\snippets" -Label "VS Code snippets" -SubDir "vscode-user" -Optional
Backup-Path -Source "$env:APPDATA\Code\User\mcp.json" -Label "VS Code MCP config" -SubDir "vscode-user" -Optional
Backup-Path -Source "$env:APPDATA\Code\User\chatLanguageModels.json" -Label "Chat language models" -SubDir "vscode-user" -Optional
Backup-Path -Source "$env:APPDATA\Code\User\globalStorage" -Label "VS Code global storage" -SubDir "vscode-user" -Optional

# Workspace storage (per-project session state)
Backup-Path -Source "$env:APPDATA\Code\User\workspaceStorage" -Label "Workspace storage" -SubDir "vscode-user" -Optional

# VS Code extensions list (not the binaries — too big, rebuild with code --install-extension)
$extList = Join-Path $BackupDir "vscode-extensions-list.txt"
try {
  code --list-extensions 2>$null | Out-File -FilePath $extList -Encoding UTF8
  Write-Host "  📁 VS Code extension list... ✓" -ForegroundColor Green
} catch {
  Write-Host "  ⊘ VS Code extension list — code CLI not available" -ForegroundColor DarkGray
}

# ══════════════════════════════════════════════════════════
# 3. CLINE CONFIGURATION (Documents\Cline)
# ══════════════════════════════════════════════════════════

Write-Host "─── Cline Agent Configuration ───" -ForegroundColor Cyan
Backup-Path -Source "$env:USERPROFILE\Documents\Cline" -Label "Cline (Rules, MCP, Workflows)" -SubDir "cline"

# ══════════════════════════════════════════════════════════
# 4. OLLAMA CONFIG & MODELS
# ══════════════════════════════════════════════════════════

Write-Host "─── Ollama Configuration ───" -ForegroundColor Cyan

# Always backup config files (tiny)
Backup-Path -Source "$env:USERPROFILE\.ollama\history" -Label "Ollama history" -SubDir "ollama" -Optional
Backup-Path -Source "$env:USERPROFILE\.ollama\id_ed25519" -Label "Ollama SSH key" -SubDir "ollama" -Optional
Backup-Path -Source "$env:USERPROFILE\.ollama\id_ed25519.pub" -Label "Ollama SSH key (public)" -SubDir "ollama" -Optional

# Backup Modelfile from project if present
$modelfile = "C:\Powershell-React-Material-Dashboard\shiroscout\Modelfile"
if (Test-Path $modelfile) {
  Copy-Item $modelfile (Join-Path $BackupDir "ollama") -Force
  Write-Host "  📁 Modelfile (from project)... ✓" -ForegroundColor Green
}

if ($SkipOllamaModels) {
  Write-Host "  ⊘ Ollama models — SKIPPED (use -SkipOllamaModels:$false to include)" -ForegroundColor DarkGray
} else {
  $modelDir = "$env:USERPROFILE\.ollama\models"
  if (Test-Path $modelDir) {
    $modelSize = (Get-ChildItem -Path $modelDir -Recurse | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "  ⏳ Ollama models (~$([math]::Round($modelSize,1)) GB) — this may take several minutes..." -ForegroundColor Yellow
    Backup-Path -Source $modelDir -Label "Ollama models" -SubDir "ollama\models"
  }
}

# ══════════════════════════════════════════════════════════
# 5. CARGO / RUST TOOLS
# ══════════════════════════════════════════════════════════

Write-Host "─── Rust / Cargo ───" -ForegroundColor Cyan

# Installed cargo tool list
$cargoList = Join-Path $BackupDir "cargo-installed.txt"
try {
  cargo install --list 2>$null | Out-File -FilePath $cargoList -Encoding UTF8
  Write-Host "  📁 cargo install list... ✓" -ForegroundColor Green
} catch {
  Write-Host "  ⊘ cargo install list — cargo not available" -ForegroundColor DarkGray
}

# Cargo config (if any crates.io tokens or registries are configured)
Backup-Path -Source "$env:USERPROFILE\.cargo\config.toml" -Label "Cargo config" -SubDir "cargo" -Optional
Backup-Path -Source "$env:USERPROFILE\.cargo\credentials.toml" -Label "Cargo credentials" -SubDir "cargo" -Optional

if (-not $SkipCargoRegistry) {
  Backup-Path -Source "$env:USERPROFILE\.cargo\registry" -Label "Cargo registry cache" -SubDir "cargo\registry" -Optional
}

# ══════════════════════════════════════════════════════════
# 6. GIT GLOBAL CONFIG
# ══════════════════════════════════════════════════════════

Write-Host "─── Git Configuration ───" -ForegroundColor Cyan
Backup-Path -Source "$env:USERPROFILE\.gitconfig" -Label ".gitconfig" -SubDir "git"
Backup-Path -Source "$env:USERPROFILE\.ssh" -Label "SSH keys" -SubDir "ssh" -Optional

# Git global ignore
Backup-Path -Source "$env:USERPROFILE\.gitignore_global" -Label "Git global ignore" -SubDir "git" -Optional

# ══════════════════════════════════════════════════════════
# 7. NODE / NPM GLOBAL PACKAGES LIST
# ══════════════════════════════════════════════════════════

Write-Host "─── Node.js / npm ───" -ForegroundColor Cyan

$npmList = Join-Path $BackupDir "npm-global-packages.txt"
try {
  npm ls -g --depth=0 2>$null | Out-File -FilePath $npmList -Encoding UTF8
  Write-Host "  📁 npm global packages list... ✓" -ForegroundColor Green
} catch {
  Write-Host "  ⊘ npm global packages — npm not available" -ForegroundColor DarkGray
}

# ══════════════════════════════════════════════════════════
# 8. BACKUP MANIFEST
# ══════════════════════════════════════════════════════════

Write-Host ""
Write-Host "─── Generating Backup Manifest ───" -ForegroundColor Cyan

$manifest = Join-Path $BackupDir "BACKUP-MANIFEST.txt"
@"
ShiroScout Backup Manifest
==========================
Date: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
Machine: $env:COMPUTERNAME
User: $env:USERNAME
Backup directory: $BackupDir

Contents:
$(($BackupLog | ForEach-Object { "  [$($_.Status)] $($_.Path) — $($_.Size)" }) -join "`n")

Restore Notes:
  - VS Code extensions: Run 'Get-Content vscode-extensions-list.txt | ForEach { code --install-extension $_ }'
  - npm global packages: Reinstall from npm-global-packages.txt via 'npm i -g <package>'
  - Ollama models: Run 'ollama pull <model>' for each model you need
  - Cargo tools: Reinstall from cargo-installed.txt via 'cargo install <tool>'
  - Git config: Copy .gitconfig back to %USERPROFILE%\.gitconfig
  - SSH keys: Copy ssh folder back to %USERPROFILE%\.ssh
  - Cline: Copy cline folder back to %USERPROFILE%\Documents\Cline
  - VS Code settings: Copy vscode-user files back to %APPDATA%\Code\User

Generated by backup-shiroscout.ps1
"@ | Out-File -FilePath $manifest -Encoding UTF8

# ─── Summary ──────────────────────────────────────────────

$totalItems = $BackupLog.Count
$copied = ($BackupLog | Where-Object { $_.Status -eq "Copied" }).Count
$skipped = ($BackupLog | Where-Object { $_.Status -like "Skipped*" }).Count
$errors = ($BackupLog | Where-Object { $_.Status -like "Error*" -or $_.Status -eq "NOT FOUND" }).Count

Write-Host ""
Write-Host "╔══════════════════════════════════════════════════╗" -ForegroundColor Green
Write-Host "║    Backup Complete                               ║" -ForegroundColor Green
Write-Host "╠══════════════════════════════════════════════════╣" -ForegroundColor Green
Write-Host "║  Total: $($totalItems.ToString().PadLeft(3)) items                          ║" -ForegroundColor White
Write-Host "║  Copied: $($copied.ToString().PadLeft(2))                                ║" -ForegroundColor Green
Write-Host "║  Skipped: $($skipped.ToString().PadLeft(1))                                ║" -ForegroundColor DarkGray
Write-Host "║  Errors: $($errors.ToString().PadLeft(2))                                 ║" -ForegroundColor $(if ($errors -gt 0) { "Red" } else { "White" })
Write-Host "╠══════════════════════════════════════════════════╣" -ForegroundColor Green
Write-Host "║  Location: $BackupDir" -ForegroundColor Cyan
Write-Host "║  Manifest: BACKUP-MANIFEST.txt" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════════════════╝" -ForegroundColor Green
Write-Host ""

# Open the backup folder
Invoke-Item $BackupDir