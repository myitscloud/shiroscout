$c = Get-Content 'SHIROSCOUT-TASKS.md' -Raw
$old = '| 2026-06-14 | **Session 4 — Fix Library inline terminal removed**'
$idx = $c.IndexOf($old)
if ($idx -ge 0) {
    $end = $c.IndexOf("`r`n`r`n---", $idx)
    if ($end -lt 0) { $end = $c.Length }
    $newEntry = "| 2026-06-15 | **Desktop Health command field**: Added ``command: String`` field to ``HealthFinding`` struct. All 14 health checks now resolve their fix_id through ``rca::resolve_fix_id()`` so the frontend receives the actual PowerShell command string. Added ``use crate::rca;`` import. Cargo check + npm run build both clean. | Audit other pages for inline terminals (network.tsx has per-tool panels) | 64% |`r`n"
    $c = $c.Substring(0, $end) + $newEntry + $c.Substring($end)
    Set-Content 'SHIROSCOUT-TASKS.md' -Value $c -NoNewline
    Write-Host 'Done'
} else { Write-Host 'Not found' }