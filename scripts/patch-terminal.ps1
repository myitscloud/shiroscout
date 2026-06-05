$ErrorActionPreference = "Stop"

function Patch-File {
    param($Path, $PageName)
    
    $c = [System.IO.File]::ReadAllText($Path)
    $orig = $c
    
    # Step 1: Add useTerminal import
    $importPattern = 'import { useEnvironment } from "@/features/environment/use-environment";'
    $importReplace = "import { useEnvironment } from `"@/features/environment/use-environment`";`r`nimport { useTerminal } from `"@/features/terminal/terminal-context`";"
    if ($c -match [regex]::Escape($importPattern)) {
        $c = $c -replace [regex]::Escape($importPattern), $importReplace
        Write-Host "  [import] $PageName"
    }
    
    # Step 2: Add hook destructuring
    $hookPattern = 'const { addLog } = useEnvironment();'
    $hookReplace = "const { addLog } = useEnvironment();`r`n  const { startEntry, finishEntry, failEntry } = useTerminal();"
    if ($c -match [regex]::Escape($hookPattern)) {
        $c = $c -replace [regex]::Escape($hookPattern), $hookReplace
        Write-Host "  [hook]   $PageName"
    }
    
    if ($c -ne $orig) {
        [System.IO.File]::WriteAllText($Path, $c)
        Write-Host "  -> saved $PageName"
    } else {
        Write-Host "  = no changes $PageName"
    }
}

$root = "c:\Powershell-React-Material-Dashboard\shiroscout\src\features"

# Processes page - add terminal support
Patch-File "$root\processes\processes.tsx" "processes"

# Services page - add terminal support
Patch-File "$root\services\services.tsx" "services"

# Disk page - add terminal support
Patch-File "$root\disk\disk.tsx" "disk"

Write-Host "Complete."