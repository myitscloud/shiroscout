# Remote Control AI LLM Agents — Design & Implementation Plan

> **Canonical reference for the "GET REMOTE SUPPORT" feature.**
> Living document — updated as design decisions are made, bumps hit, and lessons learned.
>
> **Phase:** 18 (Remote Control AI LLM Agents)
> **Status:** ⚪ Planning / Wave 18.1 in progress
> **Last updated:** July 2026

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Phase 18: Lab / Sim Single-Agent Mock](#3-phase-18-lab--sim-single-agent-mock)
   - 18.1 Agent Orchestration Foundation (Lab)
   - 18.2 Single-Agent Role Definition
   - 18.3 GUI: "Get Remote Support" Button & Confirmation
   - 18.4 GUI: Agent Status Dashboard
   - 18.5 GUI: Results Panel & Chat Handoff
   - 18.6 Simulation Data & Mock Commands
   - 18.7 Wiring: Noise Filter → Agent Pipeline
4. [Phase 19: Full Multi-Agent Remote Control](#4-phase-19-full-multi-agent-remote-control)
   - 19.1 Agent Registry & Lifecycle (Production)
   - 19.2 Multi-Agent Role Definitions (5–6 Agents)
   - 19.3 GUI: Agent Configurator Screen
   - 19.4 GUI: API Key Manager
   - 19.5 GUI: Logs & Analytics Dashboard
   - 19.6 Agent Identity & Security
   - 19.7 Policy-as-Code & Human-in-the-Loop
   - 19.8 Cost Tracking & Budget Alerts
5. [Security Architecture](#5-security-architecture)
6. [Data Flow Diagrams](#6-data-flow-diagrams)
7. [GUI Screen Map](#7-gui-screen-map)
8. [Role File Schema](#8-role-file-schema)
9. [Implementation Roadmap](#9-implementation-roadmap)
10. [Known Issues & Caveats](#10-known-issues--caveats)
11. [Change Log](#11-change-log)

---

## 1. Executive Summary

ShiroScout's AI chat bot currently provides conversational diagnostics. The **Remote Control AI LLM** feature extends this to **autonomous agent mode**: a user clicks "GET REMOTE SUPPORT", confirms the scope, and an AI agent (or a team of agents) takes over to diagnose and fix the machine autonomously.

### Key Design Decisions

| Decision | Choice | Rationale |
|---|---|---|
| **Agent model** | Ephemeral / JIT (Just-In-Time) | Agents are spawned per-session with a TTL, never persistent. Eliminates credential storage, reduces attack surface. |
| **LLM per agent** | Single global default OR per-agent override | Users bring their own API keys. DeepSeek V4 Flash for most agents; smarter model for orchestrator. Both paths supported. |
| **Command surface** | Pre-approved catalog (`cmd_catalog.rs`) | LLM chooses from a catalog; never invents commands. No arbitrary PowerShell. C6 compliance. |
| **Data feed** | Noise-filtered bundles only | Raw event firehose never reaches the LLM. `noise_filter.rs` produces cleaned, ranked, token-bounded bundles. |
| **Scope progression** | Lab/mock first → production multi-agent | Phase 18 validates the concept with a single agent and simulated data. Phase 19 adds real endpoints and multi-agent orchestration. |
| **Own models** | No model hosting | Users provide their own API keys. The app only stores them in the DPAPI vault. |

---

## 2. Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    ShiroScout Desktop App                     │
│  ┌──────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │  Chat UI │  │ Remote Ctrl │  │ Agent Config / Analytics │  │
│  │ (React)  │  │ UI (React)  │  │ UI (React)              │  │
│  └────┬─────┘  └──────┬──────┘  └───────────┬─────────────┘  │
│       │               │                     │                │
│  ┌────▼───────────────▼─────────────────────▼──────────────┐  │
│  │              Tauri IPC Bridge (typed commands)          │  │
│  └────┬─────────────────────────────────────────────────┬──┘  │
│       │                                                 │     │
│  ┌────▼─────────────────────────────────────────────────▼──┐  │
│  │              Rust Backend (src-tauri/src/)              │  │
│  │                                                         │  │
│  │  ┌─────────────────┐  ┌───────────────────────────┐     │  │
│  │  │ Orchestrator    │  │ Agent Registry & Lifecycle │     │  │
│  │  │ (agent_orch.)   │  │ (agent.rs)                 │     │  │
│  │  └────────┬────────┘  └────────────┬──────────────┘     │  │
│  │           │                        │                     │  │
│  │  ┌────────▼────────────────────────▼──────────────────┐  │  │
│  │  │              Security Enforcement Layer             │  │  │
│  │  │  auth.rs │ rbac.rs │ vault.rs │ rate_limiter.rs    │  │  │
│  │  │  ps_audit.rs │ session_recorder.rs │ mtls.rs       │  │  │
│  │  └──────────────────────┬─────────────────────────────┘  │  │
│  │                         │                                │  │
│  │  ┌──────────────────────▼─────────────────────────────┐  │  │
│  │  │  Diagnostic & Remediation Layer                     │  │  │
│  │  │  scan.rs │ fix_cmds.rs │ triage.rs │ rca.rs        │  │  │
│  │  │  noise_filter.rs │ cmd_catalog.rs                  │  │  │
│  │  └──────────────────────┬─────────────────────────────┘  │  │
│  │                         │                                │  │
│  │  ┌──────────────────────▼─────────────────────────────┐  │  │
│  │  │  Data Acquisition (Native / WMI / ETW / PS)        │  │  │
│  │  │  wmi_native.rs │ ps_runner.rs │ credentials.rs    │  │  │
│  │  └────────────────────────────────────────────────────┘  │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                               │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │  Cloud LLM API (user-provided keys)                     │  │
│  │  DeepSeek / OpenAI / Anthropic                          │  │
│  └─────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Layer Responsibilities

| Layer | Owns | Security gating |
|---|---|---|
| **GUI** | User interaction, config, results display | Confirmation dialogs, scoping UI |
| **IPC** | Typed command bridge, never raw strings | Type validation at boundary |
| **Orchestrator** | Agent lifecycle, task routing, handoff | Intent scope validation |
| **Security** | Auth, RBAC, vault, audit, rate limit | All commands pass through here |
| **Diagnostics** | Data collection, noise filtering, fix execution | Only pre-approved catalog |
| **LLM** | Reasoning, diagnosis, fix selection | Never given raw access |

---

## 3. Phase 18: Lab / Sim Single-Agent Mock

> **Goal:** A fully testable single-agent workflow that runs on the local machine, uses one cloud LLM (DeepSeek V4 Flash), and demonstrates the end-to-end flow: user triggers → confirmation → agent collects filtered telemetry → agent diagnoses → agent calls fixes → handoff to chat.

### 18.1 Agent Orchestration Foundation (Lab)

**Rust module:** `agent_orchestrator.rs` (extends existing scaffold)

```
Agent Lifecycle States:
  Pending → Spawning → Active (Diagnosing → Fixing → Validating) → Handoff → Terminated
                                                                       ↗
                                                        (retry / escalate)
```

**Key types:**
```rust
struct AgentSpec {
    id: Uuid,
    role: AgentRole,          // enum: Diagnostic | Remediation | RemoteControl
    intent_scope: Vec<String>, // allowlisted command IDs from cmd_catalog
    ttl_seconds: u32,
    issued_at: DateTime<Utc>,
    status: AgentStatus,
}

enum AgentStatus {
    Pending, Spawning, Active(AgentPhase), Handoff, Terminated, Error(String),
}

enum AgentPhase {
    Diagnosing, Fixing, Validating,
}
```

**Lab-specific:** The orchestrator runs agents in-process using `tokio::spawn`. Agents communicate via `tokio::mpsc` channels. No network gRPC, no mTLS — everything is local for the lab.

### 18.2 Single-Agent Role Definition

**File:** `simulation/agents/remote-ctrl-agent.agent.yaml`

```yaml
name: "Remote Control Agent"
role: RemoteControl
model: "deepseek-v4-flash"           # the single LLM behind it; can be overridden in GUI
ttl_seconds: 300                    # 5-minute session

intent_scope:
  - read: scan                      # can read scan results
  - read: triage                    # can read triage findings
  - read: noise_filter_bundle       # can request filtered bundles
  - execute: fix_cmds               # can execute pre-approved fixes
  - execute: restore_point          # can create restore points before fixes

permission_mode: plan               # "plan" = read-only; "exec" = read+execute; "auto" = all allowed

prompt: |
  You are an autonomous remote support agent for Windows 11 enterprise endpoints.
  You receive a noise-filtered diagnostic bundle (ranked findings from noise_filter.rs).
  
  Your workflow:
  1. ANALYZE the bundle — identify the highest-severity, highest-confidence findings.
  2. DIAGNOSE root cause — correlate findings across categories (disk + bugcheck, etc.).
  3. PLAN fixes — select commands from your approved catalog. Never invent commands.
  4. EXECUTE fixes — one at a time. Create a restore point before each destructive action.
  5. VALIDATE — re-run diagnostics after each fix to confirm it resolved the issue.
  
  Rules:
  - You cannot run arbitrary PowerShell.
  - You cannot delete files, modify security policies, or change network config.
  - If you are unsure, escalate to the user via the chat handoff.
  - Output structured JSON: { "diagnosis": {...}, "actions": [...], "results": [...], "handoff_summary": "..." }
```

### 18.3 GUI: "Get Remote Support" Button & Confirmation

**Location:** AI Diagnostics chat page (`features/ai-diagnostics/ai-diagnostics.tsx`)

#### The Button
- Prominent button below the chat input area: **"🔗 GET REMOTE SUPPORT"**
- Styled distinctly — different color, icon, and position from the send button
- Disabled when an agent session is already active
- Tooltip: "Let an AI agent diagnose and fix this machine autonomously"

#### The Confirmation Dialog (`HITLGateDialog.tsx`)

```yaml
Title:    "Authorize Remote AI Agent Support"
Role:     "alertdialog" (WCAG)
Keyboard: Enter=confirm, Escape=deny, Tab trap inside dialog
```

**Dialog content:**

| Section | Content |
|---|---|
| **What will happen** | "An AI agent will analyze this machine's diagnostics, identify issues, and apply fixes. All actions are logged and reversible." |
| **Scope** | Agent's access scope listed in plain language (read diagnostics, apply approved fixes) |
| **Duration** | "Session expires in 5 minutes of inactivity." |
| **Cost** | "This uses your configured API key. Estimated 2,000–8,000 tokens per session." |
| **Checkbox** | ☐ "I understand and authorize this session" (enables the confirm button) |
| **Buttons** | [Cancel] [Authorize Remote Support] |

### 18.4 GUI: Agent Status Dashboard

**Component:** `components/agent/AgentDashboard.tsx`

**States:**

| State | Visual |
|---|---|
| **Spawning** | Pulsing skeleton, "Initializing agent..." |
| **Diagnosing** | Animated bar, "Analyzing telemetry... finding 3/12" |
| **Fixing** | Progress per action, "Applying fix: restart service Spooler" |
| **Validating** | Spinner, "Verifying fix took effect..." |
| **Handoff** | Checkmark, "Agent completed. Here's what was done:" |
| **Error** | Red banner, "Agent encountered an error: [message]. [Retry] [Manual Override]" |

**Dashboard panel shows:**
- Agent name and model
- Elapsed time / TTL countdown
- Live audit trail: each command issued, whether it succeeded
- Current phase indicator
- Cancel button (only during active phases)

### 18.5 GUI: Results Panel & Chat Handoff

After the agent completes (or is cancelled), the results panel displays:

1. **Summary bar:** "Diagnosed 3 issues, applied 2 fixes, 1 requires restart"
2. **Finding list:** Expandable cards for each finding — category, severity, action taken, outcome
3. **Rollback button:** "Undo all changes" (creates a restore point rollback)
4. **Handoff to chat:** The agent's structured output is injected as a system message in the chat, so the user can continue asking questions about what happened

**Chat handoff format:**
```
[System — Remote Agent completed at 2026-07-05T14:30:00Z]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ Diagnosis:
  • Disk failure predicted (SMART event 52) — count: 1, severity: Critical
  • Service Spooler crashed 3 times (Event 7034) — count: 3, severity: Error
  • Boot degraded by driver xyz.sys (Event 101) — count: 1, severity: Warning

✅ Actions Taken:
  • Created restore point "Before-Remote-Agent-20260705T143000"
  • Restarted service Spooler → Success
  • Ran chkdsk /f /r on C: → Scheduled for next reboot

❌ Action Skipped:
  • Disk replacement required — needs human intervention

🔧 Recommended Next Steps:
  • Schedule disk replacement (warranty tag: DELL-7440-2023)
  • Reboot to complete chkdsk
  • Monitor service Spooler for 24 hours

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
[You can now continue chatting about these results]
```

### 18.6 Simulation Data & Mock Commands

**Directory structure (lab):**
```
simulation/
├── agents/
│   └── remote-ctrl-agent.agent.yaml
├── scenarios/
│   ├── basic-diagnostic.scenario.yaml
│   ├── disk-failure.scenario.yaml
│   └── service-crash.scenario.yaml
├── data/
│   ├── disk-failure.ndjson        # Pre-recorded event data
│   ├── service-crash.ndjson
│   └── normal-baseline.ndjson
└── mocks/
    └── mock-fix-cmds.rs           # Trait impl that logs instead of executing
```

**Mock commands:** A trait `FixCommand` with two implementations:
- `RealFixCmd` — calls the actual `fix_cmds.rs` logic
- `MockFixCmd` — logs what it *would* have done, returns success/failure based on scenario config

**Switching between mock and real:**
```rust
// In agent_orchestrator.rs
trait FixExecutor {
    fn execute(&self, cmd: &FixCommandSpec) -> Result<FixResult, AgentError>;
}

struct RealFixExecutor;     // Production — calls fix_cmds.rs
struct MockFixExecutor;     // Lab — logs only, uses scenario config for outcomes

// Selected at agent spawn time based on config
let executor: Box<dyn FixExecutor> = if cfg.lab_mode {
    Box::new(MockFixExecutor::from_scenario(&cfg.scenario))
} else {
    Box::new(RealFixExecutor)
};
```

### 18.7 Wiring: Noise Filter → Agent Pipeline

The critical data flow the agent depends on:

```
User clicks "GET REMOTE SUPPORT"
  → Backend collects events via Invoke-SSTelemetryCollection (PS)
  → Backend passes raw NDJSON to noise_filter::optimize()
  → Bundle returned (ranked findings, token-bounded)
  → Agent receives Bundle as its initial context
  → Agent analyzes findings, selects fixes from cmd_catalog
  → Agent calls fixes via FixExecutor (mock or real)
  → Validation: noise_filter re-run on post-fix data, compared to pre-fix bundle
  → Results formatted → sent to chat handoff
```

**Lab path:** Pre-recorded NDJSON from `simulation/data/` served as static files.
**Production path:** Real `Invoke-SSTelemetryCollection.ps1` output fed directly into `noise_filter.rs`.

---

## 4. Phase 19: Full Multi-Agent Remote Control

> **Goal:** Production-ready multi-agent system with 5–6 specialized agents, each with distinct roles, scoped permissions, and full observability.

### 19.1 Agent Registry & Lifecycle (Production)

**Rust module:** `agent.rs` (production version of the lab scaffold)

```
Agent Registry:
  - Spawn(agent_role, intent_scope, ttl) → AgentInstance
  - Terminate(agent_id) → Result
  - List() → Vec<AgentSummary>
  - GetStatus(agent_id) → AgentStatus
  - Heartbeat(agent_id) → bool (extends TTL if agent is still active)
```

**Communication:**
- Lab (Phase 18): `tokio::mpsc` channels (in-process)
- Production (Phase 19): gRPC over `tonic` for cross-machine, or keep `tokio::mpsc` for same-machine

**Agent identity:** Each agent spawns with a UUID. All commands logged with agent UUID. All audit entries reference the agent UUID.

### 19.2 Multi-Agent Role Definitions (5–6 Agents)

| Agent | Role | Intent Scope | TTL | Model |
|---|---|---|---|---|
| **Orchestrator** | Receives user request, decomposes into subtasks, delegates, aggregates | Read-only: instructions only | 60s (stateless) | Smartest available |
| **Diagnostics Agent** | Collects and analyzes filtered telemetry | Read + scan + noise_filter | 300s | DeepSeek V4 Flash |
| **Remediation Agent** | Applies fixes from `fix_cmds` catalog | Execute (pre-approved fix list) | 300s | DeepSeek V4 Flash |
| **Validation Agent** | Verifies fixes took effect | Read + scan | 120s | DeepSeek V4 Flash |
| **Security Agent** | Reviews all actions for policy violations | Read-only audit trail + policy DB | 60s (per action) | DeepSeek V4 Flash |
| **Reporting Agent** | Generates human-readable summary | Read-only | 30s | DeepSeek V4 Flash |

**Orchestrator role file:** `agents/orchestrator-agent.agent.yaml`
```yaml
name: "Orchestrator Agent"
role: Orchestrator
model: null                # inherits global default
ttl_seconds: 60
intent_scope:
  - read: diagnostics_bundle
  - spawn: diagnostics_agent
  - spawn: remediation_agent
  - spawn: validation_agent
  - spawn: security_agent
  - spawn: reporting_agent
permission_mode: plan
prompt: |
  You are the orchestrator agent. You receive a user request for remote support.
  
  Your workflow:
  1. Decompose the request into subtasks.
  2. Spawn the Diagnostics Agent to collect and analyze telemetry.
  3. When diagnostics complete, spawn the Remediation Agent to apply fixes.
  4. Spawn the Validation Agent to confirm fixes took effect.
  5. Pass the full session log to the Security Agent for policy review.
  6. Pass the results to the Reporting Agent for summary generation.
  7. Return the final report to the user.
  
  You do not execute commands yourself. You coordinate.
```

**Diagnostics Agent role file:** `agents/diagnostics-agent.agent.yaml`
```yaml
name: "Diagnostics Agent"
role: Diagnostic
model: null
ttl_seconds: 300
intent_scope:
  - read: scan
  - read: triage
  - read: noise_filter_bundle
  - read: event_log
  - read: system_info
permission_mode: plan
prompt: |
  You receive a noise-filtered diagnostic bundle. Your job is to identify root cause.
  
  1. Examine all ranked findings.
  2. Correlate across categories (e.g., disk errors + bugcheck = likely disk failure).
  3. Output structured diagnosis: { root_cause, confidence, evidence, recommended_fixes }
  4. If confidence < 70%, flag for human review.
```

### 19.3 GUI: Agent Configurator Screen

**Route:** `/settings/remote-agents`

**Purpose:** Let power users configure which agents are active, their model assignments, TTLs, and override intent scopes. Normal users just click "GET REMOTE SUPPORT"; this is for enterprise administrators.

**Screen layout:**

| Section | Content |
|---|---|
| **Agent List** | Cards for each agent role (Orchestrator, Diagnostics, Remediation, Validation, Security, Reporting) |
| **Per-Agent Settings** | Enable/disable toggle, Model selector (or "Use global default"), TTL slider, Intent scope checkboxes (read, write, execute per command group) |
| **Global Defaults** | Default LLM model selector, Default TTL, Global enable/disable |
| **Intelligence Level** | Preset buttons: "Conservative" (all agents read-only, no fixes), "Standard" (diagnostics + fixes), "Expert" (all agents, all actions) |
| **Reset to Defaults** | Button to restore factory defaults |

**TypeScript interfaces:**
```typescript
interface AgentRoleConfig {
  role: AgentRole;
  enabled: boolean;
  model?: string;               // null = use global default
  ttl_seconds: number;
  intent_scope: string[];
  permission_mode: 'plan' | 'exec' | 'auto';
}

interface RemoteAgentConfig {
  global_model?: string;
  global_default_ttl: number;
  agents: AgentRoleConfig[];
  mode: 'off' | 'lab' | 'production';
}
```

### 19.4 GUI: API Key Manager

**Location:** Settings → API Keys (separate tab or modal)

**Purpose:** Users bring their own API keys. Keys are stored in the DPAPI vault.

**Screen layout:**

| Section | Content |
|---|---|
| **Key List** | Table: Provider (DeepSeek, OpenAI, Anthropic, etc.), Key alias, Status (valid/invalid/expired), Last verified, Actions (edit, delete) |
| **Add Key** | Form: Provider dropdown, Key alias (user-defined name), API key field (masked), Optional: base URL override, Optional: rate limit override |
| **Key Assignment** | "Which agents use this key?" — multi-select from available agent roles |
| **Verify** | Button to test the key with a lightweight API call |
| **Security note** | "API keys are encrypted using Windows DPAPI and never leave this machine." |

### 19.5 GUI: Logs & Analytics Dashboard

**Route:** `/analytics/remote-agents`

**Purpose:** Full observability into agent sessions for auditing, cost tracking, and troubleshooting.

**Sections:**

1. **Session Timeline** — Searchable list of all agent sessions. Columns: Date, User, Machine, Duration, Tokens used, Cost, Agent count, Status (success/error/cancelled). Filter by date range, status, machine.

2. **Session Detail** — Click a session to expand. Shows:
   - Full agent-by-agent breakdown
   - Commands executed per agent (audit trail)
   - Tokens consumed per agent
   - API cost per agent
   - Full audit log (immutable, append-only)

3. **Cost Analytics**
   - Total tokens / cost over time (line chart)
   - Cost per agent role (pie chart)
   - Cost per user (if multiple operators)
   - Budget vs. actual

4. **Health Dashboard**
   - Agent failure rate (last 24h)
   - Average session duration
   - Most common diagnosis categories
   - Most common fix actions
   - Error rate per agent role

**TypeScript interfaces:**
```typescript
interface AgentSessionRecord {
  session_id: string;
  user_id: string;
  machine: string;
  started_at: string;
  ended_at: string;
  agents: AgentRecord[];
  total_tokens: number;
  estimated_cost: number;
  status: 'success' | 'partial' | 'error' | 'cancelled';
  summary: string;
}

interface AgentRecord {
  agent_id: string;
  role: AgentRole;
  model: string;
  tokens: number;
  commands: AuditEntry[];
  errors: string[];
  ttl_seconds: number;
  status: AgentStatus;
}
```

### 19.6 Agent Identity & Security

**Per-session identity:**
- Each agent session gets a unique UUID (`session_id`)
- Each agent within a session gets a unique UUID (`agent_id`)
- All log entries reference both

**Enterprise hardening:**
- mTLS device identity (from existing `mtls.rs`) — agents only accept commands from the machine that spawned them
- JIT credentials (from existing `vault.rs`) — mint per-agent, per-session scoped tokens
- Audit trail (from existing `session_recorder.rs`) — append-only, every command logged
- Agent certificates (future) — each agent signs its output with Ed25519 keypair from `ring`

### 19.7 Policy-as-Code & Human-in-the-Loop

**Policy file:** `config/agent-policy.yaml`

```yaml
# Enterprise policy for remote AI agents
rules:
  # Blocked actions regardless of agent intent scope
  - action: "delete_file"
    deny: true
  - action: "modify_firewall"
    deny: true
  - action: "change_password"
    deny: true

  # HITL gate required for high-risk actions
  - action: "modify_registry"
    risk: "high"
    hitl_required: true
  - action: "install_driver"
    risk: "high"
    hitl_required: true
  - action: "schedule_chkdsk"
    risk: "medium"
    hitl_required: false

  # Token budgets per agent
  - role: "diagnostics"
    max_tokens_per_session: 4000
  - role: "remediation"
    max_tokens_per_session: 2000
  - role: "orchestrator"
    max_tokens_per_session: 1000
```

**HITL Gate workflow:**
```
1. Remediation Agent proposes a high-risk action
2. Orchestrator pauses, sends HITL request to UI
3. UI shows HITLGateDialog: action, target, risk level, rollback plan
4. User: Approve / Deny / Modify Scope
5. Result sent back to orchestrator
6. Remediation Agent proceeds or adjusts plan
```

### 19.8 Cost Tracking & Budget Alerts

**Implementation:**
- Each API call wraps a token counter (input tokens + output tokens)
- Tokens logged per agent, per session, to `session_recorder.rs`
- Estimated cost calculated using user's current model pricing
- Budget alerts: optional email/webhook when monthly token budget is exceeded

---

## 5. Security Architecture

### Layered Security Model

```
Layer 1: Windows Security
  └─ App runs as signed binary, Windows Defender, AppLocker, BitLocker
      │
Layer 2: App Launch Security
  └─ auth.rs: user authentication, session management
  └─ rbac.rs: permission checks before any agent operation
      │
Layer 3: Rust Backend Enforcement
  └─ vault.rs: DPAPI-encrypted credential storage (API keys)
  └─ rate_limiter.rs: per-command, per-session rate limits
  └─ ps_audit.rs: every PowerShell invocation logged
  └─ session_recorder.rs: full session recording
      │
Layer 4: Agent Security
  └─ Intent scope: agent role file defines allowed commands
  └─ cmd_catalog.rs: only pre-approved commands available to agents
  └─ TTL expiry: agent automatically terminates after timeout
      │
Layer 5: Action Security
  └─ HITL gate: human approval required for high-risk actions
  └─ Rollback: restore point created before each destructive action
  └─ Validation: re-diagnose after fix to confirm it worked
      │
Layer 6: Audit & Policy
  └─ Immutable audit log (append-only)
  └─ Policy-as-code (agent-policy.yaml)
  └─ All outputs to chat are sanitized (no secrets leaked)
```

### Threat Model

| Threat | Mitigation | Layer |
|---|---|---|
| API key leakage | Vault.rs + DPAPI, never in logs or errors | 3 |
| LLM hallucinates dangerous command | cmd_catalog allowlist, no raw PS | 4 |
| Agent exceeds scope | Intent scope check at every command | 4 |
| Session hijacking | mTLS device identity, JIT credentials | 3 |
| Unauthorized user spawns agent | RBAC check at spawn time | 2 |
| Data exfiltration via agent | Content policy, token budget, audit trail | 5 |
| Agent runs forever | TTL expiry, heartbeat check, forced kill | 4 |
| Cost explosion | Token budget per agent, budget alerts | 6 |

---

## 6. Data Flow Diagrams

### 6.1 Single-Agent Flow (Phase 18)

```
User                  App GUI               Rust Backend          LLM API
 │                      │                       │                   │
 │  Click "GET REMOTE   │                       │                   │
 │  SUPPORT"            │                       │                   │
 │─────────────────────►│                       │                   │
 │                      │                       │                   │
 │  Confirmation Dialog │                       │                   │
 │◄─────────────────────│                       │                   │
 │                      │                       │                   │
 │  Authorize           │                       │                   │
 │─────────────────────►│  spawn_agent()        │                   │
 │                      │──────────────────────►│                   │
 │                      │                       │                   │
 │                      │  AgentStatus:         │  Load role file   │
 │                      │  Spawning             │  Check RBAC       │
 │                      │◄──────────────────────│  Mint JIT token   │
 │                      │                       │                   │
 │                      │                       │  Load NDJSON data │
 │                      │                       │  (sim or live)    │
 │                      │                       │                   │
 │                      │                       │  noise_filter::   │
 │                      │                       │  optimize()       │
 │                      │                       │  → Bundle         │
 │                      │                       │                   │
 │                      │  AgentStatus:         │  Send Bundle +    │
 │                      │  Active(Diagnosing)   │  role prompt      │
 │                      │◄──────────────────────│──────────────────►│
 │                      │                       │                   │
 │                      │                       │◄──────────────────│
 │                      │                       │  Diagnosis JSON   │
 │                      │                       │                   │
 │                      │  AgentStatus:         │                   │
 │                      │  Active(Fixing)       │  fix_cmds         │
 │                      │◄──────────────────────│  (mock or real)   │
 │                      │                       │                   │
 │                      │                       │  Re-run noise_    │
 │                      │                       │  filter → compare │
 │                      │                       │                   │
 │                      │  Results Panel        │                   │
 │                      │◄──────────────────────│  Handoff bundle   │
 │                      │                       │                   │
 │  Handoff to Chat     │                       │                   │
 │◄─────────────────────│                       │                   │
 │                      │                       │                   │
 │  Continue chatting   │                       │                   │
 │─────────────────────►│                       │                   │
```

### 6.2 Multi-Agent Flow (Phase 19)

```
User                Orchestrator    Diagnostics    Remediation    Validation    Security    Reporting
 │                      │               │              │              │            │           │
 │  Request             │               │              │              │            │           │
 │─────────────────────►│               │              │              │            │           │
 │                      │               │              │              │            │           │
 │                      │  Spawn        │              │              │            │           │
 │                      │──────────────►│              │              │            │           │
 │                      │               │  Analyze     │              │            │           │
 │                      │               │  bundle      │              │            │           │
 │                      │◄──────────────│              │              │            │           │
 │                      │               │              │              │            │           │
 │                      │  Diagnosis    │              │              │            │           │
 │                      │───────────────│─────────────►│              │            │           │
 │                      │               │              │  Apply fixes  │            │           │
 │                      │               │              │              │            │           │
 │                      │               │              │  Spawn for    │            │           │
 │                      │               │              │  validation   │            │           │
 │                      │               │              │─────────────►│            │           │
 │                      │               │              │              │  Re-diagnose│           │
 │                      │               │              │◄─────────────│            │           │
 │                      │               │              │              │            │           │
 │                      │               │              │ Session log  │            │           │
 │                      │               │              │──────────────│───────────►│           │
 │                      │               │              │              │            │  Review   │
 │                      │               │              │              │◄───────────│           │
 │                      │               │              │              │            │           │
 │                      │               │              │              │            │  Summary  │
 │                      │               │              │              │            │──────────►│
 │                      │               │              │              │            │           │
 │                      │◄──────────────│──────────────│──────────────│────────────│───────────│
 │                      │               │              │              │            │           │
 │  Final Report        │               │              │              │            │           │
 │◄─────────────────────│               │              │              │            │           │
```

---

## 7. GUI Screen Map

```
┌──────────────────────────────────────────────────────────────┐
│  /ai-diagnostics                                              │
│  ┌────────────────────────────────────────────────────────┐   │
│  │  Chat messages...                                       │   │
│  │                                                         │   │
│  │  ┌──────────────────────────────────────────────────┐  │   │
│  │  │ [🔗 GET REMOTE SUPPORT]                         │  │   │
│  │  │ [Type a message...                    [Send]]   │  │   │
│  │  └──────────────────────────────────────────────────┘  │   │
│  └────────────────────────────────────────────────────────┘   │
│                                                               │
│  ┌────────────────────────────────────────────────────────┐   │
│  │ Agent Status Dashboard (shown when session active)      │   │
│  │ ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌────────────┐  │   │
│  │ │ Agent:  │ │ Phase:   │ │ Elapsed: │ │ TTL:       │  │   │
│  │ │ Remote  │ │ Diagnos- │ │ 1:23     │ │ 3:36 left  │  │   │
│  │ │ Ctrl    │ │ ing      │ │          │ │            │  │   │
│  │ └─────────┘ └──────────┘ └──────────┘ └────────────┘  │   │
│  │ Audit trail: ┌─────────────────────────────────────┐   │   │
│  │              │ ✓ scan complete — 12 findings       │   │   │
│  │              │ ✓ noise_filter — 3 ranked findings  │   │   │
│  │              │ 🔄 fix: restart Spooler...          │   │   │
│  │              └─────────────────────────────────────┘   │   │
│  └────────────────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────┤
│  /settings/remote-agents                                      │
│  ┌────────────────────────────────────────────────────────┐   │
│  │ Remote AI Agent Configuration                           │   │
│  │                                                         │   │
│  │ Global Default Model: [deepseek-v4-flash       ▼]      │   │
│  │ Global Default TTL:   [300] seconds                    │   │
│  │ Mode: (●) Off  ( ) Lab  ( ) Production                 │   │
│  │                                                         │   │
│  │ ┌────────────────────────────────────────────────────┐  │   │
│  │ │ Agent               │ Enabled │ Model │ TTL │ Scope│  │   │
│  │ ├─────────────────────┼─────────┼───────┼─────┼──────┤  │   │
│  │ │ Diagnostics Agent   │ [✓]     │ Inher │ 300 │ Edit │  │   │
│  │ │ Remediation Agent   │ [✓]     │ Inher │ 300 │ Edit │  │   │
│  │ │ Orchestrator Agent  │ [✓]     │ Inher │ 60  │ Edit │  │   │
│  │ │ Security Agent      │ [✓]     │ Inher │ 60  │ Edit │  │   │
│  │ │ Validation Agent    │ [✓]     │ Inher │ 120 │ Edit │  │   │
│  │ │ Reporting Agent     │ [✓]     │ Inher │ 30  │ Edit │  │   │
│  │ └────────────────────────────────────────────────────┘  │   │
│  └────────────────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────┤
│  /settings/api-keys                                           │
│  ┌────────────────────────────────────────────────────────┐   │
│  │ API Key Manager                                         │   │
│  │                                                         │   │
│  │ ┌─────────┬──────────┬────────┬──────────┬───────────┐ │   │
│  │ │ Provider│ Alias    │ Status │ Assigned │ Actions   │ │   │
│  │ ├─────────┼──────────┼────────┼──────────┼───────────┤ │   │
│  │ │ DeepSeek│ My Key   │ ✅     │ All      │ [Edit][X] │ │   │
│  │ │ OpenAI  │ Work     │ ✅     │ Diag     │ [Edit][X] │ │   │
│  │ └─────────┴──────────┴────────┴──────────┴───────────┘ │   │
│  │ [+ Add API Key]               [Verify All]             │   │
│  └────────────────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────┤
│  /analytics/remote-agents                                     │
│  ┌────────────────────────────────────────────────────────┐   │
│  │ Agent Analytics & Logs                                  │   │
│  │                                                         │   │
│  │ [📅 Date Range ▼] [🔍 Search] [📤 Export]              │   │
│  │                                                         │   │
│  │ ┌── Cost Over Time ────────────────────────────────┐   │   │
│  │ │ 📊 [line chart — tokens/day]                      │   │   │
│  │ └───────────────────────────────────────────────────┘   │   │
│  │                                                         │   │
│  │ ┌── Session List ──────────────────────────────────┐   │   │
│  │ │ Date     │ User │ Machine │ Status │ Cost │ View │   │   │
│  │ │ 07/05    │ wayne│ PC-01   │ ✅     │ $0.02│ [🔍] │   │   │
│  │ │ 07/04    │ wayne│ PC-01   │ ❌     │ $0.01│ [🔍] │   │   │
│  │ └───────────────────────────────────────────────────┘   │   │
│  └────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

---

## 8. Role File Schema

**File format:** YAML (`.agent.yaml`) stored in `simulation/agents/` or `config/agents/`

```yaml
# Schema for agent role definition files
# Version: 1.0

# REQUIRED
name: "Agent Display Name"                    # Human-readable name
role: "Diagnostic"                             # Enum: Diagnostic | Remediation | RemoteControl | Orchestrator | Security | Validation | Reporting

# OPTIONAL (inherits global defaults if omitted)
model: "deepseek-v4-flash"                     # LLM model identifier, or null/absent to inherit
ttl_seconds: 300                               # Session timeout in seconds

# REQUIRED — defines what this agent can do
intent_scope:
  - read: scan                                 # Can read from this command group
  - read: triage
  - read: noise_filter_bundle
  - execute: fix_cmds                          # Can execute commands in this group
  - spawn: diagnostics_agent                   # Orchestrator only: can spawn other agents

permission_mode: "plan"                        # "plan" = read-only; "exec" = read+execute; "auto" = unrestricted

# OPTIONAL — placeholders for variable substitution
placeholders:
  machine_name: "${target.hostname}"
  session_id: "${session.id}"

# REQUIRED — the LLM system prompt
prompt: |
  You are...
```

---

## 9. Implementation Roadmap

### Wave 18.1 — Agent Orchestration Foundation (Lab) ⚪
**Est. effort:** 3 days
- [ ] **18.1.1** Extend `agent_orchestrator.rs` with AgentSpec, AgentStatus, AgentPhase types
- [ ] **18.1.2** Implement in-process agent lifecycle (spawn → active → handoff → terminate)
- [ ] **18.1.3** Create `Agent` trait with methods: `diagnose()`, `plan_fixes()`, `execute_fixes()`, `validate()`
- [ ] **18.1.4** Wire tokio::spawn for async agent execution
- [ ] **18.1.5** Create `simulation/` directory with data and mock executor scaffolding
- [ ] **18.1.6** cargo check + cargo test — agent lifecycle flows

### Wave 18.2 — Single-Agent Role & Simulation Data ⚪
**Est. effort:** 2 days
- [ ] **18.2.1** Create `remote-ctrl-agent.agent.yaml` role file
- [ ] **18.2.2** Create 3 pre-recorded NDJSON datasets (disk-failure, service-crash, normal-baseline)
- [ ] **18.2.3** Create `MockFixExecutor` that logs and returns success based on scenario
- [ ] **18.2.4** Create `RealFixExecutor` wrapper around existing `fix_cmds.rs`
- [ ] **18.2.5** Wire role file → AgentSpec deserialization
- [ ] **18.2.6** Create 3 scenario YAML files (basic-diagnostic, disk-failure, service-crash)

### Wave 18.3 — Noise Filter → Agent Pipeline ⚪
**Est. effort:** 1 day
- [ ] **18.3.1** Create Tauri command `optimize_bundle(ndjson, baseline, opts)` → Bundle
- [ ] **18.3.2** Wire: agent spawn → load NDJSON → optimize() → Bundle → LLM
- [ ] **18.3.3** Test with simulation data end-to-end
- [ ] **18.3.4** Verify token budgeting works (no bundle exceeds budget)

### Wave 18.4 — GUI: Button + Confirmation ⚪
**Est. effort:** 2 days
- [ ] **18.4.1** Add "GET REMOTE SUPPORT" button to AI Diagnostics page
- [ ] **18.4.2** Create `HITLGateDialog.tsx` with scope summary, checkbox, confirm/cancel
- [ ] **18.4.3** Add WCAG compliance: role="alertdialog", aria labels, focus trap, ESC
- [ ] **18.4.4** Wire confirm → Tauri command `spawn_agent()`
- [ ] **18.4.5** Wire cancel → close dialog, no action

### Wave 18.5 — GUI: Agent Status Dashboard ⚪
**Est. effort:** 2 days
- [ ] **18.5.1** Create `AgentDashboard.tsx` component
- [ ] **18.5.2** Implement all status states (Spawning, Diagnosing, Fixing, Validating, Handoff, Error)
- [ ] **18.5.3** Live audit trail display (scrollable, newest first)
- [ ] **18.5.4** Phase indicator, elapsed time, TTL countdown
- [ ] **18.5.5** Cancel button during active phases
- [ ] **18.5.6** Loading skeletons for each state

### Wave 18.6 — GUI: Results Panel + Chat Handoff ⚪
**Est. effort:** 2 days
- [ ] **18.6.1** Create Results Panel component (summary bar, finding cards, rollback button)
- [ ] **18.6.2** Format agent output as chat handoff message in chat context
- [ ] **18.6.3** Implement "Undo all changes" → restore point rollback
- [ ] **18.6.4** Chat continues after handoff with agent context as system message

### Wave 19.1 — Multi-Agent Registry & Routing ⚪
**Est. effort:** 5 days
- [ ] **19.1.1** Create production `agent.rs` with Agent Registry (spawn, terminate, list, heartbeat)
- [ ] **19.1.2** Implement orchestrator routing: decompose → delegate → aggregate
- [ ] **19.1.3** Create all 6 agent role files (orchestrator, diagnostics, remediation, validation, security, reporting)
- [ ] **19.1.4** Implement agent-to-agent communication (tokio::mpsc or gRPC)
- [ ] **19.1.5** Agent identity: UUID per session + per agent
- [ ] **19.1.6** TTL enforcement: heartbeat, expiry, forced kill

### Wave 19.2 — GUI: Agent Configurator ⚪
**Est. effort:** 2 days
- [ ] **19.2.1** Create `/settings/remote-agents` route and AgentConfigurator component
- [ ] **19.2.2** Per-agent settings: enable/disable, model override, TTL, intent scope
- [ ] **19.2.3** Global defaults panel
- [ ] **19.2.4** Intelligence level presets (Conservative / Standard / Expert)
- [ ] **19.2.5** Reset to defaults button

### Wave 19.3 — GUI: API Key Manager ⚪
**Est. effort:** 1 day
- [ ] **19.3.1** Create API Key Manager component in Settings
- [ ] **19.3.2** Add key form: provider, alias, key (masked), base URL override
- [ ] **19.3.3** Key assignment to agent roles
- [ ] **19.3.4** Verify button (test key with lightweight API call)
- [ ] **19.3.5** Store/retrieve keys via vault.rs DPAPI encryption

### Wave 19.4 — GUI: Logs & Analytics Dashboard ⚪
**Est. effort:** 3 days
- [ ] **19.4.1** Create `/analytics/remote-agents` route
- [ ] **19.4.2** Session list with filters (date, status, machine)
- [ ] **19.4.3** Session detail view: per-agent breakdown
- [ ] **19.4.4** Cost analytics charts (tokens/day, cost per agent, cost per user)
- [ ] **19.4.5** Health dashboard (failure rate, common diagnoses, error rate)
- [ ] **19.4.6** Export to CSV / JSON

### Wave 19.5 — Policy-as-Code & HITL ⚪
**Est. effort:** 3 days
- [ ] **19.5.1** Create `config/agent-policy.yaml` schema and parser
- [ ] **19.5.2** Implement policy evaluation engine in Rust
- [ ] **19.5.3** Wire Security Agent to evaluate every remediation action before execution
- [ ] **19.5.4** Implement HITL gate: pause → UI dialog → resume/deny/modify
- [ ] **19.5.5** HITL timeout: if no response in 60s, deny and log

### Wave 19.6 — Cost Tracking & Budget Alerts ⚪
**Est. effort:** 2 days
- [ ] **19.6.1** Token counter wrapper around all LLM API calls
- [ ] **19.6.2** Cost estimator (tokens × model pricing)
- [ ] **19.6.3** Budget tracking: per-key, per-month
- [ ] **19.6.4** Budget alert: webhook/email when threshold exceeded
- [ ] **19.6.5** Display cost in session detail and analytics dashboard

---

## 10. Telemetry Noise Filter Page — UX Audit & Redesign

> **Current state:** `TelemetryNoiseFilterPanel.tsx` is functionally complete but UX-heavy.
> **Audience:** L1–L3 helpdesk technicians who need answers in under 30 seconds.

### 10.1 Current UI (What Exists)

The page already has:
- 3-tab layout: Input & Optimize / Results / Baseline Management
- Summary cards (events ingested, distinct signatures, findings returned, baseline/threshold/budget drops)
- Sliders for token budget, max findings, score threshold
- Findings table with expandable rows (severity chip, category, provider, event ID, count, score, novelty flag)
- Baseline input text area + Create Baseline button
- "Send to RCA Analysis" button
- "Export Bundle" button
- Weight reference display

**Good:** The data model is correct. The `TelemetryBundle`, `TelemetryFinding`, `TelemetrySummary` types match the Rust `noise_filter.rs` output exactly. The Tauri commands (`optimize_telemetry_bundle`, `create_telem_baseline`, `save_telem_bundle`) are wired up.

**Problems:**
1. **Raw NDJSON input** — The tech must paste raw NDJSON text. They don't have NDJSON files; they have a problem machine.
2. **Manual baseline** — Must paste baseline NDJSON manually. No saved baseline dropdown.
3. **Too many knobs** — Three sliders (token budget, max findings, score threshold) plus a weight reference panel. The tech should see zero or one.
4. **No automation** — No "Collect from target machine" button that runs the PS collector, feeds into the optimizer, and shows results.
5. **Scope confusion** — Index.ts exports the panel, but the route just renders it. No connection to the TargetBar context.

### 10.2 Proposed Redesign: One-Click Mode

**Philosophy:** The page should default to **zero manual input**. The tech clicks one button, waits ~10 seconds, and sees findings. The expert knobs are hidden behind an "Advanced" expand.

```
┌──────────────────────────────────────────────────────────┐
│  🔍 Telemetry Noise Filter     [Target: PC-42      ▼]    │
│                                                            │
│  ┌── Quick Mode (default) ───────────────────────────┐   │
│  │                                                     │   │
│  │  Baseline: [📁 Win11-23H2-Dell7440.yaml        ▼]  │   │
│  │             ┌─────────┐  ┌────────────────────┐    │   │
│  │             │ Capture │  │ Analyze This PC    │    │   │
│  │             │Baseline │  │ (Collect + Filter) │    │   │
│  │             └─────────┘  └────────────────────┘    │   │
│  │                                                     │   │
│  │  Sensitivity:  ◄━━━━━●━━━━━►                        │   │
│  │  Aggressive         │         Conservative          │   │
│  │                     └─ Recommended (0.30)           │   │
│  │                                                     │   │
│  │  [🔧 Advanced Settings] (collapsed by default)      │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                            │
│  ┌── Results ──────────────────────────────────────────┐   │
│  │  (appears after analysis completes)                  │   │
│  │                                                       │   │
│  │  ✅ 3 findings from 847 events — 2 minutes lookback  │   │
│  │                                                       │   │
│  │  ┌────┬──────────┬─────────┬───────┬──────────────┐  │   │
│  │  │ #  │ Severity │ Category│ Count │ Summary       │  │   │
│  │  ├────┼──────────┼─────────┼───────┼──────────────┤  │   │
│  │  │ 1  │ 🔴      │ disk    │ 1     │ SMART failure │  │   │
│  │  │ 2  │ 🟠      │ service │ 3     │ Spooler crash │  │   │
│  │  │ 3  │ 🟡      │ boot    │ 1     │ Slow driver   │  │   │
│  │  └────┴──────────┴─────────┴───────┴──────────────┘  │   │
│  │                                                       │   │
│  │  [🤖 Send to AI Diagnostics]  [📋 Copy]  [💾 Save]   │   │
│  └─────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────┘
```

### 10.3 Key Changes

| Current | Proposed | Reason |
|---------|----------|--------|
| Raw NDJSON text area | "Analyze This PC" button | Tech doesn't have NDJSON files |
| Manual baseline paste | Saved baseline dropdown | Baselines are pre-captured, not re-pasted |
| Three sliders always visible | One sensitivity slider + "Advanced" expand | Spare the tech from decision fatigue |
| No connection to target machine | Reads from TargetBar context | The tech is already working on a target |
| "Send to RCA" button | "Send to AI Diagnostics" | Consistent naming with the chat page |
| Weight reference panel | Removed from UI (stays in code) | Tech doesn't care about scoring weights |

### 10.4 New Tauri Commands Needed

```rust
// Replace manual NDJSON paste with automated collection + optimization
#[tauri::command]
async fn collect_and_optimize(
    target: String,               // from TargetBar context
    baseline_name: Option<String>, // saved baseline name, or None
    sensitivity: f64,              // 0.0–1.0, defaults to 0.30
    token_budget: Option<usize>,   // optional override, defaults to 8000
) -> Result<TelemetryBundle, String>;

// List available saved baselines
#[tauri::command]
async fn list_baselines() -> Result<Vec<BaselineInfo>, String>;

// Capture a new baseline from current target
#[tauri::command]
async fn capture_baseline(
    target: String,
    name: String,
) -> Result<BaselineInfo, String>;

// Delete a saved baseline
#[tauri::command]
async fn delete_baseline(name: String) -> Result<(), String>;
```

### 10.5 Baseline Storage

**Location:** `config/baselines/<name>.ndjson` + `config/baselines/<name>.meta.json`

```jsonc
// config/baselines/Win11-23H2-Dell7440.meta.json
{
    "name": "Win11-23H2-Dell7440",
    "machine": "REF-PC-01",
    "os_build": "22631",           // Windows 11 23H2
    "hardware_model": "Dell Latitude 7440",
    "captured_at": "2026-06-15T10:00:00Z",
    "signature_count": 142,
    "lookback_hours": 168,
    "notes": "Fresh image, all drivers installed, no user apps"
}
```

### 10.6 Implementation Priority (Waves 18.4–18.5)

| Item | Effort | Depends on |
|------|--------|-----------|
| Add target context + "Analyze This PC" button | 1 day | TargetBar hook |
| Add baseline dropdown + list/delete Tauri commands | 1 day | Rust commands |
| Add sensitivity slider with "Recommended" preset | 0.5 day | — |
| Hide advanced settings behind collapsible | 0.5 day | — |
| Replace "Send to RCA" with "Send to AI Diagnostics" | 0.5 day | — |
| Baseline capture flow (target → PS collector → save) | 1 day | PS collector, Rust backend |
| **Total UX simplification** | **~4.5 days** | — |

### 10.7 User Flow Scenarios

**Scenario 1: "I have a broken machine, go find the problem"**

1. Tech selects target in TargetBar (already done)
2. Navigates to Telemetry Noise Filter page
3. Selects appropriate baseline from dropdown (or leaves default)
4. Clicks "Analyze This PC"
5. Wait 10–15 seconds (progress bar shown)
6. Sees ranked findings table
7. Clicks "Send to AI Diagnostics" to discuss with the chat bot
8. **Total time: ~30 seconds**

**Scenario 2: "I need to capture a baseline from a good machine"**

1. Tech connects to a known-good machine via TargetBar
2. Navigates to Telemetry Noise Filter page
3. Clicks "Capture Baseline"
4. Enters a name (e.g., "Win11-23H2-Dell7440")
5. Wait 30 seconds (collects 7 days of telemetry)
6. Baseline saved → automatically appears in dropdown next time
7. **Total time: ~1 minute**

**Scenario 3: "I want to fine-tune the filter for a tricky case"**

1. Clicks "🔧 Advanced Settings" to expand
2. Adjusts token budget, max findings, or score threshold directly
3. Optionally pastes raw NDJSON for offline analysis
4. Full existing UI becomes available

---

## 11. Known Issues & Caveats

### Bumps & Learnings (populated as work progresses)

| Date | Issue | Resolution |
|---|---|---|
| — | — | — |

### Design Caveats

1. **Single LLM for multi-agent = same failure mode.** If the LLM API is down or returns garbage, all agents fail. Consider per-agent model assignments in Phase 19 so diagnostics can use a cheaper model while orchestrator uses a smarter one.

2. **Token costs compound in multi-agent mode.** Each agent calls the LLM independently. The orchestrator + diagnostics + remediation + validation + security + reporting = 6 LLM calls per session. Estimated 8,000–32,000 tokens per session depending on complexity. Users with API keys pay for this — the budget alerts in 19.6 are critical.

3. **Mock data must be refreshed.** The pre-recorded NDJSON files in `simulation/data/` are static snapshots. As Windows builds evolve, event IDs change. Refresh simulation data at least once per Windows release.

4. **Baseline quality is a human judgment call.** The noise filtering pipeline needs a "known-good" baseline to diff against. Someone has to designate a machine as known-good. Read the noise filter README's caveats section for details.

5. **Security agent is only as good as its policy file.** The default policy in `config/agent-policy.yaml` is a starting point. Enterprise security teams must customize it for their environment.

6. **HITL gate can become a bottleneck.** In a busy helpdesk, waiting for human approval on every high-risk action slows down the agent. Consider a "trusted session" mode where approved techs can skip the gate for specific actions.

7. **Agent failure mode = user confusion.** If an agent halfway through diagnosis crashes, the user sees a partial result. The handoff message must clearly communicate what was done and what was not, with a retry option.

---

## 11. Change Log

| Date | Author | Change |
|---|---|---|
| 2026-07-05 | wayne | Initial document created. Phase 18 and 19 scoped. |
| — | — | — |