---
name: zero-trust-implementation
description: Implementation procedure for Zero-Trust identity, cryptographic attestation, the local action risk matrix, and secure credential handling in ShiroScout. Invoke when building auth flows, the remote-control network path, secure tunneling, or any handling of CMDB/API secrets (Snipe-IT, ServiceNow). Convenience is subordinate to security.
---

# Skill: Zero-Trust Implementation

You are invoking the Zero-Trust skill. When writing code under it, **convenience is subordinate to security**. Implement the following constraints algorithmically. This skill is the *implementation* counterpart to `netsec-agent`, which *audits*; the two must agree.

## 0. Know Which Boundary You Are On (read first)

ShiroScout has **two distinct trust boundaries**, and the controls differ:

| Boundary | What it is | Controls |
|----------|-----------|----------|
| **Local Tauri IPC** | React frontend ↔ Rust backend, in-process on one machine | **No** JWT, CSRF, or mTLS — this is a native bridge, not HTTP. Security here = input validation, the Local Risk Matrix (below), and `Result<T, String>` error propagation. |
| **Remote-control network path** | ShiroScout ↔ a remote target / relay (the agentic remote-control mode), and ↔ external HTTP services (CMDB, LLM providers) | **Yes** — short-lived tokens, mTLS, transport encryption, and signing all apply here. |

Do **not** bolt JWT/mTLS onto local IPC, and do **not** ship a remote/network path without them. Everything below is scoped explicitly to one boundary or the other.

## 1. Cryptographic Attestation — *remote/network boundary only*

For the agentic remote-control path and any web-based communication:

- All inbound and outbound commands the AI agent executes **across the network** must carry a verifiable signature, so a target can prove a command originated from an authorized ShiroScout session.
- Implement **short-lived** session tokens (JWT or equivalent) for web-based communication; keep TTL tight and refresh rather than issuing long-lived tokens.
- When establishing secure WebSocket tunnels (e.g., `tokio-tungstenite`), mandate **mTLS** (mutual TLS) verification on both ends.
- For Windows remoting, use WinRM over **HTTPS (port 5986, `-UseSSL`)** — never plaintext 5985 — consistent with `powershell-agent` and `netsec-agent`.

These controls are **out of scope for local IPC** — adding them there is wasted complexity, not defense in depth.

## 2. Local Risk Matrix Evaluation — *local boundary*

Before executing **any** system action via Tauri, classify it against the Local Risk Matrix. This is the **same shared model** that `ai-llm-agent`'s approval workflow enforces — keep the two identical so the AI pipeline and direct user actions agree on what is dangerous.

| Tier | Examples | Behavior |
|------|----------|----------|
| **Silent** | Read-only inventory: adapter/IP enumeration, reading Event Logs, `Get-CimInstance` queries | Proceed without prompt. |
| **Toast** | Low-impact, reversible state changes: flush DNS, reset print spooler | Proceed, then emit an `app.emit` event to the notification center so the action is visible. |
| **PIN / TOTP** | Destructive or high-privilege: killing processes, Wake-on-LAN broadcast, modifying GPO/registry, anything on a **remote** machine | The frontend must collect a user-entered PIN/TOTP **before** the Rust backend executes the payload. No confirmation → no execution. |

The Rust command must verify the tier server-side; never rely on the frontend alone to gate a destructive action.

## 3. Credential Handling — *keyring, not plaintext, not a bespoke vault*

- **Never** store plaintext API tokens in `config.json`, `.env`, `localStorage`, or logs.
- Store and retrieve all secrets (CMDB tokens for Snipe-IT/ServiceNow, LLM provider keys) **exclusively through the `keyring` crate**, which is backed by **Windows Credential Manager (DPAPI)**. This is the single canonical credential mechanism across the whole project — do not introduce a separate `vault.rs`/DPAPI module; `keyring` already provides DPAPI-backed storage.
- Hold secrets in memory only as long as the request needs them. After the `reqwest` call concludes, drop/zero the `cmdb_api_token` / `cmdb_password` values (use a zeroizing wrapper) so they don't linger in process memory.

## 4. Exit Criteria

The implementation is acceptable only when:

1. The code compiles **without** exposing secrets in logs, panics, or error traces.
2. A simulated unauthorized request on the **network boundary** returns `401 Unauthorized` or `403 Forbidden` — never a panic that crashes the app.
3. A destructive local action with **no** valid PIN/TOTP is refused before any system change occurs.
4. No plaintext secret is reachable on disk; `netsec-agent`'s grep sweep for hardcoded credentials comes back clean.
