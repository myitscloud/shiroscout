$ErrorActionPreference = "Stop"

$root = "c:\Powershell-React-Material-Dashboard\shiroscout\src\features"

function SafePatch {
    param($relPath, $pageName)

    $path = Join-Path $root $relPath
    $content = [System.IO.File]::ReadAllText($path)

    # 1. Add useTerminal import
    $old = 'import { useEnvironment } from "@/features/environment/use-environment";'
    $new = 'import { useEnvironment } from "@/features/environment/use-environment";' + "`r`n" + 'import { useTerminal } from "@/features/terminal/terminal-context";'

    $content = $content.Replace($old, $new)

    # 2. Add hook destructuring  
    $old2 = 'const { addLog } = useEnvironment();'
    $new2 = 'const { addLog } = useEnvironment();' + "`r`n  const { startEntry, finishEntry, failEntry } = useTerminal();"

    $content = $content.Replace($old2, $new2)

    # 3. Add startEntry before first action addLog
    $old3 = 'addLog("log-warn", `[PROC] Killing'
    $new3 = 'const termId = startEntry(`kill ${proc.name}`, "processes");' + "`r`n    " + $old3
    $content = $content.Replace($old3, $new3)

    # 4. Add finishEntry after success addLog
    $old4 = 'addLog("log-ok", `[OK] ${proc.name} (PID ${proc.pid}) terminated`);'
    $new4 = $old4 + "`r`n      finishEntry(termId, { command: `kill ${proc.name} (PID ${proc.pid})`, stdout: `"Process terminated`", stderr: `"`", exit_code: 0, success: true, duration_ms: 0 });"
    $content = $content.Replace($old4, $new4)

    # 5. Add failEntry in error handler
    $old5 = 'addLog("log-err", `[ERR] Kill failed:'
    $new5 = 'const msg = err instanceof Error ? err.message : String(err);' + "`r`n      failEntry(termId, msg);" + "`r`n      " + $old5
    $content = $content.Replace($old5, $new5)

    [System.IO.File]::WriteAllText($path, $content)

    Write-Host "Patched: $pageName"
}

# Apply to processes.tsx (kill button)
SafePatch "processes\processes.tsx" "processes"

Write-Host "Done."