# ShiroScout — Complete Tool Action Buttons

## Navbar Buttons (src/app/navbar.tsx)

- Find PC on network
- View network info
- Re-check
- RDP
- Settings (navbar)

---

## Sidenav Menu Items (src/app/sidenav.tsx)

### Overview
- Dashboard

### Fix It
- Disk
- Network
- Quick Fixes
- Advanced
- Windows Update
- Software
- Startup
- Processes
- Services

### AI Assistant
- AI Diagnostics
- Fix History

### Tools
- System Info
- Remote Tools
- Users

### Domain Tools (locked behind domain/SCCM)
- Group Policy
- AD Users
- SCCM Updates
- Action Items
- Software Center

### Logs
- Event Viewer
- Security
- Application
- Network Logs
- Export Logs

### Integrations
- Integrations
- Tickets

### Bottom
- Settings (sidenav)

---

## Page-Level Tool Action Buttons

### Dashboard (src/features/dashboard/dashboard.tsx)
- Refresh
- Analyze with AI
- Quick Fix
- Re-check
- Fix Now

### Disk (src/features/disk/disk.tsx)
- Refresh
- Disk Cleanup
- Check Disk Errors
- Optimize Drives
- Analyze Drive Space
- Fix NTFS Permissions
- Fix Disk Quota

### Network (src/features/network/network.tsx)
- Refresh
- Flush DNS
- Register DNS
- Release IP
- Renew IP
- Reset Winsock
- Reset TCP/IP
- Reset Firewall
- Trace Route
- Ping Gateway
- Ping DNS
- Test Network Path
- Network Diagnostic Report
- Reset Network Adapter
- Flush ARP Cache

### Quick Fixes (src/features/quick-fixes/quick-fixes.tsx)
- Run All Quick Fixes
- Clear Temp Files
- Clear Prefetch
- Clear Thumbnail Cache
- Clear DNS Cache
- Clear Browser Cache
- Restart Print Spooler
- Restart Windows Audio
- Restart Windows Update Service
- Fix Time Sync
- Rebuild Icon Cache
- Reset File Associations
- Fix Start Menu
- Fix Taskbar
- Fix Search Index
- Clear Windows Store Cache
- Run SFC Scan
- Run DISM Health
- Run DISM Restore

### Advanced (src/features/advanced/advanced.tsx)
- Refresh
- System Restore Point
- System Restore List
- SFC Scannow
- DISM CheckHealth
- DISM ScanHealth
- DISM RestoreHealth
- ChkDsk /f
- ChkDsk /r
- BCDEdit List
- BootRec /FixMbr
- BootRec /FixBoot
- BootRec /RebuildBcd
- Reset WMI Repository
- Rebuild Performance Counters
- Restart in Safe Mode
- Restart Normal Boot
- Enable Admin Account
- Disable Admin Account
- Sysprep Audit Mode
- Compact OS

### Windows Update (src/features/windows-update/windows-update.tsx)
- Check for Updates
- Install Pending
- List Installed KBs
- Clear WU Cache
- Reset WU Components
- WU Diagnostics
- Rollback KB5028997

### Software (src/features/software/software.tsx)
- Uninstall

### Startup (src/features/startup/startup.tsx)
- Disable
- Enable

### Processes (src/features/processes/processes.tsx)
- End Task
- End Task Tree
- Suspend Process
- Resume Process
- Process Properties

### Services (src/features/services/services.tsx)
- Start
- Stop
- Restart
- Enable
- Disable

### AI Diagnostics (src/features/ai-diagnostics/ai-diagnostics.tsx)
- Run Fix (L1 — Auto-Safe)
- Approve
- Skip
- Run Approved Fix
- Collect & Analyze Logs
- Re-Analyze
- Send
- Create Ticket

### Fix History (src/features/fix-history/fix-history.tsx)
*(No tool-action buttons — read-only log viewer with filter/search only)*

### System Info (src/features/system-info/system-info.tsx)
*(Returns null — component is empty)*

### Remote Tools (src/features/remote-tools/remote-tools.tsx)
- Launch RDP Session
- Enable Remote Desktop
- Disable Remote Desktop
- Check RDP Status
- RDP Certificate Info
- Test WinRM
- Enable PSRemoting
- Test PSRemoting
- Check WinRM Config
- Set WinRM Trusted Host
- Get Remote Hostname
- Remote Process List
- Remote System Info
- Remote Event Log
- Remote Services
- Remote Restart
- Remote Shutdown
- Schedule Restart (5m)
- Cancel Scheduled Shutdown

### Local Users (src/features/users/users.tsx)
- Unlock
- Enable
- Disable
- Reset PWD
- Properties
- Apply Reset
- Create

### Group Policy (src/features/group-policy/group-policy.tsx)
- Force GPUpdate
- GPUpdate /target:Computer
- GPUpdate /target:User
- GPUpdate /boot
- GPResult /r (Summary)
- GPResult HTML Report
- GPResult /scope Computer
- GPResult /scope User
- RSOP (Resultant Set)
- Test Domain Trust
- Repair Domain Trust
- DCDiag
- NLTest DC List
- Sync DC Time
- Klist (Kerberos Tickets)
- dsregcmd /status
- whoami /groups
- net config workstation

### AD Users (src/features/ad-users/ad-users.tsx)
- Search AD
- Unlock
- Enable
- Disable
- Reset PWD
- Properties

### SCCM Updates (src/features/sccm/sccm.tsx — SccmUpdates)
- Software Update Scan
- Machine Policy Retrieval
- Deploy Pending Updates
- View Update History

### Action Items (src/features/sccm/sccm.tsx — SccmActions)
- Force Evaluation Cycle
- Machine Policy Retrieval
- User Policy Retrieval
- Hardware Inventory Cycle
- Software Inventory Cycle
- Data Discovery Record
- Software Update Scan
- Software Update Deployment
- Application Deployment
- File Collection Cycle
- Windows Installer Source
- State Message Upload
- Branch Distribution Point
- Restart CcmExec
- CcmExec Log Check

### Software Center (src/features/sccm/sccm.tsx — SccmSoftwareCenter)
- Install
- Trigger App Policy
- Repair SCCM Client
- Open Software Center

### Event Viewer (src/features/event-viewer/event-viewer.tsx)
- Refresh

### Security Logs (src/features/security-logs/security-logs.tsx)
- Refresh

### Application Logs (src/features/app-logs/log-pages.tsx)
- Refresh

### Network Logs (src/features/app-logs/log-pages.tsx)
- Refresh

### Export Logs (src/features/app-logs/log-pages.tsx)
- CSV
- TXT
- JSON
- HTML
- Export System Log
- Export Application Log
- Export Security Log
- Export All + ZIP

### Integrations (src/features/integrations/integrations.tsx)
- Test Connection
- Save

### Tickets (src/features/tickets/tickets.tsx)
- New Ticket
- Send Ticket Email

### Settings (src/features/settings/settings.tsx)
- Save Settings (Detection)
- Save Settings (Display)
- Save Settings (Integration)
- Save All Providers

### Settings — LLM Providers (src/features/settings/llm-providers.tsx)
- Test Connection (Anthropic Claude)
- Test Connection (OpenAI)
- Test Connection (Google Gemini)
- Test Connection (DeepSeek)
- Test Connection (Mistral AI)
- Test Connection (Groq)
- Test Connection (OpenRouter)
- Test Connection (Ollama)
- Test Connection (LM Studio)
- Set API Key / Save (per cloud provider)
- Autodetect Local Instances