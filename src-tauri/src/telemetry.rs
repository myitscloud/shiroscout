// src-tauri/src/telemetry.rs
// A-7: Local usage telemetry — tracks command invocations, errors, and app events.
// Data is stored in-memory and can be exported for diagnostics. No network transmission.
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

static TELEMETRY: once_cell::sync::Lazy<TelemetryCollector> =
    once_cell::sync::Lazy::new(|| TelemetryCollector::new());

/// A single telemetry event.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryEvent {
    pub event_type: String,
    pub name: String,
    pub duration_ms: u64,
    pub success: bool,
    pub timestamp: u64,
    pub error: String,
}

/// Aggregate counter for a specific metric.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MetricCounter {
    pub count: u64,
    pub error_count: u64,
    pub total_duration_ms: u64,
}

/// Full telemetry report.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryReport {
    pub events: Vec<TelemetryEvent>,
    pub metrics: HashMap<String, MetricCounter>,
    pub uptime_seconds: u64,
    pub total_events: usize,
}

/// In-memory telemetry collector.
pub struct TelemetryCollector {
    events: Mutex<Vec<TelemetryEvent>>,
    start_time: std::time::Instant,
}

impl TelemetryCollector {
    pub fn new() -> Self {
        Self {
            events: Mutex::new(Vec::new()),
            start_time: std::time::Instant::now(),
        }
    }

    pub fn record(&self, event_type: &str, name: &str, duration_ms: u64, success: bool, error: String) {
        if !crate::feature_flags::feature_enabled("telemetry") {
            return;
        }
        let event = TelemetryEvent {
            event_type: event_type.to_string(),
            name: name.to_string(),
            duration_ms,
            success,
            timestamp: SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs(),
            error,
        };
        if let Ok(mut events) = self.events.lock() {
            events.push(event);
            if events.len() > 10_000 { events.remove(0); }
        }
    }

    pub fn report(&self) -> TelemetryReport {
        let events = self.events.lock().unwrap_or_else(|e| e.into_inner());
        let mut metrics: HashMap<String, MetricCounter> = HashMap::new();
        for event in events.iter() {
            let entry = metrics.entry(event.name.clone()).or_insert(MetricCounter {
                count: 0, error_count: 0, total_duration_ms: 0,
            });
            entry.count += 1;
            entry.total_duration_ms += event.duration_ms;
            if !event.success { entry.error_count += 1; }
        }
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_telemetry_collector_new_empty() {
        let collector = TelemetryCollector::new();
        assert_eq!(collector.report().total_events, 0);
    }

    #[test]
    fn test_telemetry_record_event() {
        let collector = TelemetryCollector::new();
        collector.record("command", "run_ps", 1500, true, String::new());
        assert_eq!(collector.report().total_events, 1);
    }

    #[test]
    fn test_telemetry_aggregates_metrics() {
        let collector = TelemetryCollector::new();
        collector.record("command", "run_ps", 100, true, String::new());
        collector.record("command", "run_ps", 200, false, "timeout".to_string());
        collector.record("command", "health_check", 50, true, String::new());
        let report = collector.report();
        assert_eq!(report.total_events, 3);
        let ps = report.metrics.get("run_ps").unwrap();
        assert_eq!(ps.count, 2);
        assert_eq!(ps.error_count, 1);
        assert_eq!(ps.total_duration_ms, 300);
    }

    #[test]
    fn test_telemetry_reset_clears() {
        let collector = TelemetryCollector::new();
        collector.record("command", "test", 0, true, String::new());
        collector.reset();
        assert_eq!(collector.report().total_events, 0);
    }

    #[test]
    fn test_telemetry_caps_at_10000() {
        let collector = TelemetryCollector::new();
        for i in 0..15_000 {
            collector.record("test", &format!("evt_{}", i), 0, true, String::new());
        }
        assert_eq!(collector.report().total_events, 10_000);
    }
}

        TelemetryReport {
            events: events.clone(),
            metrics,
            uptime_seconds: self.start_time.elapsed().as_secs(),
            total_events: events.len(),
        }
    }

    pub fn reset(&self) {
        if let Ok(mut events) = self.events.lock() { events.clear(); }
    }
}

pub fn record_event(event_type: &str, name: &str, duration_ms: u64, success: bool, error: String) {
    TELEMETRY.record(event_type, name, duration_ms, success, error);
}

pub fn get_report() -> TelemetryReport { TELEMETRY.report() }
pub fn reset_telemetry() { TELEMETRY.reset(); }
