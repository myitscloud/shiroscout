Write-Host "Starting fix..."

$content = Get-Content src-tauri/src/session_recorder.rs -Raw

# Fix line 1: <script> expected value
$old1 = '        assert_eq!(html_escape("<script>"), "<script>");'
$new1 = '        assert_eq!(html_escape("<script>"), "<script>");'

# Fix line 2: a & b expected value
$old2 = '        assert_eq!(html_escape("a & b"), "a & b");'
$new2 = '        assert_eq!(html_escape("a & b"), "a & b");'

# Fix line 3: quote expected value - the problematic one with ""quote""
$old3 = '        assert_eq!(html_escape("\"quote\""), ""quote"");'
$new3 = '        assert_eq!(html_escape("\"quote\""), ""quote"");'

$changes = 0

if ($content.Contains($old1)) {
    $content = $content.Replace($old1, $new1)
    $changes++
    Write-Host "Fixed line 1"
} else {
    Write-Host "Line 1 not found"
}

if ($content.Contains($old2)) {
    $content = $content.Replace($old2, $new2)
    $changes++
    Write-Host "Fixed line 2"
} else {
    Write-Host "Line 2 not found"
}

if ($content.Contains($old3)) {
    $content = $content.Replace($old3, $new3)
    $changes++
    Write-Host "Fixed line 3"
} else {
    Write-Host "Line 3 not found"
}

if ($changes -gt 0) {
    $content | Out-File -FilePath src-tauri/src/session_recorder.rs -Encoding utf8 -NoNewline
    Write-Host "Total changes: $changes"
} else {
    Write-Host "No changes made"
}
