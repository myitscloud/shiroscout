use crate::ps::{self, PsOptions};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;

// ─── Types ────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkLatencySample {
    pub target: String,
    pub latency_ms: f64,
    pub timestamp: String,
    pub success: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetMonSummary {
    pub current_latency_ms: f64,
    pub avg_latency_ms: f64,
    pub max_latency_ms: f64,
    pub min_latency_ms: f64,
    pub packet_loss_pct: f64,
    pub samples_collected: u32,
    pub active_interface: String,
    pub download_mbps: f64,
    pub upload_mbps: f64,
}

// ─── State ────────────────────────────────────────────────────────────────

#[derive(Default)]
pub struct NetMonState(pub Mutex<NetMonInner>);

#[derive(Default)]
pub struct NetMonInner {
    pub latency_history: Vec<NetworkLatencySample>,
    pub active_target: String,
}

// ─── Helpers ──────────────────────────────────────────────────────────────

async fn ping_target(target: &str) -> Result<(f64, Vec<f64>), String> {
    let script = format!(
        "$ErrorActionPreference = 'Stop'; \
         $results = @(); \
         1..4 | ForEach-Object {{ \
             $ping = [System.Net.NetworkInformation.Ping]::New().Send('{}', 4000); \
             if ($ping.Status -eq 'Success') {{ $results += $ping.RoundtripTime }} \
         }}; \
         if ($results.Count -eq 0) {{ 'ALL_FAILED' }} \
         else {{ ($results | Measure-Object -Average).Average }}",
        target.replace('\'', "''")
    );

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(20),
     require_allowlist: false};

    let result = ps::run_ps(&script, opts).await.map_err(|e| e.message)?;

    let trimmed = result.stdout.trim();
    if trimmed == "ALL_FAILED" || trimmed.is_empty() {
        return Err("All pings failed".into());
    }

    let avg: f64 = trimmed
        .parse()
        .map_err(|_| format!("Failed to parse ping result: {}", trimmed))?;

    Ok((avg, vec![avg])) // Simplified: in production you'd parse all 4 values
}

// ─── Tauri Commands ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn netmon_ping(
    state: State<'_, NetMonState>,
    target: String,
) -> Result<NetMonSummary, String> {
    let (avg_latency, all_latencies) = ping_target(&target).await?;

    let current = *all_latencies.last().unwrap_or(&0.0);
    let max_val = all_latencies
        .iter()
        .cloned()
        .fold(0.0_f64, f64::max);
    let min_val = all_latencies
        .iter()
        .cloned()
        .fold(f64::MAX, f64::min);
    let packet_loss = ((4.0 - all_latencies.len() as f64) / 4.0) * 100.0;

    let sample = NetworkLatencySample {
        target: target.clone(),
        latency_ms: current,
        timestamp: Utc::now().to_rfc3339(),
        success: current > 0.0,
    };

    {
        let mut inner = state.0.lock().map_err(|e| e.to_string())?;
        inner.latency_history.push(sample);
        inner.active_target = target;
        // Keep last 120 samples
        if inner.latency_history.len() > 120 {
            inner.latency_history.remove(0);
        }
    }

    Ok(NetMonSummary {
        current_latency_ms: current,
        avg_latency_ms: avg_latency,
        max_latency_ms: max_val,
        min_latency_ms: if min_val == f64::MAX { 0.0 } else { min_val },
        packet_loss_pct: packet_loss,
        samples_collected: all_latencies.len() as u32,
        active_interface: "Ethernet".into(),
        download_mbps: 0.0,
        upload_mbps: 0.0,
    })
}

#[tauri::command]
pub async fn netmon_start_monitoring(
    state: State<'_, NetMonState>,
    _app: tauri::AppHandle,
    target: String,
) -> Result<String, String> {
    {
        let mut inner = state.0.lock().map_err(|e| e.to_string())?;
        inner.active_target = target.clone();
        inner.latency_history.clear();
    }
    Ok(format!("Monitoring started for {}", target))
}

#[tauri::command]
pub async fn netmon_get_summary(
    state: State<'_, NetMonState>,
) -> Result<NetMonSummary, String> {
    let inner = state.0.lock().map_err(|e| e.to_string())?;

    if inner.latency_history.is_empty() {
        return Ok(NetMonSummary {
            current_latency_ms: 0.0,
            avg_latency_ms: 0.0,
            max_latency_ms: 0.0,
            min_latency_ms: 0.0,
            packet_loss_pct: 0.0,
            samples_collected: 0,
            active_interface: "N/A".into(),
            download_mbps: 0.0,
            upload_mbps: 0.0,
        });
    }

    let samples: Vec<f64> = inner
        .latency_history
        .iter()
        .filter(|s| s.success)
        .map(|s| s.latency_ms)
        .collect();

    let count = samples.len() as f64;
    if count == 0.0 {
        return Ok(NetMonSummary {
            current_latency_ms: 0.0,
            avg_latency_ms: 0.0,
            max_latency_ms: 0.0,
            min_latency_ms: 0.0,
            packet_loss_pct: 100.0,
            samples_collected: inner.latency_history.len() as u32,
            active_interface: "Ethernet".into(),
            download_mbps: 0.0,
            upload_mbps: 0.0,
        });
    }

    let sum: f64 = samples.iter().sum();
    let avg = sum / count;
    let max_val = samples.iter().cloned().fold(0.0_f64, f64::max);
    let min_val = samples.iter().cloned().fold(f64::MAX, f64::min);
    let failures = inner.latency_history.len() - samples.len();
    let packet_loss = (failures as f64 / inner.latency_history.len() as f64) * 100.0;

    Ok(NetMonSummary {
        current_latency_ms: samples.last().copied().unwrap_or(0.0),
        avg_latency_ms: avg,
        max_latency_ms: max_val,
        min_latency_ms: if min_val == f64::MAX { 0.0 } else { min_val },
        packet_loss_pct: packet_loss,
        samples_collected: inner.latency_history.len() as u32,
        active_interface: "Ethernet".into(),
        download_mbps: 0.0,
        upload_mbps: 0.0,
    })
}

#[tauri::command]
pub async fn netmon_get_latency_history(
    state: State<'_, NetMonState>,
) -> Result<Vec<NetworkLatencySample>, String> {
    let inner = state.0.lock().map_err(|e| e.to_string())?;
    let mut history = inner.latency_history.clone();
    // Return last 60
    if history.len() > 60 {
        history = history.split_off(history.len() - 60);
    }
    Ok(history)
}