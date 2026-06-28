// src-tauri/src/agent_protocol.rs
// Agent Communication Protocol — Wave 6.1.4
//
// Defines the inter-agent messaging protocol using tokio mpsc/oneshot channels.
// Agents communicate through typed messages rather than raw CommandRequest/Result
// to support:
//   - Async streaming of events (mpsc)
//   - Request-response with backpressure (oneshot)
//   - Agent-to-agent delegation and status broadcasts
//   - Orchestrator-managed routing table

use crate::agent::*;
use serde::{Deserialize, Serialize};
use std::fmt;
use tokio::sync::{mpsc, oneshot};

// ─── Channel Sizes ─────────────────────────────────────────────────────────

/// Default capacity for agent-to-orchestrator event channels.
pub const DEFAULT_EVENT_CHANNEL_SIZE: usize = 256;

/// Default capacity for orchestrator broadcast channels.
pub const DEFAULT_BROADCAST_CHANNEL_SIZE: usize = 128;

// ─── Agent Message Types ───────────────────────────────────────────────────

/// The complete set of messages agents can exchange with each other
/// and with the orchestrator. Serialized for audit logging.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum AgentMessage {
    /// Execute a command (delegation from another agent)
    ExecuteCommand {
        command_id: String,
        args: std::collections::HashMap<String, String>,
        sender_id: String,
        correlation_id: String,
    },
    /// Response to an ExecuteCommand
    CommandResult {
        command_id: String,
        success: bool,
        output: String,
        error: Option<String>,
        duration_ms: u64,
        correlation_id: String,
    },
    /// Heartbeat / liveness check
    Heartbeat {
        agent_id: String,
        timestamp: u64,
    },
    /// Status change notification
    StatusUpdate {
        agent_id: String,
        status: AgentStatus,
        message: String,
    },
    /// Request a subordinate agent to be spawned
    SpawnRequest {
        agent_type: AgentType,
        intent_scope: IntentScope,
        ttl_seconds: u64,
        requester_id: String,
        correlation_id: String,
    },
    /// Response to a SpawnRequest
    SpawnResponse {
        spawned_agent_id: String,
        success: bool,
        error: Option<String>,
        correlation_id: String,
    },
    /// Task delegation: agent A asks agent B to handle a sub-task
    DelegateTask {
        task_id: String,
        command_id: String,
        args: std::collections::HashMap<String, String>,
        target_agent_type: AgentType,
        sender_id: String,
        correlation_id: String,
    },
    /// Generic event broadcast (e.g. "diagnostics complete", "remediation needed")
    Broadcast {
        event: String,
        payload: serde_json::Value,
        sender_id: String,
    },
}

impl AgentMessage {
    /// Human-readable message category for routing and logging.
    pub fn category(&self) -> &'static str {
        match self {
            AgentMessage::ExecuteCommand { .. } => "execute",
            AgentMessage::CommandResult { .. } => "result",
            AgentMessage::Heartbeat { .. } => "heartbeat",
            AgentMessage::StatusUpdate { .. } => "status",
            AgentMessage::SpawnRequest { .. } => "spawn",
            AgentMessage::SpawnResponse { .. } => "spawn_response",
            AgentMessage::DelegateTask { .. } => "delegate",
            AgentMessage::Broadcast { .. } => "broadcast",
        }
    }

    /// Returns the correlation_id if present, otherwise "none".
    pub fn correlation_id(&self) -> &str {
        match self {
            AgentMessage::ExecuteCommand { correlation_id, .. } => correlation_id,
            AgentMessage::CommandResult { correlation_id, .. } => correlation_id,
            AgentMessage::SpawnRequest { correlation_id, .. } => correlation_id,
            AgentMessage::SpawnResponse { correlation_id, .. } => correlation_id,
            AgentMessage::DelegateTask { correlation_id, .. } => correlation_id,
            _ => "none",
        }
    }
}

impl fmt::Display for AgentMessage {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AgentMessage::ExecuteCommand { command_id, .. } => {
                write!(f, "ExecuteCommand({})", command_id)
            }
            AgentMessage::CommandResult { command_id, success, .. } => {
                write!(f, "CommandResult({}, success={})", command_id, success)
            }
            AgentMessage::Heartbeat { agent_id, .. } => {
                write!(f, "Heartbeat({})", agent_id)
            }
            AgentMessage::StatusUpdate { agent_id, status, .. } => {
                write!(f, "StatusUpdate({}, {:?})", agent_id, status)
            }
            AgentMessage::SpawnRequest { agent_type, .. } => {
                write!(f, "SpawnRequest({:?})", agent_type)
            }
            AgentMessage::SpawnResponse { spawned_agent_id, .. } => {
                write!(f, "SpawnResponse({})", spawned_agent_id)
            }
            AgentMessage::DelegateTask { task_id, command_id, .. } => {
                write!(f, "DelegateTask({}, {})", task_id, command_id)
            }
            AgentMessage::Broadcast { event, .. } => {
                write!(f, "Broadcast({})", event)
            }
        }
    }
}

// ─── Agent Channel Types ───────────────────────────────────────────────────

/// Send-half of an agent's inbound message channel.
pub type AgentMessageSender = mpsc::Sender<AgentMessage>;

/// Receive-half of an agent's inbound message channel.
pub type AgentMessageReceiver = mpsc::Receiver<AgentMessage>;

/// One-shot response for a single request (e.g. command result, spawn response).
pub type AgentResponseSender = oneshot::Sender<AgentMessage>;
pub type AgentResponseReceiver = oneshot::Receiver<AgentMessage>;

// ─── Agent Mailbox ─────────────────────────────────────────────────────────

/// An agent's mailbox — holds the receive side of its inbound channel.
/// The orchestrator holds the send side(s) to route messages to this agent.
pub struct AgentMailbox {
    pub agent_id: AgentId,
    pub rx: AgentMessageReceiver,
}

impl AgentMailbox {
    pub fn new(agent_id: AgentId, channel_size: usize) -> (AgentMailboxHandle, Self) {
        let (tx, rx) = mpsc::channel(channel_size);
        let handle = AgentMailboxHandle { agent_id: agent_id.clone(), tx };
        (handle, Self { agent_id, rx })
    }
}

// ─── Agent Mailbox Handle (Send Half) ──────────────────────────────────────

/// A clonable handle to send messages to a specific agent's mailbox.
/// The orchestrator maintains a map of these for routing.
#[derive(Debug, Clone)]
pub struct AgentMailboxHandle {
    pub agent_id: AgentId,
    tx: mpsc::Sender<AgentMessage>,
}

impl AgentMailboxHandle {
    /// Send a message to this agent's mailbox. Returns an error if the
    /// channel is closed (agent terminated or panicked).
    pub async fn send(&self, msg: AgentMessage) -> Result<(), String> {
        self.tx.send(msg).await.map_err(|e| format!("Mailbox send failed: {}", e))
    }

    /// Attempt to send without awaiting (fails if buffer is full).
    pub fn try_send(&self, msg: AgentMessage) -> Result<(), String> {
        self.tx.try_send(msg).map_err(|e| format!("Mailbox try_send failed: {}", e))
    }

    /// Returns true if the channel is closed (agent no longer receiving).
    pub fn is_closed(&self) -> bool {
        self.tx.is_closed()
    }

    /// Returns the number of messages currently buffered.
    pub fn len(&self) -> usize {
        self.tx.max_capacity() - self.tx.capacity()
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
}

// ─── Routing Table ─────────────────────────────────────────────────────────

/// Holds the mapping from agent_id → mailbox handle for inter-agent routing.
/// Managed by the orchestrator.
#[derive(Default)]
pub struct AgentRoutingTable {
    routes: std::collections::HashMap<String, AgentMailboxHandle>,
}

impl AgentRoutingTable {
    pub fn new() -> Self {
        Self { routes: std::collections::HashMap::new() }
    }

    /// Register an agent's mailbox handle for message routing.
    pub fn register(&mut self, handle: AgentMailboxHandle) {
        self.routes.insert(handle.agent_id.to_string(), handle);
    }

    /// Unregister an agent (on termination).
    pub fn unregister(&mut self, agent_id: &str) {
        self.routes.remove(agent_id);
    }

    /// Send a message to a specific agent by ID.
    pub async fn send_to(&self, agent_id: &str, msg: AgentMessage) -> Result<(), String> {
        match self.routes.get(agent_id) {
            Some(handle) => handle.send(msg).await,
            None => Err(format!("No route to agent '{}'", agent_id)),
        }
    }

    /// Send a message to all agents of a specific type.
    pub async fn broadcast_to_type(
        &self,
        _agent_type: AgentType,
        _msg: AgentMessage,
    ) -> Vec<(String, Result<(), String>)> {
        // Note: requires type info — we store it alongside the handle if needed.
        // For now, this is a placeholder; actual type-based routing can be added
        // by wrapping AgentMailboxHandle in a struct with AgentType metadata.
        let results = Vec::new();
        results
    }

    /// Send a message to ALL registered agents (global broadcast).
    pub async fn broadcast_all(&self, msg: AgentMessage) -> Vec<(String, Result<(), String>)> {
        let mut results = Vec::new();
        for (id, handle) in &self.routes {
            let result = handle.send(msg.clone()).await;
            results.push((id.clone(), result));
        }
        results
    }

    /// Check if a route exists for the given agent ID.
    pub fn has_route(&self, agent_id: &str) -> bool {
        self.routes.contains_key(agent_id)
    }

    /// Number of registered routes.
    pub fn route_count(&self) -> usize {
        self.routes.len()
    }

    /// List all registered agent IDs.
    pub fn list_agents(&self) -> Vec<String> {
        self.routes.keys().cloned().collect()
    }
}

// ─── Request-Response Helpers ──────────────────────────────────────────────

/// Create a one-shot channel for a request-response exchange.
/// Returns (sender, receiver) where the sender is wrapped as a response handle.
pub fn request_channel<T: Into<AgentMessage>>() -> (AgentResponseSender, AgentResponseReceiver) {
    oneshot::channel()
}

/// Convenience: send a request and await the response through a oneshot channel.
pub async fn request_response(
    target: &AgentMailboxHandle,
    request: AgentMessage,
    response_rx: AgentResponseReceiver,
) -> Result<AgentMessage, String> {
    target.send(request).await?;
    response_rx.await.map_err(|e| format!("Response channel closed: {}", e))
}

// ─── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn test_mailbox_creation() {
        let agent_id = AgentId::new();
        let (handle, _mailbox) = AgentMailbox::new(agent_id.clone(), 64);
        assert_eq!(handle.agent_id.to_string(), agent_id.to_string());
        assert!(!handle.is_closed());
    }

    #[tokio::test]
    async fn test_mailbox_send_receive() {
        let agent_id = AgentId::new();
        let (handle, mut mailbox) = AgentMailbox::new(agent_id, 64);

        let msg = AgentMessage::Heartbeat {
            agent_id: "test-agent".to_string(),
            timestamp: SystemTime::now()
                .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs(),
        };

        handle.send(msg.clone()).await.unwrap();
        let received = mailbox.rx.recv().await.unwrap();
        assert_eq!(received.category(), "heartbeat");
    }

    #[tokio::test]
    async fn test_routing_table_register() {
        let mut table = AgentRoutingTable::new();
        let agent_id = AgentId::new();
        let (handle, _mailbox) = AgentMailbox::new(agent_id.clone(), 64);

        table.register(handle);
        assert!(table.has_route(&agent_id.to_string()));
        assert_eq!(table.route_count(), 1);
    }

    #[tokio::test]
    async fn test_routing_table_unregister() {
        let mut table = AgentRoutingTable::new();
        let agent_id = AgentId::new();
        let (handle, _mailbox) = AgentMailbox::new(agent_id.clone(), 64);
        let id_str = agent_id.to_string();

        table.register(handle);
        assert!(table.has_route(&id_str));

        table.unregister(&id_str);
        assert!(!table.has_route(&id_str));
    }

    #[tokio::test]
    async fn test_routing_table_send_to() {
        let mut table = AgentRoutingTable::new();
        let agent_id = AgentId::new();
        let (handle, mut mailbox) = AgentMailbox::new(agent_id.clone(), 64);
        let id_str = agent_id.to_string();

        table.register(handle);

        let msg = AgentMessage::StatusUpdate {
            agent_id: id_str.clone(),
            status: AgentStatus::Active,
            message: "agent ready".to_string(),
        };

        table.send_to(&id_str, msg.clone()).await.unwrap();
        let received = mailbox.rx.recv().await.unwrap();
        assert_eq!(received.category(), "status");
    }

    #[tokio::test]
    async fn test_routing_table_send_to_unknown() {
        let table = AgentRoutingTable::new();
        let msg = AgentMessage::Heartbeat {
            agent_id: "ghost".to_string(),
            timestamp: 0,
        };
        let result = table.send_to("nonexistent", msg).await;
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("No route"));
    }

    #[tokio::test]
    async fn test_routing_table_broadcast_all() {
        let mut table = AgentRoutingTable::new();
        let agent_a = AgentId::new();
        let agent_b = AgentId::new();

        let (handle_a, _mailbox_a) = AgentMailbox::new(agent_a.clone(), 64);
        let (handle_b, _mailbox_b) = AgentMailbox::new(agent_b.clone(), 64);

        table.register(handle_a);
        table.register(handle_b);

        let msg = AgentMessage::Broadcast {
            event: "test".to_string(),
            payload: serde_json::json!({"key": "value"}),
            sender_id: "orchestrator".to_string(),
        };

        let results = table.broadcast_all(msg).await;
        assert_eq!(results.len(), 2);
        assert!(results.iter().all(|(_, r)| r.is_ok()));
    }

    #[tokio::test]
    async fn test_request_response_channel() {
        let agent_id = AgentId::new();
        let (handle, mut mailbox) = AgentMailbox::new(agent_id.clone(), 64);

        let (tx, rx) = request_channel::<AgentMessage>();

        let request = AgentMessage::ExecuteCommand {
            command_id: "get_system_info".to_string(),
            args: std::collections::HashMap::new(),
            sender_id: "test".to_string(),
            correlation_id: "corr-1".to_string(),
        };

        // Send the request
        handle.send(request).await.unwrap();

        // Receive on the mailbox side
        let received = mailbox.rx.recv().await.unwrap();

        // Simulate agent processing and sending response via oneshot
        let response = AgentMessage::CommandResult {
            command_id: "get_system_info".to_string(),
            success: true,
            output: "{ \"os\": \"Windows\" }".to_string(),
            error: None,
            duration_ms: 42,
            correlation_id: "corr-1".to_string(),
        };
        tx.send(response.clone()).unwrap();

        // Receive the response on the original oneshot receiver
        let actual_response = rx.await.unwrap();
        assert_eq!(actual_response.category(), "result");
        match actual_response {
            AgentMessage::CommandResult { success, .. } => assert!(success),
            _ => panic!("Expected CommandResult"),
        }
    }

    #[tokio::test]
    async fn test_mailbox_try_send() {
        let agent_id = AgentId::new();
        let (handle, _mailbox) = AgentMailbox::new(agent_id, 1); // capacity 1

        let msg = AgentMessage::Heartbeat {
            agent_id: "test".to_string(),
            timestamp: 0,
        };

        // First send should succeed
        assert!(handle.try_send(msg.clone()).is_ok());

        // Second send with capacity 1 should fail (buffer full)
        let result = handle.try_send(msg.clone());
        assert!(result.is_err() || handle.is_closed());
    }

    #[tokio::test]
    async fn test_message_display() {
        let msg = AgentMessage::ExecuteCommand {
            command_id: "ping".to_string(),
            args: std::collections::HashMap::new(),
            sender_id: "agent-1".to_string(),
            correlation_id: "c1".to_string(),
        };
        let display = format!("{}", msg);
        assert!(display.contains("ExecuteCommand"));
        assert!(display.contains("ping"));
    }

    #[tokio::test]
    async fn test_message_correlation_id() {
        let msg = AgentMessage::SpawnRequest {
            agent_type: AgentType::Diagnostic,
            intent_scope: IntentScope::diagnostic_scope(),
            ttl_seconds: 3600,
            requester_id: "agent-1".to_string(),
            correlation_id: "corr-spawn-1".to_string(),
        };
        assert_eq!(msg.correlation_id(), "corr-spawn-1");

        let heartbeat = AgentMessage::Heartbeat {
            agent_id: "a1".to_string(),
            timestamp: 0,
        };
        assert_eq!(heartbeat.correlation_id(), "none");
    }
}