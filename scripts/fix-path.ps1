$machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
if ($machinePath -match '"') {
    $fixedPath = $machinePath -replace '"', ''
    [Environment]::SetEnvironmentVariable('Path', $fixedPath, 'Machine')
    Write-Host "Successfully fixed the Machine Path by removing quotes!"
} else {
    Write-Host "No quotes found in Machine Path."
}
Start-Sleep -Seconds 3
