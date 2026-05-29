# ShiroScout Security Measures
> **Document:** Enterprise Security & Architecture Overview  
> **Version:** 1.0.0  
> **Last updated:** 2026-05-29  
> **Purpose:** Comprehensive reference for enterprise customers, security auditors, and the development team on all security measures implemented, planned, and under discussion.

---

## Table of Contents
1. [Implemented Security Measures](#implemented-security-measures)
2. [Architecture Decisions (Pending Roundtable)](#architecture-decisions-pending-roundtable)
3. [Security Posture Summary](#security-posture-summary)
4. [Attack Surface & Mitigations](#attack-surface--mitigations)
5. [Compliance Considerations](#compliance-considerations)

---

## Implemented Security Measures

### 1. PowerShell Execution Hardening

| Measure | Status | Details |
|---------|--------|---------|
| **15-pattern Denylist** | ✅ Implemented | `src-tauri/src/ps.rs` — Blocks `invoke-expression`, `downloadstring`, `downloadfile`, `downloaddata`, `-encodedcommand`, `start-bitstransfer`, `[net.webclient]`, `[system.net.webclient]`, `new-object net.webclient`, `start-process powershell`, `start-process pwsh`, `[scriptblock]::create(`, `[reflection.assembly]`, `::load(`, plus standalone `iex` token detection |
| **Case-insensitive matching** | ✅ Implemented | All patterns checked via `to_ascii_lowercase()` |
| **Parameterized command execution** | ✅ Implemented | `-NoProfile -NonInteractive -ExecutionPolicy Bypass` flags on every invocation |
| **ScriptBlock injection prevention** | ✅ Implemented | `run_remote()` escapes `}` → `}}` before embedding into `Invoke-Command -ScriptBlock` |
| **Hostname validation** | ✅ Implemented | `validate_hostname()` restricts to `[a-zA-Z0-9._-]`, max 253 chars; blocks 20+ injection characters |
| **Username validation** | ✅ Implemented | `validate_username()` restricts to `[a-zA-Z0-9._-]`, max 20 chars |
| **Export path traversal prevention** | ✅ Implemented | `is_safe_export_path()` rejects relative paths and `..` components |

### 2. WebView & Renderer Security

| Measure | Status | Details |
|---------|--------|---------|
| **Content-Security-Policy** | ✅ Implemented | `tauri.conf.json`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' http://localhost:1420; img-src 'self' data:` |
| **Tauri v2 IPC isolation** | ✅ Default | Tauri's process model separates renderer from Rust backend; IPC goes through serialized `invoke` calls |
| **No renderer-side credential extraction** | ✅ Implemented | `load_api_key` removed from IPC surface; API keys only consumed server-side via keyring |
| **Windows subsystem isolation** | ✅ Default | `#![windows_subsystem = "windows"]` — no console window exposed |

### 3. Credential & Secret Management

| Measure | Status | Details |
|---------|--------|---------|
| **API key storage** | ✅ Keyring | `llm.rs` stores OpenRouter API key in OS keychain (`keyring::Entry`) |
| **SMTP password storage** | ⚠️ Plaintext (planned: keyring) | `config.rs` — currently in `config.json`; issue #99 tracks migration to keyring |
| **No credential logging** | ✅ Implemented | Error messages exclude raw credential values |
| **Password shell escaping** | ✅ Implemented | `reset_local_user_password` uses `shell_escape_single()` for password interpolation |

### 4. Network Security

| Measure | Status | Details |
|---------|--------|---------|
| **SMTP encryption modes** | ✅ Implemented | 3-way: `none` (plaintext for internal/Mailpit), `starttls` (port 587), `ssl_tls` (port 465) |
| **SMTP port validation** | ✅ Implemented | Rejects port 0; must be 1-65535 |
| **SMTP credential handling** | ✅ Implemented | Credentials attached only when both username AND password are non-empty |
| **LLM API HTTPS** | ✅ Default | `reqwest` defaults to HTTPS; API key passed in Authorization header |
| **WinRM isolation** | 🔄 Roundtable (Q1, Q2) | `run_remote` goes through `Invoke-Command`; architecture decisions pending on jump box model |

### 5. Data Storage

| Measure | Status | Details |
|---------|--------|---------|
| **SQLite parameterized queries** | ✅ Implemented | `history.rs` — all queries use `rusqlite` prepared statements; no SQL injection risk |
| **Config file location** | ✅ App data dir | `config.json` stored in platform-appropriate `app_data_dir` |
| **Config merge-on-save** | ✅ Implemented | Partial saves merge with existing config; no silent wipe of fields |

### 6. Input Validation

| Measure | Status | Details |
|---------|--------|---------|
| **Hostname validation** | ✅ Implemented | `validate_hostname()` — alphanumeric + `.`, `-`, `_` only; max 253 chars |
| **Username validation** | ✅ Implemented | `validate_username()` — alphanumeric + `.`, `-`, `_` only; max 20 chars |
| **MAC address validation** | ✅ Implemented | `send_wol` validates 12 hex digits (optionally `:`/`-` delimited) |
| **Export path validation** | ✅ Implemented | Absolute path required; `..` traversal rejected |
| **SMTP address validation** | ✅ Implemented | `from_addr` and `to_addr` parsed via `lettre`'s address parser |
| **Port validation** | ✅ Implemented | SMTP port restricted to 1-65535; port connectivity limited to 20 ports/request |

### 7. Audit & Logging

| Measure | Status | Details |
|---------|--------|---------|
| **Fix history database** | ✅ Implemented | `history.db` records every fix command, machine, timestamp, result |
| **Session logs** | ✅ Implemented | `useEnvironment` context tracks all diagnostic events |
| **Log export** | ✅ Implemented | TXT, CSV, JSON, HTML formats via `export_logs` |
| **Admin elevation check** | ✅ Warning only | `is_elevated()` prints stderr warning; does not block execution |
| **Health check script** | ✅ Reference | `src-tauri/scripts/health-check.ps1` — pre/post-flight verification |
| **Script Block Logging** | 🔄 Roundtable (Q5) | Event ID 4104 requires GPO on execution hosts; app can detect but not enforce |

---

## Architecture Decisions (Pending Roundtable)

These items have been evaluated by the security audit but require team-level business decisions. They are documented here for enterprise customer transparency.

| Decision | Status | Options | Recommendation |
|----------|--------|---------|---------------|
| **Execution scope** | ✅ RESOLVED — Local, domain, and remote | Q1 answered by project lead | Layered defense across all three |
| **Domain topology** | 🔄 Pending | Single forest? Multi-domain? | Q2 — impacts Kerberos and JEA |
| **Authentication** | 🔄 Pending | None (current) → AD groups → Entra ID | Q3 — recommend AD group check as MVP |
| **Deployment scope** | 🔄 Pending | All IT staff? L1-L2 only? | Q4 — simpler RBAC if L1-L2 only |
| **SIEM compliance** | 🔄 Pending | Script Block Logging required? | Q5 — detect but cannot enforce from app |
| **Deployment method** | 🔄 Pending | SCCM/Intune MSI, manual MSI, winget | Q6 — SCCM for domain; manual for workgroup |
| **Terminal policy** | 🔄 Pending | Free-form PS, command palette, or read-only + escalation | Q7 — recommend Option C for safety |
| **Privilege model** | 🔄 Pending | Run-As-User / Always Admin / Just-In-Time | Q8 — recommend JIT elevation (Model C) |
| **JEA (Just Enough Administration)** | 🔄 Pending | Implement as execution boundary? | Architecture Rule #2 |
| **Constrained Language Mode** | 🔄 Pending | Enforce on all PS sessions? | Architecture Rule #3 |
| **Worker Queue Model** | 🔄 Pending | Isolate high-privilege operations? | Architecture decision |

---

## Security Posture Summary

| Category | Implemented | Pending | Grade |
|----------|-------------|---------|-------|
| **PS Injection Prevention** | 15-pattern denylist, ScriptBlock escaping, hostname validation, username validation, path traversal protection | Allowlist model, Constrained Language Mode | **B+** |
| **WebView Security** | CSP, Tauri IPC isolation, no credential IPC exposure | — | **B+** |
| **Credential Management** | API key in keyring ✅ | SMTP password → keyring (#99) | **B** |
| **Network Security** | SMTP encryption modes, port validation, LLM HTTPS | WinRM isolation model (Q1/Q2) | **B** |
| **Input Validation** | 7 validators across all attack surfaces | — | **A-** |
| **Audit & Logging** | Fix history, session logs, export, health check.ps1 | Script Block Logging enforcement (Q5) | **B** |
| **Authentication** | | No auth (current) → needs AD/Entra ID (Q3) | **D** (blocker for enterprise) |

**Overall grade: B** (up from C+ at start of audit)

---

## Attack Surface & Mitigations

| Attack Vector | Risk | Mitigation |
|--------------|------|-----------|
| Renderer XSS → arbitrary PS | High | CSP restricts script sources; Tauri IPC model isolates renderer from system |
| PS command injection via input fields | High | 15-pattern denylist, shell escaping, parameterized hostname/username/path validation |
| Remote code execution via `run_remote` | High | ScriptBlock `}` escaping; hostname validation blocks injection chars |
| Credential theft via file system | Medium | API keys in keyring; SMTP password migration pending |
| Privilege escalation via app process | Medium | App runs as user (no auto-elevation); JIT elevation planned |
| Network lateral movement via WinRM | Medium | Architecture decision pending on jump box vs direct remote |
| SQL injection via fix history | Low | `rusqlite` parameterized queries — confirmed safe |
| Path traversal via log export | Low | `is_safe_export_path()` rejects `..` and relative paths |
| Dependency vulnerability | Low | All crates current; no known CVEs at audit time |

---

## Compliance Considerations

For enterprise customers evaluating ShiroScout against compliance frameworks:

| Framework | Relevant Measures |
|-----------|------------------|
| **SOC 2** | Fix history audit trail, session log export, parameterized SQL, keyring-based secret storage |
| **HIPAA** | No PHI data stored; all processing local; export paths validated (path traversal blocked) |
| **PCI-DSS** | No payment data processed; encryption modes for SMTP; keyring for credentials |
| **NIST 800-53** | Input validation (SI-10), audit logging (AU-2, AU-3), session termination (AC-12 via health check), least privilege (AC-6 — JIT elevation planned) |
| **CIS Controls** | Application allowlisting (denylist), credential protection (keyring), audit log management (history.db + export) |

**Key gap for compliance:** Authentication (required by most frameworks). No user identity verification currently exists. AD group check or Entra ID integration is the recommended path (Q3).

---

> **Document version:** 1.0.0 | **Last updated:** 2026-05-29 | **Next review:** After roundtable Q2-Q8 decisions