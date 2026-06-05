"""Replace Windows Update page buttons with UsoClient + COM-based commands."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\windows-update\windows-update.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# New button definitions — logical flow: scan → check reboot → download → install → one-liner → repair
new_buttons = """Update Tools \u2014 UsoClient (No External Modules)
            </div>
            <ToolBtn
              cmd="UsoClient StartScan"
              label="Scan for Updates"
              onRun={runTool}
              status={tools["Scan for Updates"] ?? "idle"}
              variant="success"
              info="Triggers Windows Update to scan for available updates. Safe read-only first step."
            />
            <ToolBtn
              cmd="if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') { Write-Output 'REBOOT REQUIRED' } else { Write-Output 'No reboot pending' }"
              label="Check Reboot Status"
              onRun={runTool}
              status={tools["Check Reboot Status"] ?? "idle"}
              variant="success"
              info="Checks the registry for the RebootRequired flag. Tells you whether a restart is needed to complete pending updates."
            />
            <ToolBtn
              cmd="UsoClient StartDownload"
              label="Download Updates"
              onRun={runTool}
              status={tools["Download Updates"] ?? "idle"}
              variant="success"
              info="Downloads all pending updates to the local cache. Does NOT install them. Safe \u2014 no restart risk."
            />
            <ToolBtn
              cmd="UsoClient StartInstall"
              label="Install Downloaded"
              onRun={runTool}
              status={tools["Install Downloaded"] ?? "idle"}
              variant="warning"
              rebootReq={true}
              info="Installs all previously downloaded updates. May trigger a reboot. Save your work first. Only run after Download Updates completes."
            />
            <ToolBtn
              cmd="UsoClient ScanInstallWait"
              label="Scan + Install (All-in-One)"
              onRun={runTool}
              status={tools["Scan + Install (All-in-One)"] ?? "idle"}
              variant="warning"
              rebootReq={true}
              info="Full pipeline: scan, download, AND install pending updates in one command. Will block until complete. May reboot automatically. Save all work first."
            />
            <ToolBtn
              cmd="$session = New-Object -ComObject Microsoft.Update.Session; $searcher = $session.CreateUpdateSearcher(); $updates = $searcher.Search('IsInstalled=0 and Type=''Software'''); $updates.Updates | Select-Object Title,@{n='KB';e={$_.KBArticleIDs -join ','}},MsrcSeverity,IsDownloaded | Format-Table -AutoSize"
              label="List Available Updates"
              onRun={runTool}
              status={tools["List Available Updates"] ?? "idle"}
              variant="success"
              info="Queries Microsoft Update via COM to list all pending updates with KB numbers and severity. Read-only \u2014 no changes made."
            />
            <ToolBtn
              cmd="Get-HotFix | Sort InstalledOn -Desc | Select-Object HotFixID,Description,InstalledOn -First 30 | Format-Table -AutoSize"
              label="List Installed KBs"
              onRun={runTool}
              status={tools["List Installed KBs"] ?? "idle"}
            />
            <ToolBtn
              cmd="Stop-Service wuauserv,bits -Force; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -EA 0; Start-Service wuauserv,bits"
              label="Clear WU Cache"
              onRun={runTool}
              status={tools["Clear WU Cache"] ?? "idle"}
              variant="warning"
            />
            <ToolBtn
              cmd="net stop wuauserv; net stop cryptsvc; net stop bits; net stop msiserver; net start wuauserv; net start cryptsvc; net start bits"
              label="Reset WU Components"
              onRun={runTool}
              status={tools["Reset WU Components"] ?? "idle"}
              variant="warning"
            />"""

# Find the old ToolBtn block and replace it
old_buttons_start = c.find('<ToolBtn\n              cmd="Get-WindowsUpdate')
if old_buttons_start != -1:
    # Find the end of the last old button section (right before the closing of the tools card)
    old_buttons_end = c.find('          </div>\n\n          {/* Last check info */}', old_buttons_start)
    if old_buttons_end != -1:
        c = c[:old_buttons_start] + new_buttons + '\n          </div>\n' + c[old_buttons_end + len('          </div>\n'):]
        print("[replace] buttons section")

# Remove the WU_SETTINGS_PS constant
wu_settings_marker = 'const WU_SETTINGS_PS = `'
wu_settings_end = '`.trim();'
ws_start = c.find(wu_settings_marker)
if ws_start != -1:
    ws_end = c.find(wu_settings_end, ws_start) + len(wu_settings_end)
    c = c[:ws_start] + c[ws_end + 1:]
    print("[remove] WU_SETTINGS_PS constant")

# Clean imports
c = c.replace(', getWuStatus, type WuStatus', '')
c = c.replace(', getWuStatus', '')
print("[clean]  imports")

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("\nDone.")