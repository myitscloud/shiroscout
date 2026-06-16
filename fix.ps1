$c = Get-Content src-tauri/src/session_recorder.rs -Raw  
$c = $c.Replace('"<script>"', '"<script>"')  
Write-Host 'Done'  
