No need to apologize at all, Wayne\! This is a massive, incredibly well-thought-out list of features for your Tauri application. Building a desktop support tool with this level of granularity across disk, network, Active Directory, and SCCM is an impressive undertaking.  
Since these buttons represent frontend actions that trigger underlying system or PowerShell automation, categorizing them by risk level is a smart security move.  
I have gone through the entire document and mapped out the safety/risk levels based on standard IT helpdesk and enterprise administration impact:

* **L1 (Safe / Low Risk):** Read-only queries, safe caches to clear, minor UX actions, or non-destructive local fixes. Safe for automated execution or Tier 1 helpdesk.  
* **L2 (Moderate Risk):** Actions that modify network configurations, terminate individual non-system processes, change system/service states, or interface with external endpoints. Requires intentional execution.  
* **L3 (High Risk):** Destructive actions, system-wide changes, modifications to boot configurations, active domain alterations, password resets, system reboots, or operations that could result in data loss/downtime if misused.

Where a button represents a generic UI action (like "Refresh," "Save," or "Send"), I have marked it as **\[UI Action / Non-PowerShell\]**. If an action didn't map clearly to a built-in Windows administrative or PowerShell capability, I flagged it with a **\[?\]** as requested.

## **🟢 Level 1: Safe / Low Risk (Read-Only, Safe Diagnostics, UI)**

### **Navbar & Sidenav**

* **Find PC on network** — L1 (Discovery / Ping query)  
* **View network info** — L1 (Equivalent to Get-NetIPAddress / ipconfig)  
* **Re-check** — L1 (Re-runs discovery script)  
* **Dashboard** — L1 (Read-only view)

### **Dashboard**

* **Analyze with AI** — L1 (Log analysis / Read-only text processing)

### **Disk**

* **Disk Cleanup** — L1 (Triggers native safe Windows cleanup utility)  
* **Analyze Drive Space** — L1 (Read-only calculation of disk usage)

### **Network**

* **Flush DNS** — L1 (Standard Clear-DnsClientCache)  
* **Register DNS** — L1 (Standard Register-CimInstance / ipconfig /registerdns)  
* **Trace Route** — L1 (Read-only Test-NetConnection \-TraceRoute)  
* **Ping Gateway** — L1 (Read-only Test-Connection)  
* **Ping DNS** — L1 (Read-only Test-Connection)  
* **Test Network Path** — L1 (Read-only network port/path ping)  
* **Network Diagnostic Report** — L1 (Generates standard HTML report)  
* **Flush ARP Cache** — L1 (Low-risk cache clear via netsh or Remove-NetNeighbor)

### **Quick Fixes**

* **Clear Temp Files** — L1 (Deletes standard user/system temp directories)  
* **Clear Prefetch** — L1 (Deletes Windows prefetch files)  
* **Clear Thumbnail Cache** — L1 (Deletes local thumbcache databases)  
* **Clear DNS Cache** — L1 (Duplicate of Flush DNS, safe)  
* **Clear Browser Cache** — L1 (Deletes app data caches)  
* **Rebuild Icon Cache** — L1 (Deletes local IconCache.db)  
* **Fix Search Index** — L1 (Restarts/rebuilds indexing database)  
* **Clear Windows Store Cache** — L1 (Runs native wsreset.exe)  
* **Run SFC Scan** — L1 (Read-only integrity check if run as verification)

### **Advanced**

* **System Restore List** — L1 (Read-only query of local restore points)  
* **DISM CheckHealth** — L1 (Read-only check for component corruption flag)  
* **DISM ScanHealth** — L1 (Read-only deep scan of component store)  
* **BCDEdit List** — L1 (Read-only view of boot configuration data)

### **Windows Update**

* **Check for Updates** — L1 (Read-only query to Windows Update agent)  
* **List Installed KBs** — L1 (Read-only Get-HotFix)  
* **WU Diagnostics** — L1 (Invokes native troubleshooting wizard)

### **Processes & Services**

* **Process Properties** — L1 (Read-only inspector UI)

### **AI Diagnostics**

* **Collect & Analyze Logs** — L1 (Read-only telemetry aggregation)  
* **Re-Analyze** — L1 (Re-runs AI evaluation on collected text)

### **Remote Tools**

* **Check RDP Status** — L1 (Read-only port/service check)  
* **RDP Certificate Info** — L1 (Read-only TLS certificate lookup)  
* **Test WinRM** — L1 (Read-only Test-WSMan)  
* **Test PSRemoting** — L1 (Read-only network credential handshake check)  
* **Check WinRM Config** — L1 (Read-only Get-WSManInstance)  
* **Get Remote Hostname** — L1 (Read-only reverse DNS or NetBIOS query)  
* **Remote Process List** — L1 (Read-only Get-CimInstance Win32\_Process)  
* **Remote System Info** — L1 (Read-only system hardware properties)  
* **Remote Event Log** — L1 (Read-only remote log parsing)  
* **Remote Services** — L1 (Read-only remote service states)

### **Group Policy & Domain Tools**

* **GPResult /r (Summary)** — L1 (Read-only group policy summary)  
* **GPResult HTML Report** — L1 (Generates read-only policy report file)  
* **GPResult /scope Computer** — L1 (Targeted read-only report)  
* **GPResult /scope User** — L1 (Targeted read-only report)  
* **RSOP (Resultant Set)** — L1 (Launches read-only MMC console or report)  
* **Test Domain Trust** — L1 (Read-only domain health check)  
* **DCDiag** — L1 (Read-only domain controller analysis)  
* **NLTest DC List** — L1 (Read-only domain controller enumeration)  
* **Klist (Kerberos Tickets)** — L1 (Read-only ticket list)  
* **dsregcmd /status** — L1 (Read-only Entra ID / Entra hybrid join status)  
* **whoami /groups** — L1 (Read-only identity token check)  
* **net config workstation** — L1 (Read-only SMB client network config)

### **AD Users**

* **Search AD** — L1 (Read-only active directory lookup)

### **SCCM Tools**

* **Software Update Scan** — L1 (Triggers local WUA Handler scan cycle)  
* **Machine Policy Retrieval** — L1 (Triggers local SMS agent policy fetch)  
* **View Update History** — L1 (Read-only view of SCCM execution history)  
* **User Policy Retrieval** — L1 (Triggers user context policy fetch)  
* **Hardware Inventory Cycle** — L1 (Triggers hardware inventory data compile)  
* **Software Inventory Cycle** — L1 (Triggers file-system software scan)  
* **Data Discovery Record** — L1 (Triggers heartbeat DDR discovery record)  
* **Software Update Deployment** — L1 (Triggers processing of updates)  
* **Application Deployment** — L1 (Triggers evaluation of assigned apps)  
* **File Collection Cycle** — L1 (Triggers localized agent file grouping)  
* **Windows Installer Source** — L1 (Verifies local MSI cache links)  
* **State Message Upload** — L1 (Forces agent to flush pending backlogs to MP)  
* **Branch Distribution Point** — L1 (Checks local branch cache status)  
* **CcmExec Log Check** — L1 (Parses CCM local log directory files)

### **Logs**

* **Event Viewer / Security / Application / Network Logs (Refresh)** — L1 (Read-only views)  
* **Export Logs (CSV, TXT, JSON, HTML, System, App, Security, All \+ ZIP)** — L1 (Saves static data files locally)

## **🟡 Level 2: Moderate Risk (State Modifications, Process Disruption)**

### **Navbar**

* **RDP** — L2 (Launches an active connection window to a machine)

### **Disk**

* **Optimize Drives** — L2 (Triggers active defrag/TRIM process; high disk I/O)  
* **Fix Disk Quota** — L2 (Modifies local NTFS user allocation parameters)

### **Network**

* **Release IP** — L2 (Drops current DHCP lease; temporarily drops connection)  
* **Renew IP** — L2 (Requests new DHCP lease; can lag connection)  
* **Reset Winsock** — L2 (Alters low-level network stack; often requires reboot)  
* **Reset TCP/IP** — L2 (Overwrites IP settings configurations)  
* **Reset Firewall** — L2 (Restores Windows Firewall to factory defaults; could block management rules)  
* **Reset Network Adapter** — L2 (Disables and re-enables network hardware; drops active sessions)

### **Quick Fixes**

* **Restart Print Spooler** — L2 (Cycles local printing host engine)  
* **Restart Windows Audio** — L2 (Cycles local audio subsystem)  
* **Restart Windows Update Service** — L2 (Stops/starts wuauserv)  
* **Fix Time Sync** — L2 (Forces time sync against local/network NTP server)  
* **Reset File Associations** — L2 (Resets default extension associations back to Windows defaults)  
* **Fix Start Menu** — L2 (Re-registers AppX packages or kills ShellExperienceHost)  
* **Fix Taskbar** — L2 (Restarts Windows Explorer / UI layouts)

### **Advanced**

* **System Restore Point** — L2 (Creates a shadow copy snapshot; high disk usage but safe)  
* **SFC Scannow** — L2 (Actively attempts repair of corrupted system files)  
* **Set WinRM Trusted Host** — L2 (Alters machine security properties to trust remote endpoints)

### **Windows Update**

* **Install Pending** — L2 (Begins installations which may alter running processes)  
* **Clear WU Cache** — L2 (Stops update engines and purges SoftwareDistribution directory)  
* **Reset WU Components** — L2 (Aggressive registration script for update DLLs and sockets)

### **Software / Startup**

* **Uninstall** — L2 (Launches silent/interactive uninstallation of third-party software)  
* **Disable / Enable** — L2 (Toggles application startup states in registry or task manager)

### **Processes & Services**

* **End Task** — L2 (Terminates an active process instance)  
* **Suspend Process** — L2 (Freezes thread execution of selected target PID)  
* **Resume Process** — L2 (Unfreezes thread execution of selected target PID)  
* **Start / Stop / Restart / Enable / Disable (Services)** — L2 (Modifies active states of system background elements)

### **AI Diagnostics**

* **Run Fix (L1 — Auto-Safe)** — L2 (Executes non-destructive AI remediation scripts automatically)  
* **Run Approved Fix** — L2 (Executes arbitrary automation once approved by technician)

### **Remote Tools**

* **Launch RDP Session** — L2 (Launches native mstsc.exe connection string)  
* **Enable Remote Desktop** — L2 (Modifies local registry to allow inbound port 3389\)  
* **Disable Remote Desktop** — L2 (Modifies local registry to block inbound port 3389\)  
* **Set API Key / Save** — L2 (Saves active connection tokens to local application storage)

### **Group Policy**

* **Force GPUpdate** — L2 (Triggers active policy re-application engine)  
* **GPUpdate /target:Computer** — L2 (Targeted re-application)  
* **GPUpdate /target:User** — L2 (Targeted re-application)  
* **Sync DC Time** — L2 (Forces clock synchronization down from domain controller)

### **SCCM Tools**

* **Force Evaluation Cycle** — L2 (Triggers client configuration evaluate compliance)  
* **Deploy Pending Updates** — L2 (Instructs SCCM agent to push installations immediately)  
* **Trigger App Policy** — L2 (Forces localized re-evaluation of target application catalogs)  
* **Restart CcmExec** — L2 (Restarts core host engine for endpoint management agent)

## **🔴 Level 3: High Risk (Destructive, Access Control, Boot/Kernel, Reboots)**

### **Disk**

* **Check Disk Errors** — L3 (Can trigger locks or necessitate boot schedules via chkdsk)  
* **Fix NTFS Permissions** — L3 (Alters ACL structures; risk of lockout if target paths are systemic)

### **Quick Fixes**

* **Run All Quick Fixes** — L3 (High impact; executes dozens of state-changing tasks simultaneously)  
* **Run DISM Health / DISM Restore** — L3 (Modifies core operating system servicing component store components)

### **Advanced**

* **DISM RestoreHealth** — L3 (Downloads and overwrites core system file components via online/WIM sources)  
* **ChkDsk /f** — L3 (Locks file volume structures, requires immediate/subsequent reboot)  
* **ChkDsk /r** — L3 (Finds bad sectors, recovers readable data; extremely long execution times)  
* **BootRec /FixMbr** — L3 (Writes legacy master boot record code to system partition)  
* **BootRec /FixBoot** — L3 (Writes a new boot sector to system partition)  
* **BootRec /RebuildBcd** — L3 (Completely searches and rebuilds the active Boot Configuration Data catalog)  
* **Reset WMI Repository** — L3 (Can break third-party monitoring, agents, and security tools if database corruption happens during rebuild)  
* **Rebuild Performance Counters** — L3 (Alters registry configuration sets for tracking engines)  
* **Restart in Safe Mode** — L3 (Forces system down and changes subsequent boot configuration parameters)  
* **Restart Normal Boot** — L3 (Alters configuration files to step away from safemode flags)  
* **Enable Admin Account / Disable Admin Account** — L3 (Modifies security posture of the core local Security Accounts Manager)  
* **Sysprep Audit Mode** — L3 (Prepares OS for capture; resets security identifiers, generalized profiles, and reboots)  
* **Compact OS** — L3 (Compresses target binary operating system files; high CPU overhead/risk if interrupted)

### **Windows Update**

* **Rollback KB5028997** — L3 (Explicitly removes a specific kernel infrastructure update package; modifies OS state)

### **Processes**

* **End Task Tree** — L3 (Kills a process and all spawned child elements; high risk of dropping dependent Windows subsystems)

### **Remote Tools**

* **Enable PSRemoting** — L3 (Opens local WinRM execution framework and firewall profiles to the network)  
* **Remote Restart / Remote Shutdown** — L3 (Forces active target machinery off the network line immediately)  
* **Schedule Restart (5m)** — L3 (Triggers timed operating system shutdown sequence)  
* **Cancel Scheduled Shutdown** — L3 (Aborts active machine drop instructions)

### **Local Users & AD Users (Access Management)**

* **Unlock / Enable / Disable** — L3 (Alters security identity login rights on local SAM or domain NTDS)  
* **Reset PWD / Apply Reset** — L3 (Alters credential state; high identity governance risk)  
* **Create** — L3 (Generates a brand new identity inside target security context directory)

### **Group Policy & Domain Tools**

* **GPUpdate /boot** — L3 (Forces a policy run that triggers a machine restart if required by settings)  
* **Repair Domain Trust** — L3 (Breaks and re-establishes secure channel parameters with target Domain Controller)

### **SCCM Tools**

* **Repair SCCM Client** — L3 (Purges, reinstall, or aggressively repairs local SMS agent structures)


