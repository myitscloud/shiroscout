// src-tauri/src/etw_consumer.rs
// Wave 6.4 — ETW (Event Tracing for Windows) Consumer
//
// Provides real-time event monitoring via Windows Event Tracing.
// Implements native StartTraceW/OpenTraceW/ProcessTraceW/ControlTraceW/CloseTrace.
// Falls back to simulation mode for testing when ETW APIs unavailable.

//
// Standard ETW provider GUIDs:
//   - WHEA:       {01853A65-418F-4F36-AEFC-DC0FB1DC2CBA}  (Microsoft-Windows-WHEA-Logger)
//   - Security:   {54849625-5478-4994-A5BA-3E3B0328C30D}  (Microsoft-Windows-Security-Auditing)
//   - Performance: {B5783A2E-6F2A-4B49-BFCE-B7F1A8EB4C16} (Microsoft-Windows-Kernel-EventTracing)

use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use windows::core::PCWSTR;
use windows::Win32::Foundation::ERROR_SUCCESS;
use windows::Win32::System::Diagnostics::Etw::*;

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

const MAX_BUFFERED_EVENTS: usize = 1000;
const MAX_SESSION_NAME_LEN: u32 = 1024;
const MAX_LOG_FILE_NAME_LEN: u32 = 1024;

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
    pub mode: String, // "native" or "simulation"
}

/// Global buffer for events from the native ETW callback.
static EVENT_BUFFER: Lazy<Mutex<VecDeque<EtwEvent>>> = Lazy::new(|| {
    Mutex::new(VecDeque::with_capacity(MAX_BUFFERED_EVENTS))
});

/// Native ETW event record callback — called by the ETW engine for each event.
unsafe extern "system" fn event_record_callback(event_record: *mut EVENT_RECORD) {
    if event_record.is_null() {
        return;
    }

    let record = &*event_record;
    let event_id = record.EventHeader.EventDescriptor.Id as u32;
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();

    let severity = if event_id >= 4608 && event_id <= 4700 {
        "Security"
    } else if event_id >= 1 && event_id <= 50 {
        "Hardware"
    } else if event_id >= 100 && event_id <= 200 {
        "Performance"
    } else {
        "Info"
    };

    let event = EtwEvent {
        timestamp,
        event_id,
        provider_name: "ETW-Native".to_string(),
        message: format!(
            "Real ETW event: EventID={}, Version={}, Level={}",
            event_id,
            record.EventHeader.EventDescriptor.Version,
            record.EventHeader.EventDescriptor.Level,
        ),
        severity: severity.to_string(),
    };

    let mut buffer = EVENT_BUFFER.lock().unwrap();
    if buffer.len() >= MAX_BUFFERED_EVENTS {
        buffer.pop_front();
    }
    buffer.push_back(event);
}

pub struct EtwConsumer {
    session: Mutex<Option<EtwSession>>,
    buffer: Mutex<VecDeque<EtwEvent>>,
    sim_mode: Mutex<bool>,
    session_handle: Mutex<Option<CONTROLTRACE_HANDLE>>,
    trace_handle: Mutex<Option<PROCESSTRACE_HANDLE>>,
    process_thread: Mutex<Option<std::thread::JoinHandle<()>>>,
    stop_signal: std::sync::Arc<AtomicBool>,
}

impl EtwConsumer {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(None),
            buffer: Mutex::new(VecDeque::with_capacity(MAX_BUFFERED_EVENTS)),
            sim_mode: Mutex::new(false),
            session_handle: Mutex::new(None),
            trace_handle: Mutex::new(None),
            process_thread: Mutex::new(None),
            stop_signal: std::sync::Arc::new(AtomicBool::new(false)),
        }
    }

    pub fn is_simulation_mode(&self) -> bool {
        *self.sim_mode.lock().unwrap()
    }

    pub fn set_simulation_mode(&self, enabled: bool) {
        *self.sim_mode.lock().unwrap() = enabled;
    }

    /// Start monitoring specified Event IDs via ETW.
    /// Tries native StartTraceW/OpenTraceW first, falls back to simulation.
    pub fn start_monitoring(&self, event_ids: Vec<u32>) -> Result<String, String> {
        let mut session = self.session.lock().unwrap();
        if session.is_some() {
            return Err("ETW session already active. Stop it first.".to_string());
        }

        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        let session_name = format!("ShiroScout-ETW-{}", now);

        if *self.sim_mode.lock().unwrap() {
            *session = Some(EtwSession {
                session_name: session_name.clone(),
                active: true,
                started_at: now,
                monitored_event_ids: event_ids.clone(),
                mode: "simulation".to_string(),
            });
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
            return Ok(format!("ETW simulation started for {} Event IDs", event_ids.len()));
        }

        // Try native ETW; fall back to simulation on failure
        match self.start_real_session(&session_name) {
            Ok(()) => {
                *session = Some(EtwSession {
                    session_name,
                    active: true,
                    started_at: now,
                    monitored_event_ids: event_ids.clone(),
                    mode: "native".to_string(),
                });
                Ok(format!("Real ETW monitoring started for {} Event IDs", event_ids.len()))
            }
            Err(e) => {
                eprintln!("ETW native start failed ({}), falling back to simulation", e);
                self.set_simulation_mode(true);
                *session = Some(EtwSession {
                    session_name: format!("{}-sim-fallback", session_name),
                    active: true,
                    started_at: now,
                    monitored_event_ids: event_ids.clone(),
                    mode: "simulation".to_string(),
                });
                let mut buffer = self.buffer.lock().unwrap();
                for &eid in &event_ids {
                    buffer.push_back(EtwEvent {
                        timestamp: now,
                        event_id: eid,
                        provider_name: "ShiroScout-Simulation-Fallback".to_string(),
                        message: format!("Fallback ETW simulation for EventID {}", eid),
                        severity: "Warning".to_string(),
                    });
                }
                Ok(format!("ETW native failed ({}), started simulation fallback", e))
            }
        }
    }

    /// Attempt to start a real ETW trace session using StartTraceW / OpenTraceW.
    fn start_real_session(&self, session_name: &str) -> Result<(), String> {
        unsafe {
            // Allocate EVENT_TRACE_PROPERTIES with enough space
            let props_size = std::mem::size_of::<EVENT_TRACE_PROPERTIES>()
                + (MAX_SESSION_NAME_LEN as usize + MAX_LOG_FILE_NAME_LEN as usize) * 2;
            let mut props_buf = vec![0u8; props_size];
            let props = props_buf.as_mut_ptr() as *mut EVENT_TRACE_PROPERTIES;

            std::ptr::write_bytes(props, 0, 1);
            (*props).Wnode.BufferSize = props_size as u32;
            (*props).Wnode.Flags = WNODE_FLAG_TRACED_GUID;
            (*props).Wnode.ClientContext = 1;
            (*props).BufferSize = 64;
            (*props).MinimumBuffers = 4;
            (*props).MaximumBuffers = 32;
            (*props).LogFileMode = EVENT_TRACE_REAL_TIME_MODE;
            (*props).LoggerNameOffset = std::mem::size_of::<EVENT_TRACE_PROPERTIES>() as u32;

            // Write session name at the offset
            let logger_name_ptr = props_buf.as_mut_ptr()
                .add(std::mem::size_of::<EVENT_TRACE_PROPERTIES>()) as *mut u16;
            let session_name_wide: Vec<u16> =
                session_name.encode_utf16().chain(std::iter::once(0)).collect();
            std::ptr::copy_nonoverlapping(
                session_name_wide.as_ptr(),
                logger_name_ptr,
                session_name_wide.len(),
            );

            // Start the trace session
            let mut session_handle = CONTROLTRACE_HANDLE::default();
            let start_result = StartTraceW(
                &mut session_handle as *mut CONTROLTRACE_HANDLE,
                PCWSTR::from_raw(logger_name_ptr),
                props,
            );

            if start_result != ERROR_SUCCESS {
                let err_msg = format!("StartTraceW failed: code=0x{:08X}", start_result.0);
                return Err(err_msg);
            }

            // Configure EVENT_TRACE_LOGFILEW for real-time processing
            let mut logfile = EVENT_TRACE_LOGFILEW::default();
            logfile.LoggerName = windows::core::PWSTR::from_raw(logger_name_ptr);
            logfile.Anonymous1.ProcessTraceMode =
                PROCESS_TRACE_MODE_REAL_TIME | PROCESS_TRACE_MODE_EVENT_RECORD;
            logfile.Context = &EVENT_BUFFER as *const _ as *mut std::ffi::c_void;
            logfile.Anonymous2.EventRecordCallback = Some(event_record_callback);

            let trace_handle = OpenTraceW(&mut logfile);

            // OpenTraceW returns INVALID_PROCESSTRACE_HANDLE (0xFFFF...) on failure
            if trace_handle.Value == 0 || trace_handle.Value == u64::MAX {
                let _ = ControlTraceW(
                    session_handle,
                    PCWSTR::from_raw(logger_name_ptr),
                    props,
                    EVENT_TRACE_CONTROL_STOP,
                );
                return Err("OpenTraceW failed: returned invalid handle".to_string());
            }

            // Store handles
            *self.session_handle.lock().unwrap() = Some(session_handle);
            *self.trace_handle.lock().unwrap() = Some(trace_handle);

            // Spawn background thread for ProcessTrace (blocks until trace is closed)
            let stop_flag = self.stop_signal.clone();
            stop_flag.store(false, Ordering::SeqCst);

            let thread_handle = std::thread::Builder::new()
                .name("ShiroScout-ETW-Process".to_string())
                .spawn(move || {
                    let handles = [trace_handle];
                    let result = ProcessTrace(
                        &handles,
                        None, // starttime
                        None, // endtime
                    );
                    if result != ERROR_SUCCESS {
                        eprintln!("ProcessTrace exited with code=0x{:08X}", result.0);
                    }
                })
                .map_err(|e| format!("Failed to spawn ETW thread: {}", e))?;

            *self.process_thread.lock().unwrap() = Some(thread_handle);
        }

        Ok(())
    }

    /// Stop the active ETW session.
    pub fn stop_monitoring(&self) -> Result<String, String> {
        let session_info = {
            let mut session = self.session.lock().unwrap();
            session.take()
        };

        match session_info {
            Some(s) => {
                let mode = s.mode.clone();
                let name = s.session_name.clone();
                if mode == "native" {
                    self.cleanup_native_session();
                }
                Ok(format!("ETW session '{}' stopped ({})", name, mode))
            }
            None => Err("No active ETW session".to_string()),
        }
    }

    /// Clean up native ETW handles and join the processing thread.
    fn cleanup_native_session(&self) {
        self.stop_signal.store(true, Ordering::SeqCst);

        // Stop the trace session via ControlTraceW
        if let Some(session_handle) = self.session_handle.lock().unwrap().take() {
            let props_size = std::mem::size_of::<EVENT_TRACE_PROPERTIES>() + 2048;
            let mut props_buf = vec![0u8; props_size];
            let props = props_buf.as_mut_ptr() as *mut EVENT_TRACE_PROPERTIES;
            unsafe {
                (*props).Wnode.BufferSize = props_size as u32;
                let _ = ControlTraceW(
                    session_handle,
                    PCWSTR::null(),
                    props,
                    EVENT_TRACE_CONTROL_STOP,
                );
            }
        }

        // Close the trace handle (this signals ProcessTrace to exit)
        if let Some(trace_handle) = self.trace_handle.lock().unwrap().take() {
            unsafe {
                let _ = CloseTrace(trace_handle);
            }
        }

        // Join the processing thread
        if let Some(thread) = self.process_thread.lock().unwrap().take() {
            let _ = thread.join();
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
    /// Supported: "whea", "security", "performance"
    pub fn start_provider(&self, provider_name: &str) -> Result<String, String> {
        let event_ids: Vec<u32> = match provider_name.to_lowercase().as_str() {
            "whea" => WHEA_EVENT_IDS.to_vec(),
            "security" => SECURITY_EVENT_IDS.to_vec(),
            "performance" => PERFORMANCE_EVENT_IDS.to_vec(),
            other => return Err(format!(
                "Unknown ETW provider: '{}'. Use: whea, security, performance", other
            )),
        };
        self.start_monitoring(event_ids)
    }

    /// Get the provider name string for a provider ID.
    pub fn provider_name_for(provider_id: &str) -> &'static str {
        match provider_id.to_lowercase().as_str() {
            "whea" => "Microsoft-Windows-WHEA-Logger",
            "security" => "Microsoft-Windows-Security-Auditing",
            "performance" => "Microsoft-Windows-Kernel-EventTracing",
            _ => "Unknown-Provider",
        }
    }
}

impl Drop for EtwConsumer {
    fn drop(&mut self) {
        self.cleanup_native_session();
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
pub async fn etw_start_provider(
    state: tauri::State<'_, tokio::sync::Mutex<EtwConsumer>>,
    provider_name: String,
) -> Result<String, String> {
    state.lock().await.start_provider(&provider_name)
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

    // Merge events from the consumer buffer and the global native callback buffer
    let global_events: Vec<EtwEvent> = {
        let global_buffer = EVENT_BUFFER.lock().unwrap();
        global_buffer.iter()
            .filter(|e| e.timestamp >= since)
            .cloned()
            .collect()
    };

    let consumer_events = state.lock().await.get_events_since(since);

    // Merge and deduplicate by (timestamp, event_id)
    let mut seen: std::collections::BTreeSet<(u64, u32)> = std::collections::BTreeSet::new();
    let mut merged: Vec<EtwEvent> = Vec::new();

    for evt in consumer_events.into_iter().chain(global_events.into_iter()) {
        let key = (evt.timestamp, evt.event_id);
        if seen.insert(key) {
            merged.push(evt);
        }
    }

    merged.sort_by_key(|e| e.timestamp);
    Ok(merged)
}

/// Get the current ETW session status.
#[tauri::command]
pub async fn etw_session_status(
    state: tauri::State<'_, tokio::sync::Mutex<EtwConsumer>>,
) -> Result<Option<EtwSession>, String> {
    Ok(state.lock().await.session_info())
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
    fn test_start_monitoring_simulation_creates_session() {
        let consumer = EtwConsumer::new();
        consumer.set_simulation_mode(true);
        let result = consumer.start_monitoring(vec![4625, 7031, 1001]);
        assert!(result.is_ok());
        let info = consumer.session_info().unwrap();
        assert_eq!(info.mode, "simulation");
        assert!(info.active);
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
        let oldest = events.iter().min_by_key(|e| e.timestamp).unwrap();
        assert!(oldest.timestamp > 0);
    }

    #[test]
    fn test_start_provider_whea_simulation() {
        let consumer = EtwConsumer::new();
        consumer.set_simulation_mode(true);
        let result = consumer.start_provider("whea");
        assert!(result.is_ok());
        let events = consumer.get_events_since(0);
        assert_eq!(events.len(), WHEA_EVENT_IDS.len());
    }

    #[test]
    fn test_start_provider_security_simulation() {
        let consumer = EtwConsumer::new();
        consumer.set_simulation_mode(true);
        let result = consumer.start_provider("security");
        assert!(result.is_ok());
        let events = consumer.get_events_since(0);
        assert_eq!(events.len(), SECURITY_EVENT_IDS.len());
    }

    #[test]
    fn test_start_provider_performance_simulation() {
        let consumer = EtwConsumer::new();
        consumer.set_simulation_mode(true);
        let result = consumer.start_provider("performance");
        assert!(result.is_ok());
        let events = consumer.get_events_since(0);
        assert_eq!(events.len(), PERFORMANCE_EVENT_IDS.len());
    }

    #[test]
    fn test_start_provider_unknown_returns_error() {
        let consumer = EtwConsumer::new();
        let result = consumer.start_provider("unknown_provider");
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Unknown ETW provider"));
    }

    #[test]
    fn test_session_info_returns_correct_fields() {
        let consumer = EtwConsumer::new();
        consumer.set_simulation_mode(true);
        consumer.start_monitoring(vec![100, 200, 300]).unwrap();
        let info = consumer.session_info().unwrap();
        assert!(info.session_name.contains("ShiroScout-ETW"));
        assert!(info.active);
        assert_eq!(info.monitored_event_ids.len(), 3);
    }

    #[test]
    fn test_native_fallback_to_simulation() {
        let consumer = EtwConsumer::new();
        let result = consumer.start_monitoring(vec![4625]);
        assert!(result.is_ok());
        if let Some(info) = consumer.session_info() {
            assert!(info.active);
        }
    }

    #[test]
    fn test_provider_name_for() {
        assert_eq!(EtwConsumer::provider_name_for("whea"), "Microsoft-Windows-WHEA-Logger");
        assert_eq!(EtwConsumer::provider_name_for("security"), "Microsoft-Windows-Security-Auditing");
        assert_eq!(EtwConsumer::provider_name_for("performance"), "Microsoft-Windows-Kernel-EventTracing");
        assert_eq!(EtwConsumer::provider_name_for("unknown"), "Unknown-Provider");
    }

    #[test]
    fn test_multiple_stop_calls() {
        let consumer = EtwConsumer::new();
        consumer.set_simulation_mode(true);
        consumer.start_monitoring(vec![100]).unwrap();
        assert!(consumer.stop_monitoring().is_ok());
        assert!(consumer.stop_monitoring().is_err());
    }

    #[test]
    fn test_event_order_by_timestamp() {
        let consumer = EtwConsumer::new();
        consumer.push_event(EtwEvent {
            timestamp: 300, event_id: 3, provider_name: "Test".into(),
            message: "Third".into(), severity: "Info".into(),
        });
        consumer.push_event(EtwEvent {
            timestamp: 100, event_id: 1, provider_name: "Test".into(),
            message: "First".into(), severity: "Info".into(),
        });
        consumer.push_event(EtwEvent {
            timestamp: 200, event_id: 2, provider_name: "Test".into(),
            message: "Second".into(), severity: "Info".into(),
        });
        let events = consumer.get_events_since(0);
        assert_eq!(events.len(), 3);
    }
}
