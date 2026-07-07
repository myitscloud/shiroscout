$lines = Get-Content "src-tauri/src/health_snapshot.rs"
$newLines = @()
$i = 0
while ($i -lt $lines.Count) {
    $line = $lines[$i]
    $newLines += $line
    if ($line -match '^\s+fix_id:\s*"([^"]+)"\.into\(\),$') {
        $fixIdValue = $matches[1]
        $indent = $line -replace 'fix_id:.*', ''
        $newLines += "$indent`command: rca::resolve_fix_id(`"$fixIdValue`").0.to_string(),"
    }
    if ($line -match '^\s+fix_id:\s*String::new\(\),$') {
        $indent = $line -replace 'fix_id:.*', ''
        $newLines += "$indent`command: String::new(),"
    }
    $i++
}
$newLines | Set-Content "src-tauri/src/health_snapshot.rs"
Write-Host "Done step 3"