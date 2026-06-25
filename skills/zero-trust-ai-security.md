# Skill: Zero-Trust AI Identity & Cryptographic Attestation

**Domain**: Cyber Security, Remote Systems Orchestration, Multi-Agent Swarms
**Category**: Security Architecture / Access Control
**Triggers**: "remote control security", "how is this secure", "AI identity", "command signing", "mTLS", "JIT token", "Kasm sandbox", "audit trail", "verification code", "TOTP"

---

## 1. Purpose

To define and govern the Zero-Trust Security Framework for AI-driven remote diagnostic and remediation operations within ShiroScout. Since autonomous AI agents possess the authority to construct and execute PowerShell or Win32 API operations on client endpoints, they must be cryptographically sandboxed and verified with the highest level of rigor.

---

## 2. Core Security Pillars

### 2.1 Non-Repudiation & Agent Identity (The "Agent ID")
AI agents must not use shared credentials or a global, static API key. Each specialized agent in ShiroScout's swarm gets a distinct cryptographic identity:
1.  **Digital Agent Certificates**: Every agent in the swarm (e.g., Triage, Executioner) is issued an ephemeral X.509 Digital Certificate or a secure KMS-managed Service Account Managed Identity.
2.  **Payload Signing**: When an executioner agent generates a PowerShell script block, it must cryptographically sign the payload using its private key before transmission.
3.  **Local Signature Verification**: ShiroScout's local Rust backend holds the public keys of all authorized swarm agents. Before executing any script, it cryptographically validates the signature. Unsigned or mismatching payloads are dropped instantly.

### 2.2 Just-In-Time (JIT) Tokens & Stream Isolation
Persistent access to endpoints is prohibited. Connections are governed via a Just-In-Time (JIT) credentialing and isolation pipeline:

```
 [AI Orchestrator] ---> (Requests Session Token) ---> [HashiCorp Vault / KMS]
                                                               |
                                                  (Issues Short-Lived JWT)
                                                               v
 [ShiroScout Client] <--- (Validates JWT Token) <--- [Kasm Stream Channel]
```

1.  **Mutual TLS (mTLS)**: Local ShiroScout clients and the orchestration gateway perform a mutual handshake before opening the bi-directional WebSocket connection.
2.  **Short-Lived JWTs**: The gateway issues single-use JSON Web Tokens (JWTs) bound to specific session IDs with a strict Time-To-Live (TTL, e.g., 15 minutes).
3.  **Kasm Container Sandboxing**: The remote orchestration container hosting the AI swarm must be network-isolated, with outbound access restricted solely to the hardened LLM gateway and the ShiroScout client tunnel.
4.  **TOTP Handshake / User-PIN Verification**: Before executing deep operating system modifications, the AI is required to present a time-based validation PIN (TOTP) to the user's screen via Tauri, forcing explicit user presence.

### 2.3 Dual-Key Authorization & Local Risk Matrix
Local execution in Rust is governed by a deterministic risk matrix checked against the metal, enforcing an immutable wall where the AI never receives a raw remote command prompt:

| Risk Level | Actions | Security Requirement |
|------------|---------|----------------------|
| **🟢 Low Risk** | Clear temp folders, read registry keys, query event logs | Fully Autonomous Execution (Logged Silently) |
| **🟡 Medium Risk** | Restart services, flush DNS, modify user AppData | User Notification (UI Toast in ShiroScout) |
| **🔴 High Risk** | Alter registry HKLM, write boot configuration, execute JIT scripts | Dual-Key Approval Required (User clicks "Allow" or inputs PIN) |

### 2.4 Immutable WORM Audit Logging
To secure absolute compliance (NIST 800-53, SOC2, HIPAA), all AI-driven actions are logged deterministically using a write-once-read-many (WORM) pattern:
*   **Cryptographic Command Streams**: ShiroScout streams a SHA-256 cryptographic hash of every executed payload directly to an external SIEM or hardened log server.
*   **The Intent JSON Structure**: Every payload must include structured metadata explaining the "Why" behind the action to allow seamless post-incident reviews:

```json
{
  "agent_id": "agent_l2_triage_04",
  "session_id": "sess_2026_98431",
  "intent_rationale": "High memory consumption detected in WmiPrvSE.exe. Restarting service to clear buffer leak.",
  "payload_signature": "MEQCID...[Cryptographic Signature]...",
  "script_block": "Stop-Service -Name 'Winmgmt' -Force; Start-Service -Name 'Winmgmt'"
}
```

---

## 3. Rust Outbound Support Tunneling Boilerplate

This reference code implements the secure outbound WebSocket support stream in Rust. It establishes the tunnel, handles the user-PIN verification handshake, and safely processes incoming execution requests from the AI cluster without exposing raw shell access.

```rust
use serde::{Deserialize, Serialize};
use tokio::net::TcpStream;
use tokio_tungstenite::{connect_async, tungstenite::protocol::Message, MaybeTlsStream, WebSocketStream};
use futures_util::{StreamExt, SinkExt};

#[derive(Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AiCommand {
    pub session_id: String,
    pub verification_code: String,
    pub action: String,             // e.g., "RUN_PLAYBOOK", "TERMINATE", "EXECUTE_RAW"
    pub target_payload: String,     // Playbook ID or compiled script
}

#[derive(Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ClientResponse {
    pub session_id: String,
    pub status: String,
    pub stdout: String,
    pub stderr: String,
}

/// Connects to the cloud gateway, validates the handshaking PIN, and processes incoming L1/L2 swarm instructions.
pub async fn initialize_remote_support_stream(
    server_url: &str, 
    session_token: &str, 
    user_entered_pin: &str
) -> Result<(), Box<dyn std::error::Error>> {
    
    // Connect to the secure outbound websocket tunnel (bypasses inbound firewall rules)
    let url = format!("wss://{}/v1/support/stream?token={}", server_url, session_token);
    let (mut ws_stream, _) = connect_async(url).await?;
    println!("Successfully tunneled to AI Orchestrator.");

    // Send initial handshake validation containing user verification PIN
    let handshake = serde_json::to_string(&AiCommand {
        session_id: session_token.to_string(),
        verification_code: user_entered_pin.to_string(),
        action: "VALIDATE_HANDSHAKE".to_string(),
        target_payload: "".to_string(),
    })?;
    
    ws_stream.send(Message::Text(handshake)).await?;

    // Process incoming structured execution requests
    while let Some(msg) = ws_stream.next().await {
        match msg {
            Ok(Message::Text(text)) => {
                let command: AiCommand = serde_json::from_str(&text)?;
                
                match command.action.as_str() {
                    "RUN_PLAYBOOK" => {
                        // Call our local, safe ShiroScout Playbook Engine
                        let output = execute_runbook(&command.target_payload).await;
                        
                        let response = ClientResponse {
                            session_id: command.session_id,
                            status: "COMPLETED".to_string(),
                            stdout: output.stdout,
                            stderr: output.stderr,
                        };
                        ws_stream.send(Message::Text(serde_json::to_string(&response)?)).await?;
                    },
                    "TERMINATE" => {
                        println!("AI Swarm gracefully closed support stream.");
                        break;
                    },
                    _ => println!("Unknown action requested by AI Agent."),
                }
            },
            Ok(Message::Close(_)) => break,
            Err(e) => return Err(Box::new(e)),
            _ => {}
        }
    }
    Ok(())
}

async fn execute_runbook(playbook_id: &str) -> ClientResponse {
    // Integration hook to standard playbook.rs runner
    ClientResponse {
        session_id: playbook_id.to_string(),
        status: "SUCCESS".to_string(),
        stdout: format!("Successfully ran playbook: {}", playbook_id),
        stderr: "".to_string(),
    }
}
```
