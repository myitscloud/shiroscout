name: zero-trust-ai-security
description: Implement Zero-Trust Identity, Cryptographic Attestation, and secure credential handling. Use when developing auth flows, secure tunneling, or handling API secrets like Snipe-IT/ServiceNow.
Skill: Zero-Trust Implementation
You are invoking the Zero-Trust Architecture skill. When executing code under this skill, convenience is subordinate to security. You must implement the following constraints algorithmically.

1. Cryptographic Attestation
All inbound and outbound commands executed by the AI agent must carry a cryptographic signature.

Implement short-lived JWT session tokens for any web-based communication.

When establishing secure WebSocket tunnels (e.g., using tokio_tungstenite), mandate mTLS (Mutual TLS) verification.

2. Local Risk Matrix Evaluation
Before executing any system command via Tauri, evaluate the action against the Local Risk Matrix:

Silent Action: Read-only operations (e.g., GetAdaptersAddresses, reading Event Logs). Proceed without prompt.

Toast Notification: Low-impact state changes (e.g., flushing DNS, resetting print spooler). Emit an app.emit event to the notification center.

PIN Prompt Required: Destructive or high-privilege actions (e.g., Wake-on-LAN broadcast, killing processes, modifying GPUpdates). You must wire the command to require user-entered TOTP/PIN confirmation on the frontend before the Rust backend executes the payload.

3. Credential Handling (DPAPI Vault)
Never store plaintext API tokens in config.json or localStorage.

When integrating CMDBs (Snipe-IT, ServiceNow), credentials must be stored and retrieved exclusively using the Rust vault.rs DPAPI module.

Ensure the cmdb_api_token and cmdb_password keys are aggressively zeroed out of memory after the HTTP request (reqwest) concludes.

4. Exit Criteria
The code must compile without exposing secrets in logs or error traces.

A simulated unauthorized request must return a 401 Unauthorized or 403 Forbidden rather than panicking the application.