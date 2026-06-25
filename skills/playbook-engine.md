# Skill: Diagnostic Runbook (Playbook) Engine

**Domain**: Windows Support Automation, IT Systems Engineering
**Category**: Automated Diagnostics & Orchestration
**Triggers**: "runbook design", "playbook schema", "write a playbook", "idempotency rules", "risk categorization", "automated repair", "runbook template"

---

## 1. Purpose

To define the architecture, JSON schema, and execution standards for the ShiroScout Playbook (Runbook) Engine. The engine serves as a headless digital L1/L2 support technician, executing automated, state-driven, and highly deterministic diagnostic and remediation routines across target endpoints.

---

## 2. Playbook Engine Architecture & Schema

The Playbook Engine is split cleanly into three modules:
1.  **Frontend Layer (React)**: Manages UI stepper progression, real-time terminal streams, and triggers interactive approvals.
2.  **Orchestration Layer (Rust)**: Reads the playbook JSON definitions, manages current step pointers, and evaluates conditional `on_success` / `on_failure` routing in background threads.
3.  **Execution Layer (PowerShell 7)**: Bypasses execution policies locally to run high-performance diagnostic and remediation cmdlets on the metal.

### 2.1 The Standard Playbook JSON Schema
Every playbook must be defined as a structured, declarative object in our definitions repository:

```json
{
  "runbook_id": "rb_win_update_triage",
  "name": "Windows Update Triage & Repair",
  "description": "Diagnoses common Windows Update failures and clears corrupted caches.",
  "steps": [
    {
      "step_id": "check_wuauserv",
      "name": "Check Windows Update Service Status",
      "action_type": "powershell_command",
      "script_target": "Get-Service wuauserv | Select-Object -ExpandProperty Status",
      "expected_outcome": "Running",
      "on_success": "check_disk_space",
      "on_failure": "attempt_service_start"
    },
    {
      "step_id": "attempt_service_start",
      "name": "Start Windows Update Service",
      "action_type": "powershell_command",
      "script_target": "Start-Service wuauserv",
      "on_success": "check_wuauserv",
      "on_failure": "flag_critical_error"
    }
  ]
}
```

---

## 3. The Four Pillars of Execution

Every playbook running in ShiroScout must conform to these four core pillars:

### 3.1 Assess (Triage & Discovery)
*   **Elevation Check**: Verify if the context is running with Local Administrator privileges immediately. If a step needs elevation, the engine must pause and prompt the user.
*   **Environment Baselining**: Verify all network conditions, paths, and dependencies before starting.

### 3.2 Analyze (Intelligent Risk Categorization)
Output from steps must be structured and classified into color-coded risk buckets:
*   **🟢 Healthy (Informational)**: Actions succeeded, system parameters are within ideal thresholds.
*   **🟡 Warning (Risk Detected)**: Degraded performance, suspended protections (e.g., BitLocker suspended, temp directory >20GB).
*   **🔴 Critical (Action Required)**: Hard OS failures requiring immediate remediation (e.g., failed SMART checks, crashed service, missing WSUS registry entries).

### 3.3 Repair (Automated & Idempotent Remediation)
*   **Idempotency (STRICT)**: Every script block must be safe to execute multiple times. If a key is set or a folder is deleted, the script must exit gracefully with `0` rather than throwing exceptions on subsequent runs.
*   **Backup & Rollbacks**: destructive changes must back up states (e.g., registry key backups, folder snapshots) before modifications, offering an interactive "Undo" option to the user on failure.

### 3.4 Conclude (Audit Log & Conclude)
*   **Structured Reports**: Generate exportable markdown reports optimized for pasting into ticketing systems (ServiceNow/Jira).
*   **Resource Reclamation**: Ensure all background PowerShell pipelines are closed, temporary `.ps1` or cache assets are scrubbed, and memory is reclaimed on completion.

---

## 4. Top Playbook Templates (from Top 150 Help Desk Issues)

The following five templates represent high-signal support playbooks mapped from the most frequent enterprise IT ticket categories:

### 4.1 Playbook: Network & Remote Connectivity Triage
*   **Symptom**: "No Internet, Secured" / Random Wi-Fi drops.
*   **Root Cause**: Corrupted IP stack, bad DNS cache, or faulty WLAN profile.
*   **Execution Steps**:
    1.  *DNS Flush*: `ipconfig /flushdns` (Tier 1, Auto-Execute)
    2.  *IP Stack Reset*: `netsh int ip reset` (Tier 2, Prompt User)
    3.  *WLAN Profile Cleanup*: Identify profile name and run `netsh wlan delete profile name="<name>"` (Tier 2).

### 4.2 Playbook: Windows Update Repair
*   **Symptom**: Windows Update stuck at 99% or failing with `0x80070002`.
*   **Root Cause**: Corrupted download cache or deleted service keys.
*   **Execution Steps**:
    1.  *Stop Update Service*: `Stop-Service wuauserv -Force` (Tier 2)
    2.  *Purge Cache*: `Remove-Item -Path "C:\Windows\SoftwareDistribution\Download\*" -Recurse -Force` (Tier 2)
    3.  *Clear Pendings*: `dism.exe /online /cleanup-image /revertpendingactions` (Tier 3, Double-Confirm)
    4.  *Start Update Service*: `Start-Service wuauserv` (Tier 2)

### 4.3 Playbook: Print Spooler Recovery
*   **Symptom**: Print spooler terminates automatically, printer offline, or printing infinite garbage.
*   **Root Cause**: Corrupted spool queue files or legacy print driver processor mismatches.
*   **Execution Steps**:
    1.  *Stop Spooler*: `Stop-Service Spooler -Force` (Tier 2)
    2.  *Purge Print Queues*: `Remove-Item -Path "C:\Windows\System32\spool\PRINTERS\*" -Recurse -Force` (Tier 2)
    3.  *Set Processor Mode*: Set raw datatype for target port using `Set-Printer -Name "<name>" -PrintProcessor "WinPrint" -Datatype "RAW"` (Tier 3)
    4.  *Start Spooler*: `Start-Service Spooler` (Tier 2)

### 4.4 Playbook: Local Profile & Windows Hello PIN Reset
*   **Symptom**: "Logged in with a temporary profile" / NGC Pin corrupted.
*   **Root Cause**: Corrupted local credential storage (NGC folder) or registry SID keys appended with `.bak`.
*   **Execution Steps**:
    1.  *Pause Hello Auth*: `Stop-Service -Name WbioSrvc -Force` (Tier 2)
    2.  *Take Ownership of NGC*: `takeown /f C:\Windows\ServiceProfiles\LocalService\AppData\Local\Microsoft\NGC /r /d y` (Tier 3)
    3.  *Reset Permissions & Wipe*: `icacls C:\Windows\ServiceProfiles\LocalService\AppData\Local\Microsoft\NGC /grant administrators:F /t` followed by wiping contents (Tier 3, Double-Confirm)
    4.  *Registry Profile Repair*: Scan `ProfileList` for duplicate SID mapping entries with `.bak` suffixes, renaming to restore active profiles (Tier 3)

### 4.5 Playbook: Secure Channel Repair
*   **Symptom**: "The trust relationship between this workstation and the primary domain failed."
*   **Root Cause**: Secure channel passwords out of sync with Active Directory.
*   **Execution Steps**:
    1.  *Verify Time Drift*: Sync local clock with NTP using `w32tm /resync` (Tier 2)
    2.  *Validate Secure Channel*: `Test-ComputerSecureChannel` (Tier 1)
    3.  *Repair Secure Channel*: `Test-ComputerSecureChannel -Repair -Credential (Get-Credential)` (Tier 3)
