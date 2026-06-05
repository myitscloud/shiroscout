# Add terminal panel logging to feature pages that run PowerShell actions.
param([switch]$DryRun)

function Add-TerminalLogging {
    param($Path, $PageName)

    $content = Get-Content $Path -Raw -Encoding UTF8
    $original = $content

    # 1. Add useTerminal import after useEnvironment
    if ($content -notmatch 'useTerminal') {
        $content = $content -replace (
            "import \{ useEnvironment \} from `"@/features/environment/use-environment`";",
            "import { useEnvironment } from `"@/features/environment/use-environment`";`r`nimport { useTerminal } from `"@/features/terminal/terminal-context`";"
        )
    }

    # 2. Add hook destructuring after useEnvironment hook
    if ($content -match 'const \{ addLog \} = useEnvironment\(\);' -and $content -notmatch 'startEntry') {
        $content = $content -replace (
            'const \{ addLog \} = useEnvironment\(\);',
            "const { addLog } = useEnvironment();`r`n  const { startEntry, finishEntry, failEntry } = useTerminal();"
        )
    }

    # 3. Add terminal entry before the first addLog call in each action handler
    # Pattern: addLog("log-warn" or addLog("log-info" or addLog("log-err" 
    # We add startEntry just before the action starts
    
    # For processes: add termId before "addLog(`"log-warn`", ...Killing..."
    if ($content -match 'addLog\("log-warn",\s*``\[PROC\] Killing') {
        $content = $content -replace (
            '(addLog\("log-warn",\s*``\[PROC\] Killing [^`]+\``…)',
            'const termId = startEntry(`kill ${proc.name}`, "processes");`r`n    $1'
        )
    }

    # Add finishEntry on success (after the "terminated" addLog) 
    if ($content -match 'addLog\(\s*"log-ok",\s*``\[OK\].*terminated''\)' -and $content -notmatch 'finishEntry.*termId') {
        $content = $content -replace (
            '(addLog\(\s*"log-ok",\s*``\[OK\] \$\{[^}]+\} terminated''\))',
            '$1`r`n      finishEntry(termId, { command: `kill ${proc.name}`, stdout: "Process terminated", stderr: "", exit_code: 0, success: true, duration_ms: 0 });'
        )
    }

    # Add failEntry on error (before the addLog log-err)
    if ($content -match 'addLog\(\s*"log-err",.*Kill failed' -and $content -notmatch 'failEntry.*termId') {
        $content = $content -replace (
            '(addLog\(\s*"log-err",\s*``\[ERR\] Kill failed)',
            'const msg = err instanceof Error ? err.message : String(err);`r`n      failEntry(termId, msg);`r`n      $1'
        )
    }

    if ($content -ne $original) {
        if (-not $DryRun) {
            [System.IO.File]::WriteAllText($Path, $content, [System.Text.UTF8Encoding]::new($false))
        }
        Write-Host "  ✓ $PageName"
        return $true
    } else {
        Write-Host "  = $PageName (no changes)"
        return $false
    }
}

$root = "c:\Powershell-React-Material-Dashboard\shiroscout\src\features"

Add-TerminalLogging "$root\services\services.tsx" "services"
Add-TerminalLogging "$root\processes\processes.tsx" "processes"
Add-TerminalLogging "$root\disk\disk.tsx" "disk"

Write-Host "Done. Run with -DryRun to preview."