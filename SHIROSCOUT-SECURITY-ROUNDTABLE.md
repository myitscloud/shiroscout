# ShiroScout Security & UX Roundtable
> **Document name:** `SHIROSCOUT-SECURITY-ROUNDTABLE.md`  
> **Purpose:** Starter document for team roundtable discussions on security, UX, and architectural decisions  
> **Last updated:** 2026-05-29  
> **Agents:** UX Designer, NetSec Engineer  
> **Scope:** Entire codebase (React 18 + TypeScript + MUI v5 + Tauri v2 + Rust)

---

## Table of Contents
1. [Audit Findings by Severity](#audit-findings-by-severity)
2. [Core Security & Networking Risks](#core-security--networking-risks)
3. [Recommended Rules for the Decision Team](#recommended-rules-for-the-decision-team)
4. [Navigating the Compromise: Security vs. Functionality](#navigating-the-compromise-security-vs-functionality)
5. [Todo Checklist](#todo-checklist)
6. [Scorecard](#scorecard)
7. [GitHub Issue Links](#github-issue-links)

---

## Audit Findings by Severity

### 🔴 Critical — Must Fix Immediately

1. **Arbitrary PowerShell execution exposed to renderer**  
   `src-tauri/src/main.rs:36-49` — The `run_ps` Tauri command lets the frontend execute any PowerShell command. The denylist (`ps.rs:23-28`) blocks only 4 patterns + standalone `iex`. Bypassable via char-code reconstruction, alternate cmdlets, or encoding. A webview compromise = full system access.

2. **Unescaped command injection in `run_remote`**  
   `src-tauri/src/ps.rs:117-130` — The `cmd` argument is embedded raw into `Invoke-Command -ScriptBlock { {cmd} }`. A `}` in the command prematurely closes the script block, letting an attacker execute arbitrary code on the *remote* machine.

### 🟠 High — Fix In Next Sprint

3. **SMTP password stored in plaintext JSON**  
   `src-tauri/src/config.rs:29-30` — Saved to `app_data_dir/config.json` unencrypted. Move to OS keyring.

4. **Sidebar is an 883-line monolith**  
   `src/app/sidenav.tsx:1-883` — 29 inline SVG icons, hardcoded badge counts. Extract icons to `src/components/icons/`.

5. **Raw Rust error strings shown to users**  
   `integrations.tsx`, `tickets.tsx` — SMTP errors displayed verbatim. Wrap in user-friendly messages.

6. **`send_wol` MAC address interpolation**  
   `src-tauri/src/main.rs:329-337` — MAC address interpolated into PS format string; braces could break the script block.

### 🟡 Medium — Fix Within 30 Days

7. **No Content-Security-Policy** — `src-tauri/tauri.conf.json`
8. **Port 0-65535 accepted blindly in SMTP** — `src-tauri/src/main.rs:543`
9. **Empty `title: ""` in Settings sidebar** — `src/app/sidenav.tsx:566-587`
10. **"Fix History" miscategorized under "AI Assistant"** — `src/app/sidenav.tsx:522-523`
11. **Hardcoded badge counts in sidebar** — `src/app/sidenav.tsx`
12. **No responsive breakpoints** — All feature files
13. **Zero accessibility** — All feature files
14. **Destructive actions lack confirmation dialogs** — `src/features/quick-fixes/quick-fixes.tsx`

### 🟢 Low — Nice to Have

15. **Inline styles dominate every file**
16. **Empty states use technical logging language**
17. **AI multi-provider UI is misleading**
18. ✅ **API key stored in keyring** — Confirmed secure
19. ✅ **SQLite queries parameterized** — Confirmed secure
20. ✅ **Dependency versions current** — No known CVEs

---

## Core Security & Networking Risks

> **Enterprise Architecture Dilemma:** When you mix a high-level web interface (React), a systems-level backend (Rust), and deep OS automation (PowerShell), you are essentially building a powerful remote execution engine. If it isn't locked down tightly, it can quickly become a massive security liability.

### Key Attack Vectors

* **PowerShell Injection (Command Injection):** If user input from the React frontend is concatenated directly into a PowerShell string in Rust, an attacker can input malicious characters (like `;`, `&`, or `|`) to execute arbitrary, unauthorized code.

* **Privilege Escalation:** If the backend Rust service runs as `NT AUTHORITY\SYSTEM` or a local Administrator, *every* PowerShell command executed by the app inherits those massive privileges. If a standard user accesses the app, they suddenly have administrative power over the host.

* **Execution Policy Bypass:** Attackers frequently use flags like `-ExecutionPolicy Bypass` to skirt around local script signing rules. The app needs to execute scripts legitimately without completely blinding the OS to malicious external scripts.

* **Logging and Blind Spots:** PowerShell is a prime target for attackers. If script block logging (`Event ID 4104`) isn't enabled on the host, you will have zero visibility into what the application actually executed if a breach occurs.

* **Network Exposure (WinRM/SSH):** If the Rust backend executes commands on *remote* machines, it relies on protocols like WinRM (HTTP/HTTPS) or SSH. Exposing these ports across the network increases the lateral movement risk if the app is compromised.

---

## Recommended Rules for the Decision Team

To keep the application functional without handing over the keys to the kingdom, adopt these five architecture rules:

### Rule 1: Never Pass Raw Strings (Parameterized Inputs Only)
Do not let the backend construct commands via string interpolation (e.g., `$"Get-Service {userInput}"`). Treat PowerShell like a SQL database. Pass inputs strictly as **arguments** or parameters to a pre-defined script block or script file.

### Rule 2: Decouple the Execution Context (Just Enough Administration)
Instead of granting the web application broad administrative rights, leverage Windows **JEA (Just Enough Administration)**.
* JEA allows you to create a specific PowerShell endpoint.
* The application connects to this endpoint using a non-privileged account.
* The endpoint *only* allows a strict whitelist of specific cmdlets to run, and it runs them on behalf of the user with elevated privileges safely mapped on the backend.

### Rule 3: Enforce Constrained Language Mode
Configure the PowerShell sessions opened by the Rust backend to run in **Constrained Language Mode**. This restricts advanced features (like direct .NET framework calls or Windows API access) that malware and advanced exploits use, limiting the environment to basic, safe automation.

### Rule 4: Implement Strict Role-Based Access Control (RBAC)
* **Standard Users:** Can only trigger read-only or low-impact commands (e.g., checking a service status).
* **Admin Users:** Can trigger state-changing commands (e.g., restarting a service).
* The Rust backend must **re-verify** these roles before passing anything to PowerShell—never trust the frontend alone.

### Rule 5: Turn on Deep Auditing
Ensure that **Script Block Logging** and **Module Logging** are enabled via Group Policy on the execution hosts. Every single line of code passed from Rust into PowerShell should be sent to the Windows Security Event Log and forwarded to a SIEM.

---

## Navigating the Compromise: Security vs. Functionality

When your team hits a wall deciding between locking a feature down or making it usable, use this matrix to isolate risk factors rather than resorting to an all-or-nothing approach:

| Feature Intent | The High-Risk Approach | The Balanced Compromise (Recommended) |
| --- | --- | --- |
| **User Access** | Give the app to everyone; run commands as a local domain admin. | Deploy the app via **Intune/SCCM** only to specific IT staff machines. Authenticate users via Entra ID (Azure AD) or local AD groups. |
| **Target Execution** | Run the Rust backend directly on a critical production server. | Isolate the application backend on a dedicated, hardened management gateway/jump box. Use constrained WinRM to touch target endpoints. |
| **Command Flexibility** | Allow users to type custom PowerShell syntax into a text box. | Hardcode specific scripts into the Rust binary or an encrypted configuration file. The user only interacts with drop-down menus, toggles, and validated text boxes (e.g., validating that an input is strictly an IP address format). |

### Isolating Risk via Architecture (Worker Queue Model)
If a specific PowerShell command absolutely *must* run with full local administrative privileges, **do not give those privileges to the web application user.** Instead:
1. The React app writes a request to a highly secured database or queue.
2. A separate, decoupled Windows Service (written in Rust) watches that queue.
3. The service pulls the job, validates it against a strict set of business rules.
4. The service executes the PowerShell task locally and writes the output back.
5. This completely cuts off the end-user from direct interaction with the command line interface.

---

### 🔑 First Question for Your Meeting
**Will this application be running PowerShell commands locally on the app's host machine, or is it intended to manage remote machines across the network?**  
How your team approaches network isolation and WinRM security will completely depend on that distinction.

---

## 📋 Todo Checklist

### Security (ordered by severity)

- [ ] **CRIT** Tighten `run_ps` denylist + add structured command allowlist (`main.rs:36-49`, `ps.rs:23-28`)
- [ ] **CRIT** Escape `cmd` before embedding in `Invoke-Command -ScriptBlock` (`ps.rs:117-130`)
- [ ] **HIGH** Move SMTP password from plaintext `config.json` to OS keyring (`config.rs:29-30`)
- [ ] **HIGH** Validate brace characters in MAC address for `send_wol` (`main.rs:329-337`)
- [ ] **MED** Add Content-Security-Policy to `tauri.conf.json`
- [ ] **MED** Validate SMTP port range (1-65535, reject 0) (`main.rs:543`)

### UX/UI (ordered by severity)

- [ ] **HIGH** Refactor 883-line sidebar — extract icons to `src/components/icons/`, split sections into sub-components (`sidenav.tsx:1-883`)
- [ ] **HIGH** Wrap SMTP error strings in user-friendly messages (`integrations.tsx`, `tickets.tsx`)
- [ ] **MED** Fix Settings sidebar section — add label or separator for empty title (`sidenav.tsx:566-587`)
- [ ] **MED** Move "Fix History" out of "AI Assistant" section into "Logs" (`sidenav.tsx:522-523`)
- [ ] **MED** Remove or make dynamic the hardcoded sidebar badge counts (`sidenav.tsx`)
- [ ] **MED** Add confirmation dialogs to destructive quick-fix actions (`quick-fixes.tsx`)
- [ ] **LOW** Extract reusable styled components to reduce inline style duplication
- [ ] **LOW** Rewrite empty-state messages in user-friendly language
- [ ] **MED** Add responsive breakpoints to all pages
- [ ] **MED** Add aria-labels, focus trapping, and keyboard navigation to all modals and controls
- [ ] **LOW** Update AI provider UI to reflect actual backend support or implement remaining providers

### Architecture Decisions (for the roundtable)

- [x] **RESOLVED** Decide: Local execution only, remote management, or both? → **Both** (see Q&A #1)
- [ ] **DISCUSS** Evaluate JEA (Just Enough Administration) as an execution boundary
- [ ] **DISCUSS** Evaluate Constrained Language Mode for PS sessions
- [ ] **DISCUSS** Define RBAC model: Standard vs Admin user capabilities
- [ ] **DISCUSS** Enable Script Block Logging (Event ID 4104) on execution hosts
- [ ] **DISCUSS** Evaluate Worker Queue Model for high-privilege operations
- [ ] **DISCUSS** Decide authentication mechanism: Entra ID, local AD, or local accounts
- [ ] **DISCUSS** Determine deployment strategy: Intune, SCCM, or manual MSI

---

## 📊 Scorecard

| Category | Grade | Critical | High | Medium | Low |
|----------|-------|----------|------|--------|-----|
| Security | **C+** | 2 | 3 | 3 | 2 |
| UX / UI  | **C**  | 2 | 6 | 3 | 3 |

---

## 🔗 GitHub Issue Links

| # | Severity | Title | Labels |
|---|----------|-------|--------|
| [#97](https://github.com/myitscloud/shiroscout/issues/97) | 🔴 CRITICAL | Arbitrary PowerShell execution exposed to renderer via run_ps | security |
| [#98](https://github.com/myitscloud/shiroscout/issues/98) | 🔴 CRITICAL | Unescaped command injection in run_remote (Invoke-Command -ScriptBlock) | security |
| [#99](https://github.com/myitscloud/shiroscout/issues/99) | 🟠 HIGH | SMTP password stored in plaintext JSON (config.json) | security,backend,technical-debt |
| [#100](https://github.com/myitscloud/shiroscout/issues/100) | 🟠 HIGH | Sidebar is an 883-line monolith — needs refactoring | ux,frontend,technical-debt |
| [#101](https://github.com/myitscloud/shiroscout/issues/101) | 🟠 HIGH | Raw Rust error strings exposed to users in SMTP flow | ux,frontend |
| [#102](https://github.com/myitscloud/shiroscout/issues/102) | 🟠 HIGH | send_wol MAC address interpolation risks PS script block escape | security,backend |
| [#103](https://github.com/myitscloud/shiroscout/issues/103) | 🟡 MEDIUM | No Content-Security-Policy in Tauri config | security,backend |
| [#104](https://github.com/myitscloud/shiroscout/issues/104) | 🟡 MEDIUM | SMTP port accepts 0-65535 with no validation | security,backend |
| [#105](https://github.com/myitscloud/shiroscout/issues/105) | 🟡 MEDIUM | Settings sidebar section has empty title | ux,frontend |
| [#106](https://github.com/myitscloud/shiroscout/issues/106) | 🟡 MEDIUM | Fix History miscategorized under AI Assistant | ux,frontend |
| [#107](https://github.com/myitscloud/shiroscout/issues/107) | 🟡 MEDIUM | Hardcoded, never-changing badge counts in sidebar | ux,frontend |
| [#108](https://github.com/myitscloud/shiroscout/issues/108) | 🟡 MEDIUM | No responsive breakpoints — hardcoded pixel widths | ux,frontend,technical-debt |
| [#109](https://github.com/myitscloud/shiroscout/issues/109) | 🟡 MEDIUM | Zero accessibility — no aria-labels, focus trapping, keyboard nav | ux,frontend |
| [#110](https://github.com/myitscloud/shiroscout/issues/110) | 🟡 MEDIUM | Destructive quick-fix actions lack confirmation dialogs | ux,frontend |
| [#111](https://github.com/myitscloud/shiroscout/issues/111) | 🟢 LOW | Inline styles dominate — no reusable styled components | ux,frontend,technical-debt |
| [#112](https://github.com/myitscloud/shiroscout/issues/112) | 🟢 LOW | Empty states use technical logging language | ux,frontend |
| [#113](https://github.com/myitscloud/shiroscout/issues/113) | 🟢 LOW | AI multi-provider UI is misleading | ux,ai |
| [#114](https://github.com/myitscloud/shiroscout/issues/114) | 🟢 LOW | N/A | N/A |

---

> **How to use this document:** Start your meeting by reviewing the Q&A below (already answered by the project lead). That answer determines how every other security decision cascades. Then walk through the Critical → High → Medium issues, using the "Navigating the Compromise" matrix to decide whether to lock down or keep accessible.

---

## 🎤 Roundtable Q&A — Project Lead Answers

### Q1: Will this application be running PowerShell commands locally on the app's host machine, or is it intended to manage remote machines across the network?

**Answer:** All three execution modes are in play:
- ✅ **Local execution** — The app runs on the technician's local machine (a domain-joined workstation). PowerShell commands execute locally against the technician's own PC for self-diagnostics and system checks.
- ✅ **Domain context** — The app runs on domain-joined computers. Group Policy, AD user management, SCCM client status, and network detection all operate within the domain environment.
- ✅ **Remote management** — The app manages remote machines via RDP (`mstsc.exe` launcher), PowerShell Remoting (`Invoke-Command` / `run_remote`), and other tools like Wake-on-LAN and port connectivity testing.

**Security implication:** All three risk surfaces are active simultaneously. The `run_remote` code path (Critical finding #2) is not theoretical — it's an active remote execution path that needs immediate hardening. The app needs layered defenses: local execution hardening, domain-aware RBAC, and WinRM/network isolation for remote targets.

---

### Q2: Are the domain-joined computers in a single forest/domain, or multi-domain/multi-forest?

**Answer:** *(Pending roundtable discussion)*

**Why it matters:** Multi-domain environments require credential delegation, trust boundary validation, and potentially different GPO targets for Script Block Logging. Single-domain simplifies Kerberos authentication and JEA endpoint configuration.

---

### Q3: What authentication mechanism is currently used or planned for the app itself?

**Answer:** *(Pending roundtable discussion)*

**Options on the table:**
- Current: No authentication — the app runs as whoever launched it
- Local AD groups (check `whoami /groups` in Rust, gate commands)
- Entra ID (Azure AD) integration via MSAL
- Simple local whitelist (only allow specific Windows user accounts)

**Recommendation:** Start with local AD group check (`Get-ADGroupMember` or `net localgroup`) as the MVP authentication layer. This requires zero infrastructure changes and works on all domain-joined machines.

---

### Q4: Will the app be deployed to all IT staff, or only specific support tiers (L1, L2)?

**Answer:** *(Pending roundtable discussion)*

**Why it matters:** If only L1-L2 technicians use the app, the RBAC model can be simpler (all users get the same capabilities). If L3/Admins also use it, role-based restrictions (read-only vs. write/execute) become critical.

---

### Q5: Are there existing SIEM/logging requirements the app must comply with?

**Answer:** *(Pending roundtable discussion)*

**Action item:** Determine if Script Block Logging (Event ID 4104) is already enabled via GPO, or if it needs to be part of the deployment checklist.

---

### Q6: What is the preferred deployment method?

**Answer:** *(Pending roundtable discussion)*

**Options:**
- Tauri MSI installer (built via `cargo tauri build`) pushed via SCCM/Intune
- Manual MSI download from GitHub Releases
- `winget` package

---

### Q7: Should the terminal/console feature allow free-form PowerShell typing, or be restricted to pre-built commands?

**Answer:** *(Pending roundtable discussion)*

**Security note:** The current `Terminal` feature exposes a raw `run_ps` command that accepts arbitrary strings. This is the #1 Critical finding. The roundtable must decide:
- **Option A:** Keep free-form PS terminal but add constrained language mode + full auditing (high functionality, medium risk)
- **Option B:** Replace free-form terminal with a curated command palette (medium functionality, low risk)
- **Option C:** Keep terminal but restrict it to read-only PS commands; require admin escalation for writes (balanced)

---

### Q8: In what privilege context does the app natively run? Non-admin? Run-As? Built-in elevation?

**Answer:** *(Pending roundtable discussion — codebase analysis below)*

**Current state (from code audit):**
The app currently runs at **whatever privilege level the user launched it at.** There is:
- **No built-in elevation prompt.** The `is_elevated()` check in `main.rs:814-824` only prints a `stderr` warning if the user is NOT an admin — it does not restart or escalate.
- **No `Run As Administrator` manifest flag** in `tauri.conf.json` or the Tauri build config.
- **No UAC compatibility shim.** If launched as a standard user, all PowerShell commands run as that standard user and will fail silently on admin-required operations (user management, service control, registry writes).
- **Windows subsystem:** The binary is compiled with `#![windows_subsystem = "windows"]` (no console window), so the `stderr` warning about non-elevation is invisible to the user unless they run from terminal.

**The three privilege models to decide between:**

| Model | How it works | Risk level | Best for |
|-------|-------------|------------|----------|
| **A — Run-As-User (current)** | App runs as the logged-in technician. Commands that need admin (e.g. `Disable-LocalUser`) fail. | Lowest risk — no privilege escalation. | Read-only diagnostics only. |
| **B — Run-As-Admin Always** | Add `requestedExecutionLevel = requireAdministrator` to the manifest. UAC prompt at every launch. | Medium risk — full admin for everything. | Small IT teams where all techs are local admins. |
| **C — Just-In-Time Elevation** | App runs as standard user. When a command needs admin, spawn a separate elevated `powershell.exe` process with `-Verb RunAs` for that single operation. Each elevated command triggers a UAC prompt. | Balanced — standard user most of the time, elevation only when needed. | Mixed environments where techs aren't always local admins. |

**Key observation from audit:** The app already uses `-ExecutionPolicy Bypass` in every PowerShell invocation (`ps.rs:66-73`). Combined with Model A (run-as-user), non-admin technicians can still execute unsigned scripts — they just can't do things that require admin tokens. This is a reasonable default but **must be documented** so L1 techs understand why certain features are greyed out or fail.

**Recommendation:** Start with Model C (Just-In-Time elevation) for Phase 2. Model A is fine for Phase 1 diagnostic-only features. Model B should be avoided unless the deployment is strictly controlled via Intune/SCCM to IT staff machines only.

---

### Q9: Do we need a "Tear-down / Revert" script or method after each use? Is this important or necessary?

**Answer:** *(Pending roundtable discussion — analysis below)*

**What could the app leave behind:**
| Artifact type | Concrete examples in the current codebase | Persistence |
|--------------|-------------------------------------------|-------------|
| **Registry changes** | MRU entries cleared by `launch_rdp` (`main.rs:285-299`), potential service config writes from Quick Fixes | Survives reboot |
| **User account changes** | `disable_local_user`, `enable_local_user`, `reset_local_user_password` | Survives reboot |
| **Service state changes** | Quick Fixes can start/stop/restart services | Survives reboot |
| **SQLite history** | `history.db` — records every fix command, machine, timestamp | App-specific, non-system |
| **Config files** | `config.json` in `app_data_dir` — SMTP settings, AI provider | App-specific, non-system |
| **Network artifacts** | WinRM sessions from `run_remote`, RDP history | Session-scoped (mostly) |
| **Log files** | `export_logs` writes to user-specified path | User-controlled |

**The argument FOR a tear-down method:**
- If a technician accidentally disables a production user account, the "undo" should be one click away — not a separate PS console session.
- A "session revert" feature builds trust: technicians can experiment knowing they can roll back.
- Compliance environments (finance, healthcare, government) may **require** auditable undo trails.

**The argument AGAINST a full tear-down method:**
- Auto-reverting service changes on app close could undo *intentional* fixes — the technician restarted a stuck service, closed the app, and the tear-down stopped it again.
- The `history.db` already provides an audit log of what was done; a human can manually revert.
- Implementation complexity: tracking every PS invocation state change would require a diff engine against the system state.

**Balanced recommendation:**
1. **Do NOT implement automatic tear-down on close.** It creates more problems than it solves.
2. **DO add an "Undo Last Action" button** on the Quick Fixes page. Query `history.db` for the most recent fix on this machine, show what it did, and offer a one-click reversal (e.g., if it ran `Stop-Service Spooler`, the undo runs `Start-Service Spooler`).
3. **DO add a "Session Summary" modal on app close** listing all changes made (user accounts modified, services touched, registry keys written). Read-only report — the technician reviews and closes.
4. **DO tag destructive actions** (user disable, password reset, registry write) with a ⚠️ icon and confirmation dialog. This is already covered by finding #14.

---

### Q10: Should we have a .ps1 verification script that checks the health/status of settings we decide on?

**Answer:** *(Pending roundtable discussion — proposal below)*

**Yes — a "Pre-Flight / Post-Flight" health check script is an excellent idea.** It serves a different purpose than tear-down: instead of *undoing* changes, it *verifies* that the environment is in a known-good state before and after the technician's session.

**What a verification script could check:**

| Category | Example checks | Why |
|----------|---------------|-----|
| **Execution prerequisites** | `$PSVersionTable.PSVersion` ≥ 5.1, WinRM service running, Execution Policy, .NET Framework version | Catch "won't work" situations before the tech wastes time |
| **Network health** | DNS resolution, gateway reachability, WinRM port (5985/5986) open on target, domain controller reachable | Diagnose "remote tools greyed out" confusion |
| **Permission gates** | `([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)` | Warn up front that admin-required features will fail |
| **Security posture** | Script Block Logging enabled (`Get-ItemProperty HKLM:\Software\Policies\Microsoft\Windows\PowerShell\ScriptBlockLogging`), Windows Defender status, firewall profile | Compliance checkbox — proves the environment was secure when the work was done |
| **Session artifacts** | Active WinRM sessions, pending reboots, recent event log errors (Event ID 4104 for PS logging) | Quick "did my session leave anything unusual?" check |

**Implementation approach:**

1. **Create `src-tauri/scripts/health-check.ps1`** — a standalone, signed PowerShell script that runs independent of the app. Can be run manually by techs or invoked by the app.
2. **Add a "Run Health Check" button** to the Dashboard or a dedicated "Session Tools" section.
3. **Call it via the existing `run_ps` or `run_local`** infrastructure — the script outputs structured JSON that the frontend renders as a color-coded report.
4. **Make it optional and non-blocking.** It's a diagnostic aid, not a gate. The app still works if the script fails or is missing.

**Why this is better than a tear-down script:**
- It's **read-only** — zero risk of unintended changes.
- It's **valuable at both ends** — run it before a session (pre-flight) to catch issues, and after (post-flight) to confirm cleanup.
- It's **compliance-friendly** — provides an auditable "the environment was healthy when I started and healthy when I finished" record.
- It's **shareable outside the app** — techs can run the .ps1 directly in a console for troubleshooting if the app itself won't launch.

**Proposed file:** `src-tauri/scripts/health-check.ps1` — see the companion script committed alongside this document.

---

> **Q&A last updated:** 2026-05-29 — Answers provided by project lead during audit review.