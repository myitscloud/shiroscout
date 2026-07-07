$c = Get-Content "src-tauri/src/health_snapshot.rs" -Raw

# Step 2: Add command field to struct definition
$old = "    pub fix_id: String,`r`n    /// Human-readable current value (e.g. `"Off`", `"12%`", `"7 days old`")"
$new = "    pub fix_id: String,`r`n    /// The actual PowerShell command resolved from the fix_id catalog.`r`n    /// Populated by resolve_fix_id() so the frontend never sees catalog names.`r`n    pub command: String,`r`n    /// Human-readable current value (e.g. `"Off`", `"12%`", `"7 days old`")"
$c = $c -replace [regex]::Escape($old), $new

# Step 3: Add command: line after every fix_id: "something", line
# Use a regex callback via [regex]::Replace
$re = [regex]'(\s+fix_id:\s*"([^"]*)",)\r?\n'
$c = $re.Replace($c, {
    param($m)
    $indent = $m.Groups[1].Value
    $val = $m.Groups[2].Value
    return "$indent`r`n$indent" + 'command: rca::resolve_fix_id("' + $val + '").0.to_string(),' + "`r`n"
})

Set-Content "src-tauri/src/health_snapshot.rs" -Value $c -NoNewline
Write-Host "Done all steps"