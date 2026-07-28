# Data Model

> **Canonical reference for all data structures that cross the IPC boundary, persist to SQLite, or define the noise filter / agent schemas.** Rust structs on the backend, TypeScript interfaces on the frontend, JSON on the wire.

## 1. IPC Boundary Types

Every Tauri command returns `Result<T, String>`. The type `T` is serialized to JSON by Serde and deserialized by the frontend. Below are the key types — source file paths point to the canonical definition.

### Diagnostic Types

#### `PsResult` (`main.rs`, `tauri-commands.ts:87-94`)

| Field | Type | Description |
|-------|------|-------------|
| `command` | `String` | The command that was executed |
| `duration_ms` | `u64` | Execution time in milliseconds |
| `exit_code` | `i32` | PowerShell exit code |
| `stderr` | `String` | Standard error output |
| `stdout` | `String` | Standard output |
| `success` | `bool` | Whether command succeeded |

#### `EnvironmentResult` (`main.rs`, `tauri-commands.ts:110-117`)

| Field | Type | Description |
|-------|------|-------------|
| `domain_name` | `String` | Domain name or workgroup name |
| `env_type` | `"checking" | "domain" | "workgroup" | "azure"` | Environment classification |
| `latency_ms` | `u64` | Domain controller latency |
| `network` | `NetworkInfo` | Network adapter details |
| `online` | `"checking" | "online" | "slow" | "offline"` | Connectivity status |
| `sccm` | `"checking" | "running" | "stopped" | "missing"` | SCCM client status |

#### `ServiceInfo` (`commands.rs`, `tauri-commands.ts`)

| Field | Type | Description |
|-------|------|-------------|
| `name` | `String` | Service short name |
| `display_name` | `String` | Human-readable name |
| `status` | `String` | Running / Stopped / Paused |
| `start_type` | `String` | Auto / Manual / Disabled |
| `description` | `String` | Service description |

#### `HealthFinding` (`health_snapshot.rs`, `tauri-commands.ts`)

| Field | Type | Description |
|-------|------|-------------|
| `category` | `String` | Health category (disk, memory, services, etc.) |
| `severity` | `String` | ok / warn / err / info |
| `title` | `String` | Finding title |
| `detail` | `String` | Detailed description |
| `remediation` | `Option<String>` | Suggested fix |

### AI & Agent Types

#### `Bundle` (`noise_filter.rs`)

| Field | Type | Description |
|-------|------|-------------|
| `optimized_events` | `Vec<ScoredEvent>` | Noise-filtered, scored events |
| `summary` | `BundleSummary` | Token count, event count, score stats |
| `metadata` | `BundleMetadata` | Version, agent info, timestamps |

#### `ScoredEvent` (`noise_filter.rs`)

| Field | Type | Description |
|-------|------|-------------|
| `event` | `serde_json::Value` | The raw event |
| `score` | `f64` | Relevance score (0.0–1.0) |
| `reason` | `Option<String>` | Why this event was scored this way |

#### `AgentDescriptor` (`agent_orchestrator.rs`, `tauri-commands.ts`)

| Field | Type | Description |
|-------|------|-------------|
| `id` | `String` | UUID of the agent |
| `agent_type` | `String` | Role type identifier |
| `status` | `String` | spawning / diagnosing / fixing / validating / handoff / error |
| `phase` | `String` | Current phase within lifecycle |
| `ttl_seconds` | `u64` | Time-to-live remaining |
| `elapsed_seconds` | `u64` | Time since creation |

### Fleet Types

#### `FleetComputer` (`fleet.rs`, `tauri-commands.ts`)

| Field | Type | Description |
|-------|------|-------------|
| `hostname` | `String` | Computer hostname |
| `ip_address` | `Option<String>` | IP address |
| `os_version` | `Option<String>` | Windows version |
| `status` | `String` | online / offline / unknown |
| `last_seen` | `Option<String>` | ISO 8601 timestamp |
| `group_ids` | `Vec<String>` | Group memberships |

### Vault Types

#### `VaultStatusResponse` (`vault.rs`)

| Field | Type | Description |
|-------|------|-------------|
| `initialized` | `bool` | Whether vault has been set up |
| `locked` | `bool` | Whether vault is currently locked |
| `secret_count` | `u32` | Number of stored secrets |

## 2. SQLite Schema

### `history.db` — Fix History

**Module:** `history.rs` | **Struct:** `FixRecord`

```sql
CREATE TABLE IF NOT EXISTS fix_history (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    machine     TEXT NOT NULL,
    issue       TEXT NOT NULL,
    event_ids   TEXT DEFAULT '',
    command     TEXT NOT NULL,
    result      TEXT NOT NULL,
    level       TEXT DEFAULT 'L1',
    confidence  REAL DEFAULT 0.0,
    source      TEXT DEFAULT 'manual',
    technician  TEXT DEFAULT '',
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_machine ON fix_history(machine);
CREATE INDEX IF NOT EXISTS idx_issue ON fix_history(issue);
CREATE INDEX IF NOT EXISTS idx_created_at ON fix_history(created_at DESC);
```

### `sessions.db` — Session Audit Log

**Module:** `session_recorder.rs` | **Struct:** `SessionEvent` + typed payloads

```sql
CREATE TABLE IF NOT EXISTS session_log (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp     TEXT NOT NULL,
    event_type    TEXT NOT NULL,
    session_id    TEXT NOT NULL,
    computer_name TEXT NOT NULL,
    payload       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_session_log_session ON session_log(session_id);
CREATE INDEX IF NOT EXISTS idx_session_log_type ON session_log(event_type);
CREATE INDEX IF NOT EXISTS idx_session_log_ts ON session_log(timestamp DESC);
```

**`event_type` values and corresponding `payload` shapes:**

| event_type | Payload struct | Key fields |
|------------|---------------|------------|
| `session_start` | `SessionStartPayload` | computer_name, os_version, os_caption, logged_user, domain |
| `system_snapshot` | `SystemSnapshotPayload` | manufacturer, model, serial, cpu, ram_gb, disks, bios |
| `health_snapshot` | `HealthSnapshotPayload` / `HealthFindingPayload` | findings: Vec<HealthFinding> |
| `ps_command` | `PsCommandPayload` | command, args, duration_ms, exit_code, success |
| `fix_applied` | `FixAppliedPayload` | issue, command, result, level |

### `history.db` — Cmdlet Reference (merged table)

**Module:** `cmdlet_reference.rs` (query), `history.rs` (init) | **Structs:** `CmdletReference`, `CmdletField`

The `cmdlet_reference` table lives in `history.db` alongside `fix_history`. Accessed via the same managed connection.

```sql
CREATE TABLE IF NOT EXISTS cmdlet_reference (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    cmdlet_name     TEXT NOT NULL UNIQUE,
    description     TEXT NOT NULL DEFAULT '',
    fields_json     TEXT NOT NULL DEFAULT '[]',
    ps_version_notes TEXT NOT NULL DEFAULT '',
    example_usage   TEXT NOT NULL DEFAULT ''
);
```

**Seeded data (10 cmdlets):**

| cmdlet_name | Module |
|-------------|--------|
| `Get-Service` | `cmdlet_reference.rs` |
| `Get-Process` | `cmdlet_reference.rs` |
| `Get-WinEvent` | `cmdlet_reference.rs` |
| `Get-CimInstance` | `cmdlet_reference.rs` |
| `Get-NetAdapter` | `cmdlet_reference.rs` |
| `Get-WindowsUpdate` | `cmdlet_reference.rs` |
| `Get-PhysicalDisk` | `cmdlet_reference.rs` |
| `Test-NetConnection` | `cmdlet_reference.rs` |
| `Get-NetFirewallProfile` | `cmdlet_reference.rs` |
| `Get-Volume` | `cmdlet_reference.rs` |

## 3. NDJSON Telemetry Event Format

Used by the noise filter pipeline. Each line is a JSON object.

```json
{"timestamp":"2026-07-27T10:00:00.000Z","source":"EventLog","event_id":4624,"level":"Info","message":"An account was successfully logged on","computer":"PC-001","provider":"Microsoft-Windows-Security-Auditing"}
{"timestamp":"2026-07-27T10:00:01.000Z","source":"ETW","provider":"Microsoft-Windows-Kernel-Process","event_id":1,"level":"Verbose","message":"Process created"}
```

### Saved Bundle Format (`save_telem_bundle`)

A `Bundle` is serialized to JSON and saved. Contains optimized/scored events, not raw NDJSON.

## 4. Agent Role YAML Schema

Used by `simulation_runner.rs` and `agent_orchestrator.rs`. Stored in `simulation/agents/` (lab) or `config/agents/` (production).

```yaml
name: remote-ctrl-agent
role: diagnostics
model: gpt-4
ttl_seconds: 300
intent_scope:
  - disk_health
  - service_status
  - event_log_analysis
permission_mode: allowlist
prompt: |
  You are a Windows diagnostics agent...
```

## 5. Configuration Schema (`AppConfig`)

**Module:** `config.rs` | **Stored in:** `%APPDATA%/ShiroScout/config.json`

| Section | Key fields |
|---------|-----------|
| `llm_providers` | Provider configs per ID (api_key flag, base_url, model, enabled) |
| `theme` | Active theme preset (one of 5) |
| `vault` | Initialized flag |
| `idle_lock` | Timeout seconds, PIN set flag |
| `network` | Auto-discovery settings |
| `updater` | Update channel (stable/beta) |

## 6. Features JSON Schema (`FEATURES.json`)

The findings/ticket registry. Array of entries:

```json
{
  "id": 121,
  "category": "security",
  "priority": "critical",
  "description": "C-1: run_ps accepts arbitrary PowerShell (denylist-only, bypassable)",
  "area": "Security",
  "assigned_to": "netsec-agent",
  "passes": true
}
```

| Field | Type | Values |
|-------|------|--------|
| `category` | `String` | security, qa, frontend, backend, architecture |
| `priority` | `String` | critical, high, medium, low |
| `passes` | `Boolean` | true = fixed, false = open |

## 7. IPC Contract Rule (C3)

When adding or modifying any feature that crosses the IPC boundary, all three layers must be updated in the same change set:

```
TypeScript invoke() call site   ← src/lib/tauri-commands.ts
    │
Rust #[tauri::command] fn sig   ← src-tauri/src/<module>.rs
    │
PowerShell param() block        ← src-tauri/scripts/<script>.ps1 (if Tier 2)
```

The TypeScript interface and Rust struct must be kept in sync. The canonical definition is the Rust struct annotated with `#[derive(Serialize, Deserialize)]`.
