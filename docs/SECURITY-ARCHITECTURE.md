# Security Architecture

> **Canonical reference for ShiroScout's security model.** Trust boundaries, credential flow, capability system, and security mechanisms.

## Trust Boundary Model

```
┌─────────────────────────────────────────────────────────────┐
│  WebView2 (Frontend)                                         │
│  • Runs untrusted content from the Tauri IPC                 │
│  • CSP restricts: no inline scripts, no eval, no iframes     │
│  • No direct network access — all I/O through Rust backend   │
└──────────────┬──────────────────────────────────────────────┘
               │ IPC boundary
               │ Gated by: capabilities/*.json
               │ Every command validated at Rust layer
               ▼
┌─────────────────────────────────────────────────────────────┐
│  Rust Backend (Tauri commands)                                │
│  • Every #[tauri::command] validates its own inputs           │
│  • Returns sanitized errors — never raw PS output            │
│  • Rate-limited via rate_limiter.rs                           │
│  • Audited via ps_audit.rs / session_recorder.rs              │
│                                                               │
│  Sub-boundaries within backend:                               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐ │
│  │ Win32 API│  │  DPAPI   │  │PowerShell│  │  Remote via  │ │
│  │windows-rs│  │ vault.rs │  │ ps_runner│  │ WinRM/WMI    │ │
│  └──────────┘  └──────────┘  └────┬─────┘  └──────────────┘ │
│                                   │                           │
│                           Command allowlist                   │
│                           (cmd_catalog.rs)                    │
└──────────────────────────────────────────────────────────────┘
```

## Capability System (Tauri 2)

Two capability files in `src-tauri/capabilities/`:

### `migrated.json` — General Permissions

Assigned to `main` window, `local: true`. Grants:

| Permission | Purpose |
|------------|---------|
| `core:default` | Base Tauri core (window management, app lifecycle) |
| `shell:default` | Shell plugin base permissions |
| `shell:allow-execute` | Execute shell commands |
| `shell:allow-spawn` | Spawn sidecar processes |
| `shell:allow-kill` | Kill spawned processes |
| `opener:default` | Open URLs/files with system handler |
| `updater:default` | Auto-update base |
| `updater:allow-check` | Check for updates |
| `updater:allow-download-and-install` | Download and install updates |

### `vault.json` — Vault-Specific Commands

Whitelists 7 commands via Tauri 2 `commands.allow` pattern:

- `vault_setup` — Initialize vault with master password
- `vault_unlock` — Unlock vault
- `vault_lock` — Lock vault
- `vault_status` — Check vault state
- `vault_get_secret` — Retrieve secret
- `vault_change_master_password` — Change master password
- `vault_reset` — Destructive reset (wipes all secrets)

## Credential & Secret Flow

### DPAPI Vault (`vault.rs`)

```
User provides master password
    │
    ▼
vault_setup() — derives encryption key via PBKDF2/Argon2 from master password
    │
    ▼
DPAPI protects the encryption key at rest
    ├──▶ Secrets encrypted with AES-256-GCM
    ├──▶ Secrets stored in %APPDATA%/ShiroScout/vault/
    ├──▶ Vault locks after idle timeout or explicit lock
    └──▶ vault_reset() — deletes all encrypted data
```

### API Keys

```
User enters API key in Settings UI
    │
    ▼
save_api_key() → vault_get_secret / vault_set_secret (DPAPI)
    │
    ▼
LLM provider reads key from vault at call time (never cached in frontend)
    │
    ▼
Key zeroized from memory after use (Rust Drop impl)
```

### Remote Machine Credentials

```
User enters credentials for remote target
    │
    ▼
store_credential() → CredentialStore (in-memory HashMap)
    │
    ├──▶ NOT persisted to disk (session-only)
    ├──▶ Zeroized on credential.clear() or app exit
    └──▶ Used for WinRM/DCOM remote sessions
```

### SMTP / Integrations

```
SMTP password → save_smtp_password() → DPAPI vault
ServiceNow token → stored via credential store (session-only)
Jira token → stored via credential store (session-only)
Webhook URLs → stored in AppConfig (not secrets, but URLs validated)
```

## PowerShell Execution Security

### Two Execution Paths

| Path | Allowed callers | Validation |
|------|----------------|-----------|
| `run_ps` | Any frontend code | Denylist-based (blocks known dangerous commands) |
| `execute_catalog_command` | AI agents | Allowlist-based (only pre-approved commands in `cmd_catalog.rs`) |
| `run_ai_ps` | AI diagnostics | Same as run_ps but AI-labeled |

### Safeguards

| Mechanism | Implementation |
|-----------|---------------|
| Parameterized execution | Arguments as array, never string interpolation (C6) |
| Timeout | `tokio::time::timeout` wraps every PS execution |
| Output truncation | 1 MB hard limit |
| Error sanitization | Raw PS errors are parsed, not forwarded (C10) |
| Profile isolation | PS scripts run with `-NoProfile` |
| Audit logging | Every PS command recorded via `ps_audit.rs` |

## Content Security Policy

```
default-src 'self'
script-src 'self'                                No inline scripts, no eval
style-src 'self' 'unsafe-inline'                 Required by UI framework
connect-src 'self' http://localhost:1420          Vite dev server
img-src 'self' data:                             Data URIs for screenshots
form-action 'self'                               Same-origin forms only
base-uri 'self'
frame-ancestors 'none'                           Prevents clickjacking
object-src 'none'                                Blocks plugin embeds
font-src 'self' data:
media-src 'none'                                 No video/audio
worker-src 'self'
```

## Auth & Access Control

### Authentication (`auth.rs`, `auth_commands.rs`)

| Command | Purpose |
|---------|---------|
| `auth_login` | Authenticate with password |
| `auth_logout` | End authenticated session |
| `auth_status` | Check if authenticated |
| `auth_check` | Check specific permission |

### Idle Lock (`idle_lock.rs`)

| Command | Purpose |
|---------|---------|
| `idle_touch` | Reset idle timer |
| `idle_check` | Get idle status (locked/unlocked, elapsed) |
| `idle_lock` | Lock the app session |
| `idle_unlock` | Unlock with PIN |
| `idle_unlock_with_os` | Unlock via Windows Hello |
| `idle_set_timeout` | Configure auto-lock timeout |
| `idle_set_pin` | Set/change PIN |

### Rate Limiting (`rate_limiter.rs`)

Per-command rate limiter. Tracks call frequency and enforces limits per command name.

### RBAC (`rbac.rs`)

The only `pub mod` in the crate. Role-Based Access Control for granular permission management.

## Remaining Security Gaps

| Gap | Severity | Status |
|-----|----------|--------|
| `run_ps` accept arbitrary strings (denylist instead of allowlist) | Critical | `cmd_catalog.rs` provides allowlist path but old `run_ps` still accepts arbitrary input |
| No HTTPS enforcement for webhook URLs | Medium | URLs accepted without scheme validation |
| No clipboard sanitization | Medium | Clipboard not cleared on lock |
| PowerShell output may contain sensitive data | Medium | Output not sanitized before UI display |
| No certificate pinning for webhooks | Low | No TLS pinning on outbound connections |
| No input length limits on form fields | Low | No max-length enforcement on text inputs |
