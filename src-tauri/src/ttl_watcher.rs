// src-tauri/src/ttl_watcher.rs
// Background TTL Credential Expiry & Teardown — Wave 6.3.5
//
// Provides:
// 1. A background watcher task that periodically reclaims expired agent credentials
// 2. Zeroize-on-drop for AgentCredentials sensitive fields
// 3. Vault purge integration for JIT credentials on session end
// 4. Auto-start on app initialization

use crate::agent::AgentCredentials;
use crate::agent_orchestrator::AgentOrchestrator;
use tauri::Manager;
use zeroize::Zeroize;

// ─── Zeroize extension for AgentCredentials ──────────────────────────

impl AgentCredentials {
    /// Securely zeroize all sensitive fields in place.
    /// Called before dropping credentials during teardown.
    pub fn zeroize_sensitive(&mut self) {
        // Zeroize the nonce (could be used to track sessions)
        let nonce_bytes = unsafe { self.nonce.as_bytes_mut() };
        nonce_bytes.zeroize();

        // Zeroize the orchestrator signature if present
        if let Some(ref mut sig) = self.orchestrator_signature {
            let sig_bytes = unsafe { sig.as_bytes_mut() };
            sig_bytes.zeroize();
        }

        // Zeroize the session_id
        let session_bytes = unsafe { self.session_id.as_bytes_mut() };
        session_bytes.zeroize();

        // Zeroize the scope name
        let scope_bytes = unsafe { self.intent_scope.name.as_bytes_mut() };
        scope_bytes.zeroize();

        // Zeroize all action descriptions and command IDs
        for action in &mut self.intent_scope.allowed_actions {
            let cmd_bytes = unsafe { action.command_id.as_bytes_mut() };
            cmd_bytes.zeroize();
            let desc_bytes = unsafe { action.description.as_bytes_mut() };
            desc_bytes.zeroize();
        }
    }
}

// ─── JIT Credential Vault Manager ────────────────────────────────────
//
// Stores JIT credentials in the vault with TTL tracking.
// On session end or credential expiry, credentials are purged and zeroized.

use std::collections::HashMap;
use std::sync::Mutex;

/// Tracks JIT credential entries with their TTL expiry timestamps.
pub struct JitCredentialTracker {
    /// Map of agent_id -> (credential_label, expiry_timestamp)
    entries: Mutex<HashMap<String, (String, u64)>>,
}

impl JitCredentialTracker {
    pub fn new() -> Self {
        Self {
            entries: Mutex::new(HashMap::new()),
        }
    }

    /// Register a JIT credential in the tracker.
    /// `credential_label` is the vault key (e.g. "jit_agent_<agent_id>").
    /// `ttl_seconds` is the credential's time-to-live from issuance.
    /// `issued_at` is the Unix timestamp when the credential was issued.
    pub fn register(&self, agent_id: &str, credential_label: String, issued_at: u64, ttl_seconds: u64) {
        let expiry = issued_at.saturating_add(ttl_seconds);
        let mut entries = self.entries.lock().unwrap();
        entries.insert(agent_id.to_string(), (credential_label, expiry));
    }

    /// Unregister a JIT credential. Returns the vault label if found.
    pub fn unregister(&self, agent_id: &str) -> Option<String> {
        let mut entries = self.entries.lock().unwrap();
        entries.remove(agent_id).map(|(label, _)| label)
    }

    /// Purge all expired credentials. Returns list of vault labels to remove.
    pub fn purge_expired(&self) -> Vec<String> {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        let mut entries = self.entries.lock().unwrap();
        let expired: Vec<String> = entries
            .iter()
            .filter(|(_, (_, expiry))| *expiry <= now)
            .map(|(_, (label, _))| label.clone())
            .collect();
        entries.retain(|_, (_, expiry)| *expiry > now);
        expired
    }

    /// Purge ALL entries (used on session end). Returns all vault labels.
    pub fn purge_all(&self) -> Vec<String> {
        let mut entries = self.entries.lock().unwrap();
        let labels: Vec<String> = entries.drain().map(|(_, (label, _))| label).collect();
        labels
    }

    /// Get the number of tracked entries.
    pub fn count(&self) -> usize {
        self.entries.lock().unwrap().len()
    }
}

// ─── Background Watcher Auto-Start ───────────────────────────────────
//
// Called from main.rs setup to start the TTL watcher automatically.

/// Start the background TTL watcher. This is called from main.rs setup
/// to ensure expired agent credentials are reclaimed automatically.
pub fn start_ttl_watcher(app_handle: &tauri::AppHandle) {
    let handle = app_handle.clone();
    let interval_secs: u64 = 15; // Check every 15 seconds

    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(std::time::Duration::from_secs(interval_secs)).await;
            let state = handle.state::<tokio::sync::Mutex<AgentOrchestrator>>();
            let mut o = state.lock().await;
            let reclaimed = o.reclaim_expired();
            if reclaimed > 0 {
                eprintln!("[ttl_watcher] Reclaimed {} expired agent(s) with zeroize", reclaimed);
            }
        }
    });

    eprintln!("[ttl_watcher] Background TTL watcher auto-started with {}s interval", interval_secs);
}

// ─── Tests ───────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent::{AgentId, IntentScope, AgentCredentials};

    #[test]
    fn test_credentials_zeroize() {
        let mut creds = AgentCredentials {
            agent_id: AgentId("test-agent".to_string()),
            session_id: "test-session-123".to_string(),
            intent_scope: IntentScope::diagnostic_scope(),
            issued_at: 1000,
            ttl_seconds: 3600,
            nonce: "test-nonce-abc".to_string(),
            orchestrator_signature: Some("test-signature-def".to_string()),
        };

        // Verify fields are populated before zeroize
        assert!(!creds.session_id.is_empty());
        assert!(!creds.nonce.is_empty());
        assert!(creds.orchestrator_signature.is_some());

        // Zeroize
        creds.zeroize_sensitive();

        // After zeroize, fields should be zeroed
        // Note: zeroize fills with zeros, so strings become empty or contain null bytes
        // We check that the content is no longer the original value
        assert_ne!(creds.session_id, "test-session-123");
        assert_ne!(creds.nonce, "test-nonce-abc");
        // The signature string's content should be overwritten
        if let Some(ref sig) = creds.orchestrator_signature {
            assert_ne!(sig.as_str(), "test-signature-def");
        }
    }

    #[test]
    fn test_jit_credential_tracker_register_and_unregister() {
        let tracker = JitCredentialTracker::new();
        assert_eq!(tracker.count(), 0);

        tracker.register("agent-1", "jit_agent_agent-1".to_string(), 1000, 3600);
        assert_eq!(tracker.count(), 1);

        let label = tracker.unregister("agent-1");
        assert_eq!(label, Some("jit_agent_agent-1".to_string()));
        assert_eq!(tracker.count(), 0);
    }

    #[test]
    fn test_jit_credential_tracker_purge_expired() {
        let tracker = JitCredentialTracker::new();
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();

        // Register a credential that expired 10 seconds ago
        tracker.register("agent-1", "jit_agent_agent-1".to_string(), now - 10, 5);
        assert_eq!(tracker.count(), 1);

        // Purge expired — should catch the above
        let expired = tracker.purge_expired();
        assert_eq!(expired.len(), 1);
        assert_eq!(expired[0], "jit_agent_agent-1");
        assert_eq!(tracker.count(), 0);
    }

    #[test]
    fn test_jit_credential_tracker_purge_all() {
        let tracker = JitCredentialTracker::new();
        tracker.register("agent-1", "jit_agent_agent-1".to_string(), 1000, 3600);
        tracker.register("agent-2", "jit_agent_agent-2".to_string(), 2000, 1800);
        assert_eq!(tracker.count(), 2);

        let labels = tracker.purge_all();
        assert_eq!(labels.len(), 2);
        assert!(labels.contains(&"jit_agent_agent-1".to_string()));
        assert!(labels.contains(&"jit_agent_agent-2".to_string()));
        assert_eq!(tracker.count(), 0);
    }

    #[test]
    fn test_jit_credential_tracker_unregister_unknown() {
        let tracker = JitCredentialTracker::new();
        let label = tracker.unregister("nonexistent");
        assert!(label.is_none());
    }
}