# PowerShell Command Validation Script

## Purpose
Tests every PowerShell command used by the ShiroScout app and produces a JSON pass/fail report.  
Runs natively via `powershell.exe` — no third-party tools required.

## Usage
```powershell
pwsh -File scripts/test-all-commands.ps1
```

## Output
Creates `test-reports/ps-cmdlet-report-DATE.json` with:
- `passed`: count of passing commands
- `failed`: count of failing commands
- `skipped`: count of skipped (destructive) commands
- `results[]`: array of {command, status, error, duration_ms}

## Rules
- Read-only commands: run normally
- Destructive commands: test with `-WhatIf` or skip with reason
- All errors caught via try/catch
- No external downloads or modules
- PowerShell 5.1+ compatible (Get-CimInstance available since PS 3.0)