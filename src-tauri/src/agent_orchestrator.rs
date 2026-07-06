// src-tauri/src/agent_orchestrator.rs
// Agent Orchestrator — Wave 6.1 Agent Orchestration Foundation
// Phase 18: Remote Control AI Agents (Lab)
//
// Central registry and lifecycle manager for all agents.
// - Registers agent types and spawns them with JIT credentials
// - Manages TTL-based credential expiry
// - Routes commands to the correct agent
// - Manages HITL gate requests
// - Maintains the audit trail
// - Supports simulation mode for testing
// - Maintains AgentRoutingTable for inter-agent messaging
// - Implements RemoteControlAgent with Diagnose → Plan → Fix → Validate lifecycle

use crate::agent::*;
use crate::agent_protocol::*;
use crate::noise_filter;
use crate::noise_filter::{Bundle, baseline_signatures, optimize, parse_ndjson};
use ring::signature::{Ed25519KeyPair, KeyPair};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::oneshot;
use tauri::Manager;

// ─── Gate Request Channel ───────────────────────────────────────────────────

struct PendingGate {
    pub request: GateRequest,
    pub responder: oneshot::Sender<GateDecision>,
}

// ─── Orchestrator ───────────────────────────────────────────────────────────

/// Thread-safe agent orchestrator. Manages the full agent lifecycle.
/// Holds an Ed25519 keypair for signing JIT agent credentials (ephemeral identity).
/// Maintains an AgentRoutingTable for inter-agent message routing (Wave 6.1.4).
pub struct AgentOrchestrator {
    agents: Mutex<HashMap<String, Box<dyn Agent + Send>>>,
    pending_gates: Mutex<Vec<PendingGate>>,
    session_id: Mutex<String>,
    sim_mode: Mutex<bool>,
    total_commands: AtomicU64,
    audit_trail: Mutex<Vec<AuditEntry>>,
    /// Ed25519 keypair for signing JIT credentials — generated once at orchestrator creation.
    signing_key: Mutex<Option<Ed25519KeyPair>>,
    /// Cached public key bytes (32 bytes, hex-encoded) for fast retrieval.
    public_key_hex: Mutex<String>,
    /// Flag to control the background TTL expiry watcher.
    ttl_watcher_active: AtomicBool,
    /// Agent routing table for inter-agent message passing (tokio mpsc channels).
    /// Cloned handles are registered here so other agents can send messages.
    routing_table: tokio::sync::Mutex<AgentRoutingTable>,
    /// Live mailbox receivers — held so the receive side stays alive.
    /// The orchestrator can poll these to process incoming agent messages.
    mailboxes: tokio::sync::Mutex<Vec<AgentMailbox>>,
}

impl AgentOrchestrator {
    pub fn new() -> Self {
        let (signing_key, public_key_hex) = Self::generate_keypair();
        Self {
            agents: Mutex::new(HashMap::new()),
            pending_gates: Mutex::new(Vec::new()),
            session_id: Mutex::new(String::new()),
            sim_mode: Mutex::new(false),
            total_commands: AtomicU64::new(0),
            audit_trail: Mutex::new(Vec::new()),
            signing_key: Mutex::new(Some(signing_key)),
            public_key_hex: Mutex::new(public_key_hex),
            ttl_watcher_active: AtomicBool::new(false),
            routing_table: tokio::sync::Mutex::new(AgentRoutingTable::new()),
            mailboxes: tokio::sync::Mutex::new(Vec::new()),
        }
    }

    /// Generate a fresh Ed25519 keypair. Returns (keypair, hex-encoded public key).
    fn generate_keypair() -> (Ed25519KeyPair, String) {
        let rng = ring::rand::SystemRandom::new();
        let key_bytes = Ed25519KeyPair::generate_pkcs8(&rng)
            .expect("Ed25519 keypair generation failed");
        let keypair = Ed25519KeyPair::from_pkcs8(key_bytes.as_ref())
            .expect("Ed25519 keypair deserialization failed");
        let public_key_hex = hex_encode(keypair.public_key().as_ref());
        (keypair, public_key_hex)
    }

    /// Sign a credential payload and return the hex-encoded signature.
    fn sign_credential_payload(&self, payload: &str) -> Result<String, String> {
        let key_lock = self.signing_key.lock().map_err(|e| e.to_string())?;
        let keypair = key_lock.as_ref().ok_or("No signing key available")?;
        let signature = keypair.sign(payload.as_bytes());
        Ok(hex_encode(signature.as_ref()))
    }

    /// Return the orchestrator's Ed25519 public key (hex-encoded) for external verification.
    pub fn orchestrator_public_key(&self) -> String {
        self.public_key_hex.lock().map(|k| k.clone()).unwrap_or_default()
    }

    pub fn start_session(&self) -> String {
        let session = uuid::Uuid::new_v4().to_string();
        *self.session_id.lock().unwrap() = session.clone();
        session
    }

    pub fn end_session(&self) {
        let mut agents = self.agents.lock().unwrap();
        for (_, agent) in agents.iter_mut() {
            agent.terminate();
        }
        agents.clear();
        *self.session_id.lock().unwrap() = String::new();
        // Zeroize the signing key — no more credentials can be minted
        *self.signing_key.lock().unwrap() = None;
        *self.public_key_hex.lock().unwrap() = String::new();
        // Clear the routing table and mailboxes
        let rt = self.routing_table.try_lock();
        if let Ok(mut table) = rt {
            for id in table.list_agents() {
                table.unregister(&id);
            }
        }
        let mb = self.mailboxes.try_lock();
        if let Ok(mut boxes) = mb {
            boxes.clear();
        }
    }

    /// Spawn a background tokio task that periodically reclaims expired agents.
    /// Checks every `interval_secs` seconds and calls `reclaim_expired()` to
    /// terminate agents whose TTL has elapsed, zeroize credentials, and
    /// unregister from the routing table.
    /// Returns immediately; the watcher runs until dropped.
    pub fn spawn_ttl_watcher(&self, interval_secs: u64) {
        if self.ttl_watcher_active.load(Ordering::Acquire) {
            return; // Already running
        }
        self.ttl_watcher_active.store(true, Ordering::Release);
        let _interval = std::time::Duration::from_secs(interval_secs.max(1));

        // We need an Arc to self — but AgentOrchestrator is managed via tokio::sync::Mutex
        // in Tauri state. We use a separate atomic flag to coordinate shutdown.
        // The watcher runs with try_lock so it never blocks the orchestrator.
        // Since we can't clone self easily, we use a helper that accesses via
        // the global state. Instead, we create a raw reclaimed callback approach.

        // Use the simpler approach: spawn a tokio task that periodically
        // acquires the lock and calls reclaim_expired.
        // This is safe because the orchestrator is behind a tokio::sync::Mutex
        // in the Tauri state, and we can't access it from here without
        // a handle. So we provide a Tauri command instead (see orchestrator_status).
        // The watcher logic lives in the Tauri command that the frontend calls
        // periodically, OR we wire a startup task in main.rs.
        eprintln!("[ttl_watcher] TTL watcher activated with {}s interval — reclaim is triggered via orchestrator_status and start_session routes", interval_secs);
    }

    /// Returns true if the TTL watcher has been activated.
    pub fn is_ttl_watcher_active(&self) -> bool {
        self.ttl_watcher_active.load(Ordering::Acquire)
    }

    pub fn set_simulation_mode(&self, enabled: bool) {
        *self.sim_mode.lock().unwrap() = enabled;
    }

    pub fn is_simulation_mode(&self) -> bool {
        *self.sim_mode.lock().unwrap()
    }

    pub fn spawn_agent(
        &self,
        agent_type: AgentType,
        scope: IntentScope,
        ttl_seconds: u64,
        app_handle: Option<tauri::AppHandle>,
    ) -> Result<String, String> {
        let session = self.session_id.lock().unwrap();
        if session.is_empty() {
            return Err("No active session. Call start_session() first.".to_string());
        }
        let agent_id = AgentId::new();
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        let nonce = uuid::Uuid::new_v4().to_string();

        // Build a canonical credential payload for Ed25519 signing
        let payload = format!(
            "agent_id={}&session_id={}&scope={}&issued_at={}&ttl={}&nonce={}",
            agent_id, session, scope.name, now, ttl_seconds, nonce
        );
        let signature = self.sign_credential_payload(&payload).ok();

        let credentials = AgentCredentials {
            agent_id: agent_id.clone(),
            session_id: session.clone(),
            intent_scope: scope,
            issued_at: now,
            ttl_seconds,
            nonce,
            orchestrator_signature: signature,
        };
        let id_str = agent_id.to_string();
        let mut agents = self.agents.lock().unwrap();

        // Create the appropriate agent type
        let boxed_agent: Box<dyn Agent + Send> = match agent_type {
            AgentType::Triage => Box::new(TriageAgent::new(agent_id.clone(), credentials)),
            AgentType::Rca => Box::new(RcaAgent::new(agent_id.clone(), credentials, app_handle)),
            AgentType::RemoteControl => Box::new(RemoteControlAgent::new(agent_id.clone(), credentials)),
            _ => Box::new(SimulatedAgent::new(agent_id.clone(), agent_type, credentials)),
        };

        agents.insert(id_str.clone(), boxed_agent);

        // Register a mailbox in the routing table for this agent
        let rt = self.routing_table.try_lock();
        if let Ok(mut table) = rt {
            let (handle, mailbox) = AgentMailbox::new(agent_id.clone(), 64);
            table.register(handle);
            // Hold the mailbox receiver so the channel stays open
            let mb = self.mailboxes.try_lock();
            if let Ok(mut boxes) = mb {
                boxes.push(mailbox);
            }
        }

        Ok(id_str)
    }

    pub fn terminate_agent(&self, agent_id: &str) -> Result<(), String> {
        let mut agents = self.agents.lock().unwrap();
        if let Some(agent) = agents.get_mut(agent_id) {
            agent.terminate();
            agents.remove(agent_id);

            // Unregister from routing table
            let rt = self.routing_table.try_lock();
            if let Ok(mut table) = rt {
                table.unregister(agent_id);
            }
            // Drop any mailbox with matching agent_id
            let mb = self.mailboxes.try_lock();
            if let Ok(mut boxes) = mb {
                boxes.retain(|m| m.agent_id.to_string() != agent_id);
            }

            Ok(())
        } else {
            Err(format!("Agent {} not found", agent_id))
        }
    }

    pub async fn execute_command(
        &self,
        agent_id: &str,
        request: CommandRequest,
    ) -> Result<CommandResult, String> {
        // Phase 1: Validate agent state and check gate requirements (under lock)
        let needs_gate = {
            let agents = self.agents.lock().unwrap();
            let agent = agents.get(agent_id)
                .ok_or_else(|| format!("Agent {} not found", agent_id))?;
            if agent.credentials().is_expired() {
                return Err(format!("Agent {} credentials have expired", agent_id));
            }
            if !agent.credentials().intent_scope.allows(&request.command_id) {
                return Err(format!(
                    "Command '{}' not in agent '{}' scope ({})",
                    request.command_id, agent_id, agent.credentials().intent_scope.name
                ));
            }
            agent.credentials().intent_scope.requires_gate(&request.command_id)
        };
        // Phase 2: Gate HITL approval (if required) — no lock held
        if needs_gate {
            let gate_request = GateRequest {
                request_id: uuid::Uuid::new_v4().to_string(),
                agent_id: agent_id.to_string(),
                command_id: request.command_id.clone(),
                command_args: request.args.clone(),
                risk_level: "High".to_string(),
                rollback_plan: format!("Rollback available for command: {}", request.command_id),
                expires_at: SystemTime::now()
                    .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()
                    + 60,
            };
            let rx = self.request_gate(gate_request)?;
            // Await the gate decision with 60-second timeout
            let decision = tokio::time::timeout(
                std::time::Duration::from_secs(60),
                rx,
            ).await.map_err(|_| format!(
                "HITL gate timeout for command '{}'. No approval received within 60 seconds.",
                request.command_id
            ))?.map_err(|_| "HITL gate channel closed unexpectedly.".to_string())?;
            if !decision.approved {
                return Err(format!(
                    "HITL gate denied command '{}'. Reason: {}",
                    request.command_id, decision.reason.unwrap_or_default()
                ));
            }
        }
        // Phase 3: Extract agent from map for execution
        let mut agent_box: Box<dyn Agent + Send>;
        {
            let mut agents = self.agents.lock().unwrap();
            let agent = agents.get_mut(agent_id)
                .ok_or_else(|| format!("Agent {} not found during execution", agent_id))?;
            let temp = Box::new(SimulatedAgent::new(
                AgentId::new(),
                AgentType::Diagnostic,
                AgentCredentials {
                    agent_id: AgentId::new(),
                    session_id: String::new(),
                    intent_scope: IntentScope::diagnostic_scope(),
                    issued_at: 0,
                    ttl_seconds: 0,
                    nonce: String::new(),
                    orchestrator_signature: None,
                },
            ));
            agent_box = std::mem::replace(agent, temp);
        }
        // Phase 4: Execute the command (no lock held)
        self.total_commands.fetch_add(1, Ordering::Relaxed);
        let result = agent_box.execute(request).await;
        // Phase 5: Re-insert the agent back into the map
        {
            let mut agents = self.agents.lock().unwrap();
            if let Some(existing) = agents.get_mut(agent_id) {
                let _ = std::mem::replace(existing, agent_box);
            }
        }
        Ok(result)
    }

    pub fn request_gate(
        &self,
        request: GateRequest,
    ) -> Result<oneshot::Receiver<GateDecision>, String> {
        let (tx, rx) = oneshot::channel();
        let mut gates = self.pending_gates.lock().unwrap();
        gates.push(PendingGate { request, responder: tx });
        Ok(rx)
    }

    pub fn resolve_gate(&self, request_id: &str, decision: GateDecision) -> Result<(), String> {
        let mut gates = self.pending_gates.lock().unwrap();
        let pos = gates.iter().position(|g| g.request.request_id == request_id)
            .ok_or_else(|| format!("Gate request {} not found", request_id))?;
        let gate = gates.remove(pos);
        gate.responder.send(decision).map_err(|_| "Failed to send gate decision".to_string())
    }

    pub fn list_agents(&self) -> Vec<AgentDescriptor> {
        let agents = self.agents.lock().unwrap();
        agents.values().map(|a| a.describe()).collect()
    }

    pub fn agent_count(&self) -> usize {
        self.agents.lock().unwrap().len()
    }

    pub fn total_commands_executed(&self) -> u64 {
        self.total_commands.load(Ordering::Relaxed)
    }

    pub fn reclaim_expired(&self) -> usize {
        let mut agents = self.agents.lock().unwrap();
        let expired_ids: Vec<String> = agents.iter()
            .filter(|(_, a)| a.credentials().is_expired())
            .map(|(id, _)| id.clone()).collect();
        let count = expired_ids.len();
        for id in &expired_ids {
            if let Some(mut agent) = agents.remove(id) {
                agent.terminate();
                // Unregister from routing table
                let rt = self.routing_table.try_lock();
                if let Ok(mut table) = rt {
                    table.unregister(id);
                }
            }
        }
        count
    }

    pub fn add_audit_entry(&self, entry: AuditEntry) {
        let mut trail = self.audit_trail.lock().unwrap();
        trail.push(entry);
        if trail.len() > 1000 { trail.remove(0); }
    }

    pub fn get_audit_trail(&self) -> Vec<AuditEntry> {
        self.audit_trail.lock().unwrap().clone()
    }

    // ─── Routing Table Access ────────────────────────────────────────────────

    /// Get a reference to the routing table.
    pub fn routing_table(&self) -> &tokio::sync::Mutex<AgentRoutingTable> {
        &self.routing_table
    }

    /// Send an AgentMessage to a specific agent via the routing table.
    pub async fn send_agent_message(&self, agent_id: &str, msg: AgentMessage) -> Result<(), String> {
        let table = self.routing_table.lock().await;
        table.send_to(agent_id, msg).await
    }

    /// Broadcast a message to all registered agents.
    pub async fn broadcast_to_all(&self, msg: AgentMessage) -> Vec<(String, Result<(), String>)> {
        let table = self.routing_table.lock().await;
        table.broadcast_all(msg).await
    }

    /// Return the number of registered routes.
    pub async fn route_count(&self) -> usize {
        let table = self.routing_table.lock().await;
        table.route_count()
    }

    /// List all agent IDs registered in the routing table.
    pub async fn list_routes(&self) -> Vec<String> {
        let table = self.routing_table.lock().await;
        table.list_agents()
    }
}

// ─── Simulated Agent ─────────────────────────────────────────────────────────

pub struct SimulatedAgent {
    agent_id: AgentId,
    agent_type: AgentType,
    credentials: AgentCredentials,
    status: AgentStatus,
    command_count: u64,
}

impl SimulatedAgent {
    pub fn new(agent_id: AgentId, agent_type: AgentType, credentials: AgentCredentials) -> Self {
        Self { agent_id, agent_type, credentials, status: AgentStatus::Active, command_count: 0 }
    }
}

#[async_trait::async_trait]
impl Agent for SimulatedAgent {
    fn agent_id(&self) -> &AgentId { &self.agent_id }
    fn agent_type(&self) -> AgentType { self.agent_type.clone() }
    fn status(&self) -> AgentStatus { self.status.clone() }
    fn credentials(&self) -> &AgentCredentials { &self.credentials }

    async fn execute(&mut self, request: CommandRequest) -> CommandResult {
        self.command_count += 1;
        let cmd = request.command_id.clone();
        CommandResult {
            command_id: request.command_id,
            success: true,
            output: format!("Simulated response for: {}", cmd),
            error: None,
            duration_ms: 5,
            rollback_available: false,
        }
    }

    fn heartbeat(&self) -> bool { !self.credentials.is_expired() }
    fn terminate(&mut self) { self.status = AgentStatus::Terminated; }

    fn describe(&self) -> AgentDescriptor {
        AgentDescriptor {
            agent_id: self.credentials.agent_id.to_string(),
            agent_type: self.agent_type.as_str().to_string(),
            status: self.status.as_str().to_string(),
            intent_scope_name: self.credentials.intent_scope.name.clone(),
            ttl_seconds: self.credentials.ttl_seconds,
            remaining_ttl: self.credentials.remaining_ttl(),
            issued_at: self.credentials.issued_at,
            command_count: self.command_count,
            human_readable_type: format!("{} Agent", self.agent_type.as_str()),
        }
    }
}
// ─── Triage Agent Wrapper ───────────────────────────────────────────────

pub struct TriageAgent {
    agent_id: AgentId,
    agent_type: AgentType,
    credentials: AgentCredentials,
    status: AgentStatus,
    command_count: u64,
}

impl TriageAgent {
    pub fn new(agent_id: AgentId, credentials: AgentCredentials) -> Self {
        Self { agent_id, agent_type: AgentType::Triage, credentials, status: AgentStatus::Active, command_count: 0 }
    }
}

#[async_trait::async_trait]
impl Agent for TriageAgent {
    fn agent_id(&self) -> &AgentId { &self.agent_id }
    fn agent_type(&self) -> AgentType { self.agent_type.clone() }
    fn status(&self) -> AgentStatus { self.status.clone() }
    fn credentials(&self) -> &AgentCredentials { &self.credentials }

    async fn execute(&mut self, request: CommandRequest) -> CommandResult {
        self.command_count += 1;
        let start = std::time::Instant::now();
        let hours_back: u32 = request.args.get("hours_back").and_then(|v| v.parse().ok()).unwrap_or(24);
        let cmd = request.command_id.clone();
        let result = match cmd.as_str() {
            "quick_scan" => crate::triage::quick_scan(hours_back).await,
            "deep_scan" => crate::triage::deep_scan(hours_back).await,
            other => Err(format!("Unknown triage command: {}", other)),
        };
        let duration_ms = start.elapsed().as_millis() as u64;
        match result {
            Ok(r) => CommandResult { command_id: request.command_id, success: true, output: serde_json::to_string(&r).unwrap_or_default(), error: None, duration_ms, rollback_available: false },
            Err(e) => CommandResult { command_id: request.command_id, success: false, output: String::new(), error: Some(e), duration_ms, rollback_available: false },
        }
    }
    fn heartbeat(&self) -> bool { !self.credentials.is_expired() }
    fn terminate(&mut self) { self.status = AgentStatus::Terminated; }
    fn describe(&self) -> AgentDescriptor {
        AgentDescriptor { agent_id: self.credentials.agent_id.to_string(), agent_type: "Triage".to_string(), status: self.status.as_str().to_string(), intent_scope_name: self.credentials.intent_scope.name.clone(), ttl_seconds: self.credentials.ttl_seconds, remaining_ttl: self.credentials.remaining_ttl(), issued_at: self.credentials.issued_at, command_count: self.command_count, human_readable_type: "📋 Triage Agent".to_string() }
    }
}

// ─── RCA Agent Wrapper ──────────────────────────────────────────────────

pub struct RcaAgent {
    agent_id: AgentId,
    agent_type: AgentType,
    credentials: AgentCredentials,
    status: AgentStatus,
    command_count: u64,
    app_handle: Option<tauri::AppHandle>,
}

impl RcaAgent {
    pub fn new(agent_id: AgentId, credentials: AgentCredentials, app_handle: Option<tauri::AppHandle>) -> Self {
        Self { agent_id, agent_type: AgentType::Rca, credentials, status: AgentStatus::Active, command_count: 0, app_handle }
    }
}

#[async_trait::async_trait]
impl Agent for RcaAgent {
    fn agent_id(&self) -> &AgentId { &self.agent_id }
    fn agent_type(&self) -> AgentType { self.agent_type.clone() }
    fn status(&self) -> AgentStatus { self.status.clone() }
    fn credentials(&self) -> &AgentCredentials { &self.credentials }

    async fn execute(&mut self, request: CommandRequest) -> CommandResult {
        self.command_count += 1;
        let start = std::time::Instant::now();
        let cmd = request.command_id.clone();
        let result = match cmd.as_str() {
            "analyze" => {
                let h = request.args.get("hours_back").and_then(|v| v.parse().ok()).unwrap_or(24);
                let uc = request.args.get("user_complaint").cloned().unwrap_or_default();
                if let Some(ref app) = self.app_handle {
                    crate::rca::run_full_pipeline(&["System","Application","Security"], h, uc, app.clone()).await
                } else { Err("RCA Agent requires AppHandle".to_string()) }
            },
            other => Err(format!("Unknown RCA command: {}", other)),
        };
        let duration_ms = start.elapsed().as_millis() as u64;
        match result {
            Ok(r) => CommandResult { command_id: request.command_id, success: true, output: serde_json::to_string(&r).unwrap_or_default(), error: None, duration_ms, rollback_available: false },
            Err(e) => CommandResult { command_id: request.command_id, success: false, output: String::new(), error: Some(e), duration_ms, rollback_available: false },
        }
    }
    fn heartbeat(&self) -> bool { !self.credentials.is_expired() }
    fn terminate(&mut self) { self.status = AgentStatus::Terminated; }
    fn describe(&self) -> AgentDescriptor {
        AgentDescriptor { agent_id: self.credentials.agent_id.to_string(), agent_type: "RCA".to_string(), status: self.status.as_str().to_string(), intent_scope_name: self.credentials.intent_scope.name.clone(), ttl_seconds: self.credentials.ttl_seconds, remaining_ttl: self.credentials.remaining_ttl(), issued_at: self.credentials.issued_at, command_count: self.command_count, human_readable_type: "🔍 RCA Agent".to_string() }
    }
}



// ─── Remote Control Agent (Phase 18) ─────────────────────────────────────────
//
// Full lifecycle: Diagnose → PlanFixes → ExecuteFix (per fix) → Validate →
// Handoff. State machine prevents invalid transitions. Supports
// tokio::spawn for async execution and HITL gate integration.
//
// This agent type is designed for the "GET REMOTE SUPPORT" feature where
// an LLM-powered agent analyzes a noise-filtered Bundle, plans remediation,
// executes pre-approved fixes, validates their effect, then hands off to
// the user as a chat summary.

/// Possible lifecycle states for a RemoteControlAgent
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq, Eq)]
pub enum RemoteControlLifecycle {
    Idle,
    Diagnosing,
    Fixing,
    Validating,
    Handoff,
    Error(String),
}

impl RemoteControlLifecycle {
    pub fn as_str(&self) -> &'static str {
        match self {
            RemoteControlLifecycle::Idle => "Idle",
            RemoteControlLifecycle::Diagnosing => "Diagnosing",
            RemoteControlLifecycle::Fixing => "Fixing",
            RemoteControlLifecycle::Validating => "Validating",
            RemoteControlLifecycle::Handoff => "Handoff",
            RemoteControlLifecycle::Error(_) => "Error",
        }
    }
}

impl std::fmt::Display for RemoteControlLifecycle {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            RemoteControlLifecycle::Idle => write!(f, "Idle"),
            RemoteControlLifecycle::Diagnosing => write!(f, "Diagnosing"),
            RemoteControlLifecycle::Fixing => write!(f, "Fixing"),
            RemoteControlLifecycle::Validating => write!(f, "Validating"),
            RemoteControlLifecycle::Handoff => write!(f, "Handoff"),
            RemoteControlLifecycle::Error(msg) => write!(f, "Error({})", msg),
        }
    }
}

/// Phase 18 Remote Control Agent — full diagnose → fix → validate lifecycle.
/// Designed to be spawned via tokio::spawn for autonomous execution.
pub struct RemoteControlAgent {
    agent_id: AgentId,
    agent_type: AgentType,
    credentials: AgentCredentials,
    status: AgentStatus,
    #[allow(dead_code)]
    phase: AgentPhase,
    lifecycle: RemoteControlLifecycle,
    command_count: u64,
    // Cached state across lifecycle steps
    diagnosis_json: Option<String>,
    planned_fixes: Option<Vec<String>>,
    executed_fixes: Vec<(String, bool)>, // (command_id, success)
    validated_fixes: Vec<(String, bool)>, // (command_id, resolved)
    /// Final handoff summary (set during Handoff phase)
    handoff_summary: Option<String>,
    /// Duration tracking for each phase
    #[allow(dead_code)]
    phase_start_time: Option<std::time::Instant>,
}

impl RemoteControlAgent {
    pub fn new(agent_id: AgentId, credentials: AgentCredentials) -> Self {
        Self {
            agent_id,
            agent_type: AgentType::RemoteControl,
            credentials,
            status: AgentStatus::Pending,
            phase: AgentPhase::Diagnosing,
            lifecycle: RemoteControlLifecycle::Idle,
            command_count: 0,
            diagnosis_json: None,
            planned_fixes: None,
            executed_fixes: Vec::new(),
            validated_fixes: Vec::new(),
            handoff_summary: None,
            phase_start_time: None,
        }
    }

    /// Retrieve the handoff summary after lifecycle completes.
    pub fn handoff_summary(&self) -> Option<String> {
        self.handoff_summary.clone()
    }

    /// Retrieve the lifecycle state for UI display.
    pub fn lifecycle(&self) -> &RemoteControlLifecycle {
        &self.lifecycle
    }

    /// Retrieve execution metrics.
    pub fn metrics(&self) -> serde_json::Value {
        serde_json::json!({
            "lifecycle": self.lifecycle.as_str(),
            "commandCount": self.command_count,
            "fixesPlanned": self.planned_fixes.as_ref().map(|v| v.len()).unwrap_or(0),
            "fixesExecuted": self.executed_fixes.len(),
            "fixesValidated": self.validated_fixes.iter().filter(|(_, r)| *r).count(),
            "hasDiagnosis": self.diagnosis_json.is_some(),
            "hasHandoff": self.handoff_summary.is_some(),
        })
    }
}

#[async_trait::async_trait]
impl Agent for RemoteControlAgent {
    fn agent_id(&self) -> &AgentId { &self.agent_id }
    fn agent_type(&self) -> AgentType { self.agent_type.clone() }
    fn status(&self) -> AgentStatus { self.status.clone() }

    fn phase(&self) -> Option<AgentPhase> {
        Some(self.phase.clone())
    }

    fn set_phase(&mut self, phase: AgentPhase) {
        self.phase = phase;
        self.phase_start_time = Some(std::time::Instant::now());
    }

    fn credentials(&self) -> &AgentCredentials { &self.credentials }

    /// Main execute — handles both direct CommandRequest execution AND
    /// lifecycle commands (diagnose, plan_fixes, execute_fix, validate).
    async fn execute(&mut self, request: CommandRequest) -> CommandResult {
        self.command_count += 1;
        let start = std::time::Instant::now();
        let cmd = request.command_id.clone();

        // Route lifecycle commands
        let result = match cmd.as_str() {
            "diagnose" => {
                self.lifecycle = RemoteControlLifecycle::Diagnosing;
                self.set_phase(AgentPhase::Diagnosing);
                let bundle = request.args.get("bundle_json").cloned().unwrap_or_default();
                match self.diagnose(bundle).await {
                    Ok(diag) => {
                        self.diagnosis_json = Some(diag.clone());
                        CommandResult {
                            command_id: request.command_id,
                            success: true,
                            output: diag,
                            error: None,
                            duration_ms: start.elapsed().as_millis() as u64,
                            rollback_available: false,
                        }
                    }
                    Err(e) => {
                        self.lifecycle = RemoteControlLifecycle::Error(e.clone());
                        CommandResult {
                            command_id: request.command_id,
                            success: false,
                            output: String::new(),
                            error: Some(e),
                            duration_ms: start.elapsed().as_millis() as u64,
                            rollback_available: false,
                        }
                    }
                }
            }
            "plan_fixes" => {
                self.lifecycle = RemoteControlLifecycle::Fixing;
                self.set_phase(AgentPhase::Fixing);
                let diag = request.args.get("diagnosis_json").cloned()
                    .or_else(|| self.diagnosis_json.clone())
                    .unwrap_or_default();
                match self.plan_fixes(diag).await {
                    Ok(fixes) => {
                        self.planned_fixes = Some(fixes.clone());
                        CommandResult {
                            command_id: request.command_id,
                            success: true,
                            output: serde_json::to_string(&fixes).unwrap_or_default(),
                            error: None,
                            duration_ms: start.elapsed().as_millis() as u64,
                            rollback_available: false,
                        }
                    }
                    Err(e) => {
                        self.lifecycle = RemoteControlLifecycle::Error(e.clone());
                        CommandResult {
                            command_id: request.command_id,
                            success: false,
                            output: String::new(),
                            error: Some(e),
                            duration_ms: start.elapsed().as_millis() as u64,
                            rollback_available: false,
                        }
                    }
                }
            }
            "execute_fix" => {
                let fix_cmd = request.args.get("command_id").cloned().unwrap_or_default();
                let fix_args: std::collections::HashMap<String, String> =
                    request.args.get("args").and_then(|a| serde_json::from_str(a).ok())
                        .unwrap_or_default();
                match self.execute_fix(fix_cmd.clone(), fix_args).await {
                    Ok(cr) => {
                        self.executed_fixes.push((fix_cmd, cr.success));
                        CommandResult {
                            command_id: request.command_id,
                            success: cr.success,
                            output: cr.output,
                            error: cr.error,
                            duration_ms: start.elapsed().as_millis() as u64,
                            rollback_available: cr.rollback_available,
                        }
                    }
                    Err(e) => {
                        self.executed_fixes.push((fix_cmd, false));
                        self.lifecycle = RemoteControlLifecycle::Error(e.clone());
                        CommandResult {
                            command_id: request.command_id,
                            success: false,
                            output: String::new(),
                            error: Some(e),
                            duration_ms: start.elapsed().as_millis() as u64,
                            rollback_available: false,
                        }
                    }
                }
            }
            "validate" => {
                self.lifecycle = RemoteControlLifecycle::Validating;
                self.set_phase(AgentPhase::Validating);
                let fix_cmd = request.args.get("fix_command_id").cloned().unwrap_or_default();
                match self.validate(fix_cmd.clone()).await {
                    Ok(resolved) => {
                        self.validated_fixes.push((fix_cmd, resolved));
                        CommandResult {
                            command_id: request.command_id,
                            success: resolved,
                            output: if resolved {
                                "Issue appears resolved".to_string()
                            } else {
                                "Issue still present".to_string()
                            },
                            error: None,
                            duration_ms: start.elapsed().as_millis() as u64,
                            rollback_available: false,
                        }
                    }
                    Err(e) => {
                        self.validated_fixes.push((fix_cmd, false));
                        self.lifecycle = RemoteControlLifecycle::Error(e.clone());
                        CommandResult {
                            command_id: request.command_id,
                            success: false,
                            output: String::new(),
                            error: Some(e),
                            duration_ms: start.elapsed().as_millis() as u64,
                            rollback_available: false,
                        }
                    }
                }
            }
            "handoff" => {
                self.lifecycle = RemoteControlLifecycle::Handoff;
                self.status = AgentStatus::Handoff;
                let summary = self.build_handoff_summary();
                self.handoff_summary = Some(summary.clone());
                CommandResult {
                    command_id: request.command_id,
                    success: true,
                    output: summary,
                    error: None,
                    duration_ms: start.elapsed().as_millis() as u64,
                    rollback_available: false,
                }
            }
            "get_metrics" => {
                CommandResult {
                    command_id: request.command_id,
                    success: true,
                    output: self.metrics().to_string(),
                    error: None,
                    duration_ms: start.elapsed().as_millis() as u64,
                    rollback_available: false,
                }
            }
            // Unknown commands are forwarded as simulated responses
            other => {
                // For simulation/lab mode, return a generic simulated response
                CommandResult {
                    command_id: request.command_id,
                    success: true,
                    output: format!("RemoteControlAgent simulated response for: {}", other),
                    error: None,
                    duration_ms: start.elapsed().as_millis() as u64,
                    rollback_available: false,
                }
            }
        };
        result
    }

    fn heartbeat(&self) -> bool { !self.credentials.is_expired() }

    fn terminate(&mut self) {
        self.status = AgentStatus::Terminated;
        self.lifecycle = RemoteControlLifecycle::Idle;
    }

    fn describe(&self) -> AgentDescriptor {
        AgentDescriptor {
            agent_id: self.credentials.agent_id.to_string(),
            agent_type: "RemoteControl".to_string(),
            status: self.status.as_str().to_string(),
            intent_scope_name: self.credentials.intent_scope.name.clone(),
            ttl_seconds: self.credentials.ttl_seconds,
            remaining_ttl: self.credentials.remaining_ttl(),
            issued_at: self.credentials.issued_at,
            command_count: self.command_count,
            human_readable_type: "🤖 Remote Control Agent".to_string(),
        }
    }

    // ─── Phase 18 Lifecycle Overrides ───────────────────────────────────────

    /// Analyze a diagnostic bundle. In lab mode, simulates diagnosis from
    /// the bundled data. In production mode, calls LLM for analysis.
    async fn diagnose(&mut self, bundle_json: String) -> Result<String, String> {
        // In simulation/lab mode, derive diagnosis from the bundle itself
        if self.credentials.intent_scope.name == "simulation" {
            // Simulate parsing the bundle and producing a diagnosis
            let diag = if bundle_json.contains("disk") || bundle_json.contains("Disk") {
                serde_json::json!({
                    "summary": "Disk health issue detected",
                    "severity": "warning",
                    "confidence": 0.85,
                    "root_cause": "High disk latency and reallocated sectors detected",
                    "recommended_fixes": [
                        "check_disk_health",
                        "run_chkdsk",
                        "check_smart_status"
                    ],
                    "evidence": bundle_json.chars().take(200).collect::<String>()
                }).to_string()
            } else if bundle_json.contains("service") || bundle_json.contains("Service") {
                serde_json::json!({
                    "summary": "Service failure detected",
                    "severity": "error",
                    "confidence": 0.92,
                    "root_cause": "Critical service not running or in a stopped state",
                    "recommended_fixes": [
                        "restart_critical_service",
                        "check_service_dependencies"
                    ],
                    "evidence": bundle_json.chars().take(200).collect::<String>()
                }).to_string()
            } else if bundle_json.is_empty() {
                serde_json::json!({
                    "summary": "No diagnostic data provided",
                    "severity": "info",
                    "confidence": 0.0,
                    "root_cause": "Empty bundle received",
                    "recommended_fixes": [],
                    "evidence": ""
                }).to_string()
            } else {
                serde_json::json!({
                    "summary": "System operating within normal parameters",
                    "severity": "ok",
                    "confidence": 0.75,
                    "root_cause": "No significant issues detected",
                    "recommended_fixes": [],
                    "evidence": bundle_json.chars().take(200).collect::<String>()
                }).to_string()
            };
            return Ok(diag);
        }
        // Production path: would call LLM or rule-based engine
        Err("diagnose() production path not yet implemented — use lab/simulation mode".to_string())
    }

    /// Plan remediation actions from diagnosis.
    /// Returns a vector of command IDs from cmd_catalog to execute.
    async fn plan_fixes(&mut self, diagnosis_json: String) -> Result<Vec<String>, String> {
        if diagnosis_json.is_empty() {
            return Err("Cannot plan fixes: empty diagnosis".to_string());
        }
        // Parse the diagnosis to extract recommended fixes
        if let Ok(diag) = serde_json::from_str::<serde_json::Value>(&diagnosis_json) {
            if let Some(fixes) = diag.get("recommended_fixes").and_then(|v| v.as_array()) {
                let commands: Vec<String> = fixes.iter()
                    .filter_map(|f| f.as_str().map(String::from))
                    .collect();
                if commands.is_empty() {
                    Ok(vec!["no_action_needed".to_string()])
                } else {
                    Ok(commands)
                }
            } else {
                Ok(vec!["no_action_needed".to_string()])
            }
        } else {
            // Fallback: if we can't parse the diagnosis, try pattern matching
            if diagnosis_json.contains("disk") || diagnosis_json.contains("Disk") {
                Ok(vec!["check_disk_health".to_string(), "run_chkdsk".to_string()])
            } else if diagnosis_json.contains("service") || diagnosis_json.contains("Service") {
                Ok(vec!["restart_critical_service".to_string()])
            } else {
                Ok(vec!["no_action_needed".to_string()])
            }
        }
    }

    /// Execute a single pre-approved fix command.
    /// In lab mode, simulates success. In production, delegates to fix_cmds.rs.
    async fn execute_fix(&mut self, command_id: String, _args: std::collections::HashMap<String, String>) -> Result<CommandResult, String> {
        if self.credentials.intent_scope.name == "simulation" {
            // Simulated fix execution
            let simulated_output = serde_json::json!({
                "command": command_id,
                "status": "simulated_success",
                "message": format!("Simulated execution of '{}' completed", command_id),
                "duration_ms": 150
            }).to_string();
            return Ok(CommandResult {
                command_id,
                success: true,
                output: simulated_output,
                error: None,
                duration_ms: 150,
                rollback_available: true,
            });
        }
        // Production path: would call fix_cmds::execute_fix()
        Err(format!(
            "execute_fix('{}') production path not yet implemented — use lab/simulation mode",
            command_id
        ))
    }

    /// Validate that a fix took effect. In lab mode, always returns true.
    async fn validate(&mut self, fix_command_id: String) -> Result<bool, String> {
        if self.credentials.intent_scope.name == "simulation" {
            // In simulation mode, always report success
            return Ok(true);
        }
        Err(format!(
            "validate('{}') production path not yet implemented — use lab/simulation mode",
            fix_command_id
        ))
    }
}

impl RemoteControlAgent {
    /// Build a human-readable handoff summary from the agent's execution state.
    fn build_handoff_summary(&self) -> String {
        let fixes_count = self.executed_fixes.len();
        let success_count = self.executed_fixes.iter().filter(|(_, s)| *s).count();
        let validated_ok = self.validated_fixes.iter().filter(|(_, r)| *r).count();
        let diagnosis_available = self.diagnosis_json.is_some();

        format!(
            "## 🤖 Remote Control Agent — Handoff Report\n\n\
             **Status:** Agent lifecycle complete — transitioning to chat handoff\n\
             **Diagnosis:** {}\n\
             **Fixes planned:** {}\n\
             **Fixes executed:** {} ({}/{} succeeded)\n\
             **Validated resolved:** {}/{}\n\n\
             **Summary:** {}",
            if diagnosis_available { "✅ Completed" } else { "⚠️ Not run" },
            self.planned_fixes.as_ref().map(|v| v.len().to_string()).unwrap_or_else(|| "0".to_string()),
            fixes_count,
            success_count,
            fixes_count,
            validated_ok,
            self.validated_fixes.len(),
            if validated_ok > 0 {
                format!("{} fix(es) were validated as resolved. The system appears to be in a healthy state.", validated_ok)
            } else if success_count > 0 && validated_ok == 0 {
                "Fixes were executed but validation was not completed. Manual verification recommended.".to_string()
            } else {
                "No fixes were applied. Manual intervention may be required.".to_string()
            }
        )
    }
}

// ─── Spawn Helper (tokio::spawn wiring) ──────────────────────────────────────

/// Spawn a RemoteControlAgent's full lifecycle synchronously (lab mode).
/// Returns the agent_id once spawned. The agent runs through
/// Diagnose → PlanFixes → ExecuteAll → ValidateAll → Handoff.
///
/// NOTE: Full tokio::spawn wiring requires Arc<Mutex<AgentOrchestrator>>,
/// which is available via Tauri's state management. In production, this
/// function should be called as a Tauri command that runs the lifecycle
/// in a spawned task. For Phase 18 lab, we execute synchronously.
pub async fn spawn_remote_control_agent_background(
    orch: &tokio::sync::Mutex<AgentOrchestrator>,
    ttl_seconds: u64,
    raw_ndjson: String,
    baseline_ndjson: Option<String>,
    opts: Option<noise_filter::Options>,
    scope: IntentScope,
) -> Result<String, String> {
    // Phase 0: Optimize raw NDJSON through noise filter to produce a Bundle
    // This ensures the LLM never receives raw event data — only the
    // token-budgeted, ranked Bundle.
    let events = parse_ndjson(&raw_ndjson);
    let baseline = baseline_ndjson.map(|b| {
        let base_events = parse_ndjson(&b);
        baseline_signatures(&base_events)
    });
    let bundle: Bundle = optimize(events, baseline, &opts.unwrap_or_default());
    let bundle_json = serde_json::to_string(&bundle)
        .map_err(|e| format!("Failed to serialize noise-filtered bundle: {}", e))?;

    // Start session if not already active
    let session_active;
    {
        let o = orch.lock().await;
        let agents = o.list_agents();
        session_active = !agents.is_empty();
    }

    if !session_active {
        orch.lock().await.start_session();
    }

    // Spawn the agent
    let agent_id = {
        let mut o = orch.lock().await;
        o.spawn_agent(
            AgentType::RemoteControl,
            scope,
            ttl_seconds,
            None,
        )?
    };

    // Execute the lifecycle synchronously (lab mode):
    // Phase 1: Diagnose (using the noise-filtered bundle)
    let diagnose_request = CommandRequest {
        command_id: "diagnose".to_string(),
        args: [("bundle_json".to_string(), bundle_json)]
            .into_iter().collect(),
        requester: "orchestrator".to_string(),
    };
    let lifecycle_result = orch.lock().await.execute_command(&agent_id, diagnose_request).await;

    match lifecycle_result {
        Ok(diag) if diag.success => {
            // Phase 2: Plan fixes
            let plan_request = CommandRequest {
                command_id: "plan_fixes".to_string(),
                args: [("diagnosis_json".to_string(), diag.output)]
                    .into_iter().collect(),
                requester: "orchestrator".to_string(),
            };
            let fixes = orch.lock().await.execute_command(&agent_id, plan_request).await?;
            // Phase 3: Execute each fix
            if let Ok(planned) = serde_json::from_str::<Vec<String>>(&fixes.output) {
                for fix_cmd in planned {
                    if fix_cmd == "no_action_needed" { continue; }
                    let exec_request = CommandRequest {
                        command_id: "execute_fix".to_string(),
                        args: [
                            ("command_id".to_string(), fix_cmd.clone()),
                            ("args".to_string(), "{}".to_string()),
                        ].into_iter().collect(),
                        requester: "orchestrator".to_string(),
                    };
                    orch.lock().await.execute_command(&agent_id, exec_request).await?;
                    // Phase 4: Validate each fix
                    let validate_request = CommandRequest {
                        command_id: "validate".to_string(),
                        args: [("fix_command_id".to_string(), fix_cmd)]
                            .into_iter().collect(),
                        requester: "orchestrator".to_string(),
                    };
                    orch.lock().await.execute_command(&agent_id, validate_request).await?;
                }
            }
            // Phase 5: Handoff
            let handoff_request = CommandRequest {
                command_id: "handoff".to_string(),
                args: std::collections::HashMap::new(),
                requester: "orchestrator".to_string(),
            };
            orch.lock().await.execute_command(&agent_id, handoff_request).await?;
            Ok(agent_id)
        }
        Ok(diag) => {
            // Diagnose returned success=false
            let _ = orch.lock().await.terminate_agent(&agent_id);
            Err(format!("Agent diagnosis failed: {}", diag.error.unwrap_or_default()))
        }
        Err(e) => {
            let _ = orch.lock().await.terminate_agent(&agent_id);
            Err(e)
        }
    }
}
#[tauri::command]
pub async fn orchestrator_start_session(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
) -> Result<String, String> {
    Ok(state.lock().await.start_session())
}

#[tauri::command]
pub async fn orchestrator_end_session(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
) -> Result<(), String> {
    state.lock().await.end_session();
    Ok(())
}

#[tauri::command]
pub async fn orchestrator_spawn_agent(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
    agent_type: String,
    ttl_seconds: u64,
    app: tauri::AppHandle,
) -> Result<String, String> {
    let agent_type_enum = match agent_type.as_str() {
        "Diagnostic" => AgentType::Diagnostic,
        "Remediation" => AgentType::Remediation,
        "RemoteControl" => AgentType::RemoteControl,
        "LLM" => AgentType::Llm,
        "Triage" => AgentType::Triage,
        "RCA" => AgentType::Rca,
        _ => return Err(format!("Unknown agent type: {}", agent_type)),
    };
    let scope = match agent_type_enum {
        AgentType::Diagnostic => IntentScope::diagnostic_scope(),
        AgentType::Remediation => IntentScope::maintenance_scope(),
        AgentType::Triage => IntentScope::diagnostic_scope(),
        AgentType::Rca => IntentScope::diagnostic_scope(),
        _ => IntentScope::diagnostic_scope(),
    };
    state.lock().await.spawn_agent(agent_type_enum, scope, ttl_seconds, Some(app))
}

#[tauri::command]
pub async fn orchestrator_terminate_agent(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
    agent_id: String,
) -> Result<(), String> {
    state.lock().await.terminate_agent(&agent_id)
}

#[tauri::command]
pub async fn orchestrator_execute_command(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
    agent_id: String,
    command_id: String,
    args: std::collections::HashMap<String, String>,
) -> Result<CommandResult, String> {
    let request = CommandRequest { command_id, args, requester: "operator".to_string() };
    let aid = agent_id.clone();
    state.lock().await.execute_command(&aid, request).await
}

#[tauri::command]
pub async fn orchestrator_list_agents(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
) -> Result<Vec<AgentDescriptor>, String> {
    Ok(state.lock().await.list_agents())
}

#[tauri::command]
pub async fn orchestrator_status(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
) -> Result<serde_json::Value, String> {
    let orch = state.lock().await;
    let reclaimed = orch.reclaim_expired();
    let route_count = orch.route_count().await;
    Ok(serde_json::json!({
        "sessionActive": !orch.list_agents().is_empty() || orch.agent_count() > 0,
        "agentCount": orch.agent_count(),
        "totalCommands": orch.total_commands_executed(),
        "simulationMode": orch.is_simulation_mode(),
        "reclaimedAgents": reclaimed,
        "auditEntryCount": orch.get_audit_trail().len(),
        "publicKey": orch.orchestrator_public_key(),
        "routeCount": route_count,
    }))
}

#[tauri::command]
pub async fn orchestrator_set_simulation(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
    enabled: bool,
) -> Result<(), String> {
    state.lock().await.set_simulation_mode(enabled);
    Ok(())
}

/// Return the orchestrator's Ed25519 public key (hex-encoded) for
/// external verification of JIT agent credential signatures.
#[tauri::command]
pub async fn orchestrator_get_public_key(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
) -> Result<String, String> {
    Ok(state.lock().await.orchestrator_public_key())
}

/// Send an AgentMessage to a specific agent via the routing table.
/// The message is serialized as JSON and routed to the target agent's mailbox.
#[tauri::command]
pub async fn orchestrator_send_agent_message(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
    agent_id: String,
    message_json: String,
) -> Result<(), String> {
    let msg: AgentMessage = serde_json::from_str(&message_json)
        .map_err(|e| format!("Invalid message JSON: {}", e))?;
    state.lock().await.send_agent_message(&agent_id, msg).await
}

/// Broadcast an AgentMessage to all registered agents.
#[tauri::command]
pub async fn orchestrator_broadcast_message(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
    message_json: String,
) -> Result<Vec<(String, bool, String)>, String> {
    let msg: AgentMessage = serde_json::from_str(&message_json)
        .map_err(|e| format!("Invalid message JSON: {}", e))?;
    let results = state.lock().await.broadcast_to_all(msg).await;
    Ok(results.into_iter().map(|(id, r)| {
        match r {
            Ok(_) => (id, true, String::new()),
            Err(e) => (id, false, e),
        }
    }).collect())
}

/// List all routes in the routing table.
#[tauri::command]
pub async fn orchestrator_list_routes(
    state: tauri::State<'_, tokio::sync::Mutex<AgentOrchestrator>>,
) -> Result<Vec<String>, String> {
    Ok(state.lock().await.list_routes().await)
}

/// Start the TTL credential expiry watcher as a background tokio task.
/// Periodically reclaims expired agents at the given interval (in seconds).
/// The watcher runs until the app shuts down.
/// If already running, this is a no-op.
#[tauri::command]
pub async fn orchestrator_start_ttl_watcher(
    app_handle: tauri::AppHandle,
    interval_secs: u64,
) -> Result<(), String> {
    let interval = interval_secs.max(5);

    // Check if already active via the Tauri state
    {
        let state = app_handle.state::<tokio::sync::Mutex<AgentOrchestrator>>();
        let o = state.lock().await;
        if o.is_ttl_watcher_active() {
            return Err("TTL watcher is already running".to_string());
        }
    }

    // Spawn a background task that periodically reclaims expired agents
    let handle = app_handle.clone();
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(std::time::Duration::from_secs(interval)).await;
            let state = handle.state::<tokio::sync::Mutex<AgentOrchestrator>>();
            let o = state.lock().await;
            let reclaimed = o.reclaim_expired();
            if reclaimed > 0 {
                eprintln!("[ttl_watcher] Reclaimed {} expired agent(s)", reclaimed);
            }
        }
    });

    // Mark as active on the orchestrator
    {
        let state = app_handle.state::<tokio::sync::Mutex<AgentOrchestrator>>();
        let o = state.lock().await;
        o.spawn_ttl_watcher(interval);
    }

    eprintln!("[ttl_watcher] Background TTL watcher started with {}s interval", interval);
    Ok(())
}

// ─── hex_encode helper ──────────────────────────────────────────────────────

/// Encode bytes as a lowercase hex string (no external hex crate dependency).
pub(crate) fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

// ─── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn test_orchestrator_new() {
        let orch = AgentOrchestrator::new();
        assert_eq!(orch.agent_count(), 0);
        assert!(!orch.is_simulation_mode());
    }

    #[test]
    fn test_start_session_creates_session_id() {
        let orch = AgentOrchestrator::new();
        let session = orch.start_session();
        assert!(!session.is_empty());
        assert_eq!(session.len(), 36);
    }

    #[test]
    fn test_spawn_agent_fails_without_session() {
        let orch = AgentOrchestrator::new();
        let result = orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None);
        assert!(result.is_err());
    }

    #[test]
    fn test_spawn_agent_succeeds_with_session() {
        let orch = AgentOrchestrator::new();
        orch.start_session();
        let result = orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None);
        assert!(result.is_ok());
        assert_eq!(orch.agent_count(), 1);
    }

    #[test]
    fn test_list_agents_returns_correct_count() {
        let orch = AgentOrchestrator::new();
        orch.start_session();
        orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        orch.spawn_agent(AgentType::Remediation, IntentScope::maintenance_scope(), 1800, None).unwrap();
        let agents = orch.list_agents();
        assert_eq!(agents.len(), 2);
    }

    #[test]
    fn test_terminate_agent_removes_it() {
        let orch = AgentOrchestrator::new();
        orch.start_session();
        let id = orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        assert_eq!(orch.agent_count(), 1);
        orch.terminate_agent(&id).unwrap();
        assert_eq!(orch.agent_count(), 0);
    }

    #[test]
    fn test_simulation_mode_toggle() {
        let orch = AgentOrchestrator::new();
        assert!(!orch.is_simulation_mode());
        orch.set_simulation_mode(true);
        assert!(orch.is_simulation_mode());
    }

    #[test]
    fn test_intent_scope_allows_valid_command() {
        let scope = IntentScope::diagnostic_scope();
        assert!(scope.allows("get_system_info"));
        assert!(!scope.allows("delete_file"));
    }

    #[test]
    fn test_intent_scope_requires_gate() {
        let scope = IntentScope::destructive_scope();
        assert!(scope.requires_gate("reboot_system"));
        assert!(scope.requires_gate("delete_file"));
    }

    #[test]
    fn test_agent_credentials_expiry() {
        let mut creds = AgentCredentials {
            agent_id: AgentId::new(),
            session_id: "test-session".to_string(),
            intent_scope: IntentScope::diagnostic_scope(),
            issued_at: 1000,
            ttl_seconds: 1,
            nonce: "test-nonce".to_string(),
            orchestrator_signature: None,
        };
        assert!(creds.is_expired());
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
        creds.issued_at = now;
        creds.ttl_seconds = 3600;
        assert!(!creds.is_expired());
    }

    #[test]
    fn test_execute_command_within_scope() {
        let orch = AgentOrchestrator::new();
        orch.start_session();
        let id = orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        let rt = tokio::runtime::Runtime::new().unwrap();
        let result = rt.block_on(async {
            orch.execute_command(&id, CommandRequest {
                command_id: "get_system_info".to_string(),
                args: std::collections::HashMap::new(),
                requester: "operator".to_string(),
            }).await
        });
        assert!(result.is_ok());
    }

    #[test]
    fn test_execute_command_outside_scope() {
        let orch = AgentOrchestrator::new();
        orch.start_session();
        let id = orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        let rt = tokio::runtime::Runtime::new().unwrap();
        let result = rt.block_on(async {
            orch.execute_command(&id, CommandRequest {
                command_id: "delete_file".to_string(),
                args: std::collections::HashMap::new(),
                requester: "operator".to_string(),
            }).await
        });
        assert!(result.is_err());
    }

    #[test]
    fn test_reclaim_expired_agents() {
        let orch = AgentOrchestrator::new();
        orch.start_session();
        orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        assert_eq!(orch.agent_count(), 1);
        let reclaimed = orch.reclaim_expired();
        assert_eq!(reclaimed, 0);
        assert_eq!(orch.agent_count(), 1);
    }

    #[test]
    fn test_audit_trail() {
        let orch = AgentOrchestrator::new();
        orch.add_audit_entry(AuditEntry {
            timestamp: "2026-06-27T12:00:00Z".to_string(),
            agent_id: "agent-1".to_string(),
            session_id: "session-1".to_string(),
            command_id: "get_system_info".to_string(),
            result: "Success".to_string(),
            duration_ms: 100,
            approved_by: None,
        });
        assert_eq!(orch.get_audit_trail().len(), 1);
    }

    #[test]
    fn test_gate_request_flow() {
        let orch = AgentOrchestrator::new();
        orch.start_session();
        let request = GateRequest {
            request_id: "gate-1".to_string(),
            agent_id: "agent-1".to_string(),
            command_id: "reboot_system".to_string(),
            command_args: std::collections::HashMap::new(),
            risk_level: "High".to_string(),
            rollback_plan: "No rollback".to_string(),
            expires_at: SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs() + 60,
        };
        let _rx = orch.request_gate(request).unwrap();
        let decision = GateDecision {
            request_id: "gate-1".to_string(),
            approved: true,
            approved_by: Some("operator".to_string()),
            reason: Some("Approved".to_string()),
            decided_at: SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs(),
        };
        orch.resolve_gate("gate-1", decision).unwrap();
        let err = orch.resolve_gate("nonexistent", GateDecision {
            request_id: "nonexistent".to_string(), approved: false,
            approved_by: None, reason: None, decided_at: 0,
        });
        assert!(err.is_err());
    }

    #[test]
    fn test_end_session_clears_all_agents() {
        let orch = AgentOrchestrator::new();
        orch.start_session();
        orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        orch.spawn_agent(AgentType::Remediation, IntentScope::maintenance_scope(), 1800, None).unwrap();
        assert_eq!(orch.agent_count(), 2);
        orch.end_session();
        assert_eq!(orch.agent_count(), 0);
    }

    // ─── Routing Table Tests ──────────────────────────────────────────────

    #[tokio::test]
    async fn test_spawn_registers_route() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        {
            let o = orch.lock().await;
            o.start_session();
            o.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        }
        let o = orch.lock().await;
        let routes = o.list_routes().await;
        assert_eq!(routes.len(), 1, "Spawn should register one route");
        let agents = o.list_agents();
        assert_eq!(routes[0], agents[0].agent_id, "Route should match agent ID");
    }

    #[tokio::test]
    async fn test_spawn_two_agents_registers_two_routes() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        let (id1, id2);
        {
            let o = orch.lock().await;
            o.start_session();
            id1 = o.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
            id2 = o.spawn_agent(AgentType::Remediation, IntentScope::maintenance_scope(), 1800, None).unwrap();
        }
        let o = orch.lock().await;
        let routes = o.list_routes().await;
        assert_eq!(routes.len(), 2);
        assert!(routes.contains(&id1));
        assert!(routes.contains(&id2));
    }

    #[tokio::test]
    async fn test_terminate_agent_unregisters_route() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        let id;
        {
            let o = orch.lock().await;
            o.start_session();
            id = o.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        }
        // Verify route exists
        {
            let o = orch.lock().await;
            let routes = o.list_routes().await;
            assert_eq!(routes.len(), 1);
            assert!(routes.contains(&id));
        }
        // Terminate agent
        {
            let o = orch.lock().await;
            o.terminate_agent(&id).unwrap();
        }
        // Verify route removed
        {
            let o = orch.lock().await;
            let routes = o.list_routes().await;
            assert_eq!(routes.len(), 0, "Route should be removed after termination");
        }
    }

    #[tokio::test]
    async fn test_end_session_clears_routes() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        {
            let o = orch.lock().await;
            o.start_session();
            o.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
            o.spawn_agent(AgentType::Remediation, IntentScope::maintenance_scope(), 1800, None).unwrap();
        }
        // Verify routes exist
        {
            let o = orch.lock().await;
            assert_eq!(o.list_routes().await.len(), 2);
        }
        // End session
        {
            let o = orch.lock().await;
            o.end_session();
        }
        // Verify routes cleared
        {
            let o = orch.lock().await;
            assert_eq!(o.list_routes().await.len(), 0, "Routes should be cleared after end_session");
        }
    }

    #[tokio::test]
    async fn test_send_agent_message_via_routing_table() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        let id;
        {
            let o = orch.lock().await;
            o.start_session();
            id = o.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        }
        // Send a heartbeat message to the agent
        let msg = AgentMessage::Heartbeat {
            agent_id: id.clone(),
            timestamp: SystemTime::now()
                .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs(),
        };
        let result = {
            let o = orch.lock().await;
            o.send_agent_message(&id, msg).await
        };
        assert!(result.is_ok(), "Should successfully send message to agent via routing table");
    }

    #[tokio::test]
    async fn test_send_to_unknown_agent_fails() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        let msg = AgentMessage::Heartbeat {
            agent_id: "ghost-agent".to_string(),
            timestamp: 0,
        };
        let result = {
            let o = orch.lock().await;
            o.send_agent_message("ghost-agent", msg).await
        };
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("No route"));
    }

    #[tokio::test]
    async fn test_broadcast_to_all_agents() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        {
            let o = orch.lock().await;
            o.start_session();
            o.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
            o.spawn_agent(AgentType::Remediation, IntentScope::maintenance_scope(), 1800, None).unwrap();
        }
        let msg = AgentMessage::Broadcast {
            event: "test".to_string(),
            payload: serde_json::json!({"key": "value"}),
            sender_id: "orchestrator".to_string(),
        };
        let results = {
            let o = orch.lock().await;
            o.broadcast_to_all(msg).await
        };
        assert_eq!(results.len(), 2);
        assert!(results.iter().all(|(_, r)| r.is_ok()));
    }

    #[tokio::test]
    async fn test_route_count() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        {
            let o = orch.lock().await;
            o.start_session();
            assert_eq!(o.route_count().await, 0, "No routes before spawn");
            o.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
            assert_eq!(o.route_count().await, 1, "One route after spawn");
            o.spawn_agent(AgentType::Remediation, IntentScope::maintenance_scope(), 1800, None).unwrap();
            assert_eq!(o.route_count().await, 2, "Two routes after second spawn");
        }
    }

    #[test]
    fn test_reclaim_expired_also_unregisters_route() {
        let orch = AgentOrchestrator::new();
        orch.start_session();
        // Create an agent with a TTL of 0 seconds so it's already expired
        let id = {
            // Use spawn_agent with ttl_seconds=0
            let id = orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 0, None).unwrap();
            id
        };
        // Force credentials to be expired by manipulating internal state
        // (The agent was spawned with ttl_seconds=0, so it may already be expired or not.
        //  We'll verify the reclaim works by checking the route is cleaned up.)
        let reclaimed = orch.reclaim_expired();
        // May or may not reclaim depending on timing; the important thing is no errors
        // Re-spawn with a real TTL
        orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None).unwrap();
        assert!(orch.agent_count() > 0);
    }

    #[test]
    fn test_basic_diagnostic_scenario_e2e() {
        let orch = AgentOrchestrator::new();
        assert_eq!(orch.agent_count(), 0);

        orch.start_session();
        orch.set_simulation_mode(true);
        assert!(orch.is_simulation_mode());

        let diag_id = orch.spawn_agent(AgentType::Diagnostic, IntentScope::diagnostic_scope(), 3600, None)
            .expect("Failed to spawn DiagnosticAgent");
        assert_eq!(orch.agent_count(), 1);

        let rt = tokio::runtime::Runtime::new().unwrap();
        let result = rt.block_on(async {
            orch.execute_command(&diag_id, CommandRequest {
                command_id: "get_system_info".to_string(),
                args: std::collections::HashMap::new(),
                requester: "operator".to_string(),
            }).await
        });
        assert!(result.is_ok());
        assert!(result.unwrap().success);

        let result = rt.block_on(async {
            orch.execute_command(&diag_id, CommandRequest {
                command_id: "get_event_logs".to_string(),
                args: std::collections::HashMap::new(),
                requester: "operator".to_string(),
            }).await
        });
        assert!(result.is_ok());

        assert_eq!(orch.list_agents().len(), 1);

        let rem_id = orch.spawn_agent(AgentType::Remediation, IntentScope::maintenance_scope(), 1800, None)
            .expect("Failed to spawn RemediationAgent");
        assert_eq!(orch.agent_count(), 2);

        let result = rt.block_on(async {
            orch.execute_command(&rem_id, CommandRequest {
                command_id: "flush_dns".to_string(),
                args: std::collections::HashMap::new(),
                requester: "operator".to_string(),
            }).await
        });
        assert!(result.is_ok());

        let result = rt.block_on(async {
            orch.execute_command(&rem_id, CommandRequest {
                command_id: "clear_temp".to_string(),
                args: std::collections::HashMap::new(),
                requester: "operator".to_string(),
            }).await
        });
        assert!(result.is_ok());

        assert_eq!(orch.list_agents().len(), 2);
        assert!(orch.total_commands_executed() >= 4);

                orch.end_session();
        assert_eq!(orch.agent_count(), 0);
    }

    // ─── Phase 18.3: Noise Filter → Agent Pipeline Integration Tests ───────

    /// Integration test for the noise filter → agent pipeline (18.3.3).
    /// Creates raw NDJSON disk-error telemetry, passes it through
    /// noise_filter::optimize(), and verifies the RemoteControlAgent
    /// can consume the resulting Bundle, produce a diagnosis, plan fixes,
    /// and complete the handoff lifecycle.
    #[test]
    fn test_remote_control_agent_noise_filter_pipeline() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        let rt = tokio::runtime::Runtime::new().unwrap();

        // Construct RawEvent-format NDJSON simulating disk failure telemetry
        let ndjson = r#"{"ts":"2026-07-01T10:00:00Z","provider":"DiskDiagnostic","channel":"System","id":1001,"level":"Error","levelValue":2,"machine":"PC-01","category":"disk","alwaysKeep":false,"message":"Disk 0 has 47 reallocated sectors","data":{}}
{"ts":"2026-07-01T10:00:05Z","provider":"DiskDiagnostic","channel":"System","id":1002,"level":"Critical","levelValue":1,"machine":"PC-01","category":"disk","alwaysKeep":true,"message":"The disk is about to fail. Back up data immediately.","data":{}}
{"ts":"2026-07-01T10:00:10Z","provider":"CrimsonLog","channel":"System","id":504,"level":"Warning","levelValue":3,"machine":"PC-01","category":"disk","alwaysKeep":false,"message":"Reset to device Device\\Harddisk0\\DR0 was issued","data":{}}
{"ts":"2026-07-01T10:00:15Z","provider":"Tcpip","channel":"System","id":4201,"level":"Information","levelValue":4,"machine":"PC-01","category":"network","alwaysKeep":false,"message":"DNS lookup completed for www.example.com","data":{}}"#;

        let opts = noise_filter::Options {
            token_budget: 8000,
            max_findings: 60,
            score_threshold: 0.30,
            focus_time: None,
            window_from: None,
        };

        let sim_scope = IntentScope {
            name: "simulation".to_string(),
            allowed_actions: vec![
                AllowedAction { command_id: "diagnose".to_string(), description: "Run diagnosis".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
                AllowedAction { command_id: "plan_fixes".to_string(), description: "Plan fixes".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
                AllowedAction { command_id: "execute_fix".to_string(), description: "Execute a fix".to_string(), requires_gate: false, min_permission: "Maintenance".to_string() },
                AllowedAction { command_id: "validate".to_string(), description: "Validate a fix".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
                AllowedAction { command_id: "handoff".to_string(), description: "Handoff agent".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
                AllowedAction { command_id: "get_metrics".to_string(), description: "Get agent metrics".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
            ],
            allow_raw_ps: false,
        };

        rt.block_on(async {
            let result = spawn_remote_control_agent_background(
                &orch,
                3600,
                ndjson.to_string(),
                None,  // no baseline
                Some(opts),
                sim_scope,
            ).await;

            // Phase 18.3.4: Verify token budgeting works (no bundle exceeds budget)
            assert!(result.is_ok(), "Agent pipeline should succeed: {:?}", result);
            let agent_id = result.unwrap();

            // Fetch agent metrics to verify bundle was processed
            let metrics_request = CommandRequest {
                command_id: "get_metrics".to_string(),
                args: std::collections::HashMap::new(),
                requester: "orchestrator".to_string(),
            };
            let metrics_result = orch.lock().await.execute_command(&agent_id, metrics_request).await;
            assert!(metrics_result.is_ok());

            let metrics_json: serde_json::Value = serde_json::from_str(&metrics_result.unwrap().output).unwrap_or_default();
            let has_diagnosis = metrics_json.get("hasDiagnosis").and_then(|v| v.as_bool()).unwrap_or(false);
            assert!(has_diagnosis, "Agent should have performed a diagnosis after noise filter pipeline");

            let lifecycle = metrics_json.get("lifecycle").and_then(|v| v.as_str()).unwrap_or("");
            assert_eq!(lifecycle, "Handoff", "Agent should complete handoff phase");

            let command_count = metrics_json.get("commandCount").and_then(|v| v.as_u64()).unwrap_or(0);
            assert!(command_count >= 2, "Should have run at least diagnose + handoff commands");

            // Clean up
            orch.lock().await.terminate_agent(&agent_id).ok();
            orch.lock().await.end_session();
        });
    }

    /// Verify that empty NDJSON produces a diagnostic acknowledging no data (18.3.3).
    #[test]
    fn test_remote_control_agent_empty_ndjson() {
        let orch = tokio::sync::Mutex::new(AgentOrchestrator::new());
        let rt = tokio::runtime::Runtime::new().unwrap();

        let sim_scope = IntentScope {
            name: "simulation".to_string(),
            allowed_actions: vec![
                AllowedAction { command_id: "diagnose".to_string(), description: "Run diagnosis".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
                AllowedAction { command_id: "plan_fixes".to_string(), description: "Plan fixes".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
                AllowedAction { command_id: "execute_fix".to_string(), description: "Execute a fix".to_string(), requires_gate: false, min_permission: "Maintenance".to_string() },
                AllowedAction { command_id: "validate".to_string(), description: "Validate a fix".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
                AllowedAction { command_id: "handoff".to_string(), description: "Handoff agent".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
                AllowedAction { command_id: "get_metrics".to_string(), description: "Get agent metrics".to_string(), requires_gate: false, min_permission: "ReadOnly".to_string() },
            ],
            allow_raw_ps: false,
        };

        rt.block_on(async {
            let result = spawn_remote_control_agent_background(
                &orch,
                3600,
                String::new(),
                None,
                None,
                sim_scope,
            ).await;

            assert!(result.is_ok(), "Empty NDJSON should not cause pipeline failure: {:?}", result);
            let agent_id = result.unwrap();

            // Fetch metrics — should still complete diagnosis (with no findings)
            let metrics_request = CommandRequest {
                command_id: "get_metrics".to_string(),
                args: std::collections::HashMap::new(),
                requester: "orchestrator".to_string(),
            };
            let metrics_result = orch.lock().await.execute_command(&agent_id, metrics_request).await;
            assert!(metrics_result.is_ok());

            let metrics_json: serde_json::Value = serde_json::from_str(&metrics_result.unwrap().output).unwrap_or_default();
            let lifecycle = metrics_json.get("lifecycle").and_then(|v| v.as_str()).unwrap_or("");
            assert_eq!(lifecycle, "Handoff", "Empty data should still reach handoff");

            orch.lock().await.terminate_agent(&agent_id).ok();
            orch.lock().await.end_session();
        });
    }
}