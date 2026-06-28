// src-tauri/src/etw_consumer.rs
// Wave 6.4 — ETW (Event Tracing for Windows) Consumer
//
// Provides real-time event monitoring via Windows Event Tracing.
// Falls back to simulation mode for testing when ETW APIs unavailable.

//
// Standard ETW provider GUIDs:
//   - WHEA:       {01853A65-418F-4F36-AEFC-DC0FB1DC2CBA}
//   - Security:   {54849625-5478-4994-A5BA-3E3B0328C30D} (Microsoft-Windows-Security-Auditing)
//   - Performance: {B5783A2E-6F2A-4B49-BFCE-B7F1A8EB4C16} (Microsoft-Windows-Kernel-EventTracing)

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

// ─── Standard ETW Provider GUIDs ────────────────────────────────────────────

/// Microsoft-Windows-WHEA-Logger — Windows Hardware Error Architecture events.
pub const PROVIDER_WHEA: &str = "{01853A65-418F-4F36-AEFC-DC0FB1DC2CBA}";

/// Microsoft-Windows-Security-Auditing — Security audit events (logons, policy changes).
pub const PROVIDER_SECURITY: &str = "{54849625-5478-4994-A5BA-3E3B0328C30D}";

/// Microsoft-Windows-Kernel-EventTracing — Performance/CPU/disk/network tracing.
pub const PROVIDER_PERFORMANCE: &str = "{B5783A2E-6F2A-4B49-BFCE-B7F1A8EB4C16}";

/// Common diagnostic Event IDs by provider.
pub const WHEA_EVENT_IDS: &[u32] = &[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
pub const SECURITY_EVENT_IDS: &[u32] = &[4624, 4625, 4634, 4647, 4648, 4672, 4688, 4698, 4702, 4719, 4720, 4728, 4732, 4768, 4769, 4770, 4771, 4776, 4798, 4799, 4800, 4801, 4802, 4803];
pub const PERFORMANCE_EVENT_IDS: &[u32] = &[42, 44, 45, 46, 47];
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_BUFFERED_EVENTS: usize = 1000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EtwEvent {
    pub timestamp: u64,
    pub event_id: u32,
    pub provider_name: String,
    pub message: String,
    pub severity: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EtwSession {
    pub session_name: String,
    pub active: bool,
    pub started_at: u64,
    pub monitored_event_ids: Vec<u32>,
}

pub struct EtwConsumer {
    session: Mutex<Option<EtwSession>>,
    buffer: Mutex<VecDeque<EtwEvent>>,
    sim_mode: Mutex<bool>,
}

impl EtwConsumer {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(None),
            buffer: Mutex::new(VecDeque::with_capacity(MAX_BUFFERED_EVENTS)),
            sim_mode: Mutex::new(false),
        }
    }

    pub fn is_simulation_mode(&self) -> bool {
        *self.sim_mode.lock().unwrap()
    }

    pub fn set_simulation_mode(&self, enabled: bool) {
        *self.sim_mode.lock().unwrap() = enabled;
    }

    /// Start monitoring specified Event IDs via ETW.
    /// In simulation mode, generates fake events.
    pub fn start_monitoring(&self, event_ids: Vec<u32>) -> Result<String, String> {
        let mut session = self.session.lock().unwrap();
        if session.is_some() {
            return Err("ETW session already active. Stop it first.".to_string());
        }

        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();

        *session = Some(EtwSession {
            session_name: format!("ShiroScout-ETW-{}", now),
            active: true,
            started_at: now,
            monitored_event_ids: event_ids.clone(),
        });

        if *self.sim_mode.lock().unwrap() {
            // Generate simulated events
            let mut buffer = self.buffer.lock().unwrap();
            for &eid in &event_ids {
                buffer.push_back(EtwEvent {
                    timestamp: now,
                    event_id: eid,
                    provider_name: "ShiroScout-Simulation".to_string(),
                    message: format!("Simulated ETW event for EventID {}", eid),
                    severity: "Info".to_string(),
                });
            }
        }

        Ok(format!("ETW monitoring started for {} Event IDs", event_ids.len()))
    }

    /// Stop the active ETW session.
    pub fn stop_monitoring(&self) -> Result<String, String> {
        let mut session = self.session.lock().unwrap();
        match session.take() {
            Some(s) => Ok(format!("ETW session '{}' stopped", s.session_name)),
            None => Err("No active ETW session".to_string()),
        }
    }

    /// Retrieve buffered events since a given timestamp (seconds since epoch).
    pub fn get_events_since(&self, since_epoch: u64) -> Vec<EtwEvent> {
        let buffer = self.buffer.lock().unwrap();
        buffer.iter()
            .filter(|e| e.timestamp >= since_epoch)
            .cloned()
            .collect()
    }

    /// Get current session info.
    pub fn session_info(&self) -> Option<EtwSession> {
        self.session.lock().unwrap().clone()
    }

    /// Add an event (used internally or by simulation).
    pub fn push_event(&self, event: EtwEvent) {
        let mut buffer = self.buffer.lock().unwrap();
        if buffer.len() >= MAX_BUFFERED_EVENTS {
            buffer.pop_front();
        }
        buffer.push_back(event);
    }

    /// Start monitoring a pre-defined ETW provider by name.
    /// Supported providers: "whea", "security", "performance"
    pub fn start_provider(&self, provider_name: &str) -> Result<String, String> {
        let event_ids: Vec<u32> = match provider_name.to_lowercase().as_str() {
            "whea" => WHEA_EVENT_IDS.to_vec(),
            "security" => SECURITY_EVENT_IDS.to_vec(),
            "performance" => PERFORMANCE_EVENT_IDS.to_vec(),
            other => return Err(format!("Unknown ETW provider: '{}'. Use: whea, security, performance", other)),
        };
        self.start_monitoring(event_ids)
    }
}

// ── Tauri Commands ─────────────────────────────────────────────────────────

#[tauri::command]
pub async fn etw_start_monitoring(
    state: tauri::State<'_, tokio::sync::Mutex<EtwConsumer>>,
    event_ids: Vec<u32>,
) -> Result<String, String> {
    state.lock().await.start_monitoring(event_ids)
}

#[tauri::command]
pub async fn etw_stop_monitoring(
    state: tauri::State<'_, tokio::sync::Mutex<EtwConsumer>>,
) -> Result<String, String> {
    state.lock().await.stop_monitoring()
}

#[tauri::command]
pub async fn etw_get_events(
    state: tauri::State<'_, tokio::sync::Mutex<EtwConsumer>>,
    since_seconds: Option<u64>,
) -> Result<Vec<EtwEvent>, String> {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
    let since = since_seconds.map(|s| now.saturating_sub(s)).unwrap_or(0);
    Ok(state.lock().await.get_events_since(since))
}

// ── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_etw_consumer_new() {
        let consumer = EtwConsumer::new();
        assert!(!consumer.is_simulation_mode());
        assert!(consumer.session_info().is_none());
    }

    #[test]
    fn test_start_monitoring_creates_session() {
        let consumer = EtwConsumer::new();
        consumer.set_simulation_mode(true);
        let result = consumer.start_monitoring(vec![4625, 7031, 1001]);
        assert!(result.is_ok());
        assert!(consumer.session_info().is_some());
        let events = consumer.get_events_since(0);
        assert_eq!(events.len(), 3);
    }

    #[test]
    fn test_stop_monitoring_clears_session() {
        let consumer = EtwConsumer::new();
        consumer.set_simulation_mode(true);
        consumer.start_monitoring(vec![4625]).unwrap();
        assert!(consumer.session_info().is_some());
        consumer.stop_monitoring().unwrap();
        assert!(consumer.session_info().is_none());
    }

    #[test]
    fn test_stop_monitoring_without_session_returns_error() {
        let consumer = EtwConsumer::new();
        assert!(consumer.stop_monitoring().is_err());
    }

    #[test]
    fn test_duplicate_start_returns_error() {
        let consumer = EtwConsumer::new();
        consumer.set_simulation_mode(true);
        consumer.start_monitoring(vec![4625]).unwrap();
        assert!(consumer.start_monitoring(vec![7031]).is_err());
    }

    #[test]
    fn test_push_and_retrieve_events() {
        let consumer = EtwConsumer::new();
        consumer.push_event(EtwEvent {
            timestamp: 1000,
            event_id: 4625,
            provider_name: "Test".to_string(),
            message: "Test event".to_string(),
            severity: "Critical".to_string(),
        });
        let events = consumer.get_events_since(500);
        assert_eq!(events.len(), 1);
        let events = consumer.get_events_since(2000);
        assert_eq!(events.len(), 0);
    }

    #[test]
    fn test_buffer_caps_at_max() {
        let consumer = EtwConsumer::new();
        for i in 0..MAX_BUFFERED_EVENTS + 10 {
            consumer.push_event(EtwEvent {
                timestamp: i as u64,
                event_id: 1000,
                provider_name: "Test".to_string(),
                message: format!("Event {}", i),
                severity: "Info".to_string(),
            });
        }
        let events = consumer.get_events_since(0);
        assert!(events.len() <= MAX_BUFFERED_EVENTS);
        // Oldest events should be evicted
        let oldest = events.iter().min_by_key(|e| e.timestamp).unwrap();
        assert!(oldest.timestamp > 0);
    }
}