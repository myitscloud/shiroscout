$lines = Get-Content "src-tauri/src/health_snapshot.rs"
$newLines = @()
$i = 0
while ($i -lt $lines.Count) {
    $line = $lines[$i]
    $newLines += $line
    # Check if this line has fix_id: and ends with a comma
    if ($line -match '^\s+fix_id:\s*"(.*)",\s*$') {
        $fixIdValue = $matches[1]
        # Add command: line after fix_id: line
        $indent = $line -replace 'fix_id:.*', ''
        $newLines += "$indent`command: crate::rca::resolve_fix_id(`"$fixIdValue`").0.to_string(),"
    }
    $i++
}
$newLines -join "`r`n" | Set-Content "src-tauri/src/health_snapshot.rs" -NoNewline
Write-Host "Done. Added command: lines after all fix_id: entries."