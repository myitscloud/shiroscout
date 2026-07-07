# scripts/migrate-useSs.ps1
#
# Migrates all feature files from static `ss` import to reactive `useSs()` hook.
#
# What this script does:
# 1. Finds all .tsx files in src/features/ that import { ss } from theme
# 2. For each file:
#    a. Changes `import { ss } from "@/features/shell/theme"` to `import { useSs } from "@/features/shell/theme"`
#    b. Adds `const ss = useSs();` at the top of each component function body
#    c. All existing `ss.` references continue to work unchanged
#
# This is a best-effort script — some files may need manual adjustment.

$featureDir = "src/features"
$files = Get-ChildItem -Path $featureDir -Recurse -Filter "*.tsx" | Where-Object {
    $_.FullName -notmatch "\\node_modules\\"
}

$totalFiles = 0
$totalComponents = 0

foreach ($file in $files) {
    $content = Get-Content -Path $file.FullName -Raw
    $original = $content

    # Skip files that don't import ss
    if ($content -notmatch 'import.*\{ ss \}.*from.*theme') {
        continue
    }

    Write-Host "Processing: $($file.FullName)" -ForegroundColor Cyan
    $totalFiles++

    # Step 1: Replace the import
    #   import { ss } from "@/features/shell/theme"
    #   import { ss, useSs } from "@/features/shell/theme"
    # Both become: import { useSs } from "@/features/shell/theme"
    $content = $content -replace 'import\s*\{\s*ss\s*(,\s*useSs)?\s*\}\s*from\s*["'']@/features/shell/theme["'']', 'import { useSs } from "@/features/shell/theme"'

    # Step 2: Find all component/function definitions and add `const ss = useSs();`
    # We look for patterns like:
    #   export function ComponentName({
    #   function ComponentName({
    #   export default function ComponentName({
    #
    # And add `const ss = useSs();` after the opening brace

    # Match function declarations with props destructuring
    $pattern = '(export\s+)?(default\s+)?function\s+(\w+)\s*\(\s*\{[^}]*\}\s*\)\s*\{'
    $content = [regex]::Replace($content, $pattern, {
        param($match)
        $prefix = if ($match.Groups[1].Value) { $match.Groups[1].Value } else { "" }
        $default = if ($match.Groups[2].Value) { $match.Groups[2].Value } else { "" }
        $funcName = $match.Groups[3].Value
        $props = $match.Groups[0].Value

        # Skip if this function already has useSs
        $fullMatch = $match.Value
        $restOfFile = $content.Substring($match.Index + $match.Length)
        $closingBrace = $restOfFile.IndexOf('{')
        $afterBrace = if ($closingBrace -ge 0) { $restOfFile.Substring(0, $closingBrace + 1) } else { "" }

        # Check if useSs() is already called in this function (within first 200 chars)
        $functionBody = $content.Substring($match.Index + $match.Length, [Math]::Min(200, $content.Length - $match.Index - $match.Length))
        if ($functionBody -match 'useSs\(\)') {
            return $match.Value  # Already has useSs, skip
        }

        $totalComponents++
        Write-Host "  -> Added useSs() to function '$funcName'" -ForegroundColor Green
        return "$fullMatch`n`tconst ss = useSs();"
    })

    # Also match function declarations without props (e.g., export function Foo() {)
    $pattern2 = '(export\s+)?(default\s+)?function\s+(\w+)\s*\(\s*\)\s*\{'
    $content = [regex]::Replace($content, $pattern2, {
        param($match)
        $funcName = $match.Groups[3].Value

        $functionBody = $content.Substring($match.Index + $match.Length, [Math]::Min(200, $content.Length - $match.Index - $match.Length))
        if ($functionBody -match 'useSs\(\)') {
            return $match.Value
        }

        $totalComponents++
        Write-Host "  -> Added useSs() to function '$funcName'" -ForegroundColor Green
        return "$($match.Value)`n`tconst ss = useSs();"
    })

    # Step 3: Handle arrow function components
    # const ComponentName = ({ ... }) => {
    $pattern3 = 'const\s+(\w+)\s*=\s*\(\s*\{[^}]*\}\s*\)\s*=>\s*\{'
    $content = [regex]::Replace($content, $pattern3, {
        param($match)
        $funcName = $match.Groups[1].Value

        $functionBody = $content.Substring($match.Index + $match.Length, [Math]::Min(200, $content.Length - $match.Index - $match.Length))
        if ($functionBody -match 'useSs\(\)') {
            return $match.Value
        }

        $totalComponents++
        Write-Host "  -> Added useSs() to arrow function '$funcName'" -ForegroundColor Green
        return "$($match.Value)`n`tconst ss = useSs();"
    })

    # const ComponentName = () => {
    $pattern4 = 'const\s+(\w+)\s*=\s*\(\s*\)\s*=>\s*\{'
    $content = [regex]::Replace($content, $pattern4, {
        param($match)
        $funcName = $match.Groups[1].Value

        $functionBody = $content.Substring($match.Index + $match.Length, [Math]::Min(200, $content.Length - $match.Index - $match.Length))
        if ($functionBody -match 'useSs\(\)') {
            return $match.Value
        }

        $totalComponents++
        Write-Host "  -> Added useSs() to arrow function '$funcName'" -ForegroundColor Green
        return "$($match.Value)`n`tconst ss = useSs();"
    })

    if ($content -ne $original) {
        Set-Content -Path $file.FullName -Value $content -NoNewline
        Write-Host "  ✓ Saved" -ForegroundColor Green
    } else {
        Write-Host "  - No changes needed" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Migration complete!" -ForegroundColor Cyan
Write-Host "Files processed: $totalFiles" -ForegroundColor Cyan
Write-Host "Components updated: $totalComponents" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "1. Run 'npm run build' to check for TypeScript errors" -ForegroundColor Yellow
Write-Host "2. Fix any remaining issues manually" -ForegroundColor Yellow
Write-Host "3. Test the app in light mode" -ForegroundColor Yellow
