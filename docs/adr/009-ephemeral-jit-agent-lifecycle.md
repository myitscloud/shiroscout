# 009: Ephemeral JIT Agent Lifecycle with TTL

**Status:** Accepted  
**Date:** 2026-07-27

## Context

Remote control AI agents perform autonomous diagnostics and remediation. If agents run indefinitely, they consume resources, may act on stale context, and pose a security risk if a session is abandoned.

## Decision

Agents are ephemeral — created Just-In-Time (JIT) when the user clicks "GET REMOTE SUPPORT" and terminated automatically after a Time-To-Live (TTL) period. The lifecycle is managed by `agent_orchestrator.rs`:

```
spawn → active → handoff → terminate
         │          │
         │          └── TTL countdown expires → force kill
         │
         └── user cancels → terminate
```

- Each agent has a configurable TTL (stored in the YAML role file, e.g., `ttl_seconds: 300`)
- A background TTL watcher (`ttl_watcher.rs`) checks expiry on heartbeat intervals
- Expired agents are force-killed and their resources zeroized
- The `device_identity.rs` Ed25519 keypair is zeroized on `end_session`

## Consequences

- **Positive:** No resource leaks — agents cannot outlive their TTL.
- **Positive:** Security — abandoned sessions self-terminate with credential zeroization.
- **Positive:** Predictable resource usage — agent count is bounded by TTL/overlap.
- **Negative:** Long-running diagnostics may be interrupted if TTL is too short (mitigated by configurable TTL).
- **Negative:** Background watcher adds complexity (mitigated by tokio::spawn).

## Compliance

Verify:
- Every `spawn_agent` call must include a `ttl_seconds` parameter
- `ttl_watcher.rs` is running and checking expired agents
- `end_session` or `terminate_agent` zeroizes the device identity signing key
