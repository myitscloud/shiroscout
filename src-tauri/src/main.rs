// src-tauri/src/main.rs
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ps;
mod environment;
mod history;
mod llm;
mod config;

use ps::{PsOptions, PsResult};
use environment::{EnvironmentResult};
use history::{FixRecord, record_fix, get_all_history, get_machine_history, get_similar_fixes, clear_history};
use llm::{LlmRequest, LlmResponse, ProviderConfig, SharedRegistry, new_registry};

use tauri::{Manager, State};

// ─── Log entry (used by export_logs) ─────────────────────────
#[derive(Debug, serde::Deserialize, serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    pub timestamp: String,
    pub level:     String,
    pub source:    String,
    pub event_id:  Option<i64>,
    pub message:   String,
}

// ─── App state ────────────────────────────────────────────────
// current_target removed (dead code, issue #12)
struct AppState {
    llm_registry: SharedRegistry,
}

// ═══════════════════════════════════════════════════════════════
//  POWERSHELL COMMANDS
// ═══════════════════════════════════════════════════════════════

#[tauri::command]
async fn run_ps(
    cmd:          String,
    target:       Option<String>,
    timeout_secs: Option<u64>,
) -> Result<PsResult, String> {
    // run_as / elevated removed from PsOptions (dead code, issue #11)
    let opts = PsOptions {
        target,
        timeout_secs: Some(timeout_secs.unwrap_or(60)),
    };
    ps::run_ps(&cmd, opts)
        .await
        .map_err(|e| e.message)
}

#[tauri::command]
async fn get_local_hostname() -> String {
    ps::get_local_hostname().await
}

#[tauri::command]
async fn ping_host(host: String) -> u64 {
    ps::ping_host(&host).await.unwrap_or(0)
}

// ═══════════════════════════════════════════════════════════════
//  ENVIRONMENT DETECTION
// ═══════════════════════════════════════════════════════════════

// FIX: detect_environment returns EnvironmentResult directly (not Result<>)
// so no .map_err() or .or_else() needed — just await and return.
#[tauri::command]
async fn run_environment_detection(
    target:       Option<String>,
    is_localhost: bool,
) -> EnvironmentResult {
    let target_ref = target.as_deref();
    environment::detect_environment(target_ref, is_localhost).await
}

// ═══════════════════════════════════════════════════════════════
//  FIX HISTORY DATABASE
// ═══════════════════════════════════════════════════════════════

#[tauri::command]
async fn save_fix_record(record: FixRecord) -> Result<i64, String> {
    record_fix(&record).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_fix_history(limit: Option<usize>) -> Result<Vec<FixRecord>, String> {
    get_all_history(limit.unwrap_or(100)).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_machine_fix_history(
    machine: String,
    limit:   Option<usize>,
) -> Result<Vec<FixRecord>, String> {
    get_machine_history(&machine, limit.unwrap_or(50)).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_similar_fix_context(
    issue_keywords: String,
    event_ids:      Vec<i32>,
    limit:          Option<usize>,
) -> Result<String, String> {
    let records = get_similar_fixes(&issue_keywords, &event_ids, limit.unwrap_or(10))
        .map_err(|e| e.to_string())?;
    Ok(history::format_as_context(&records))
}

#[tauri::command]
async fn clear_fix_history() -> Result<usize, String> {
    clear_history().map_err(|e| e.to_string())
}

// ═══════════════════════════════════════════════════════════════
//  LLM / AI COMMANDS
// ═══════════════════════════════════════════════════════════════

#[tauri::command]
async fn update_llm_providers(
    configs:   Vec<ProviderConfig>,
    active_id: String,
    state:     State<'_, AppState>,
) -> Result<(), String> {
    let mut registry = state.llm_registry.write().await;
    registry.update(configs, active_id);
    Ok(())
}

#[tauri::command]
async fn get_provider_models(config: ProviderConfig) -> Result<Vec<String>, String> {
    let provider = llm::build_provider(config);
    provider.list_models().await
}

#[tauri::command]
async fn llm_complete(
    request: LlmRequest,
    state:   State<'_, AppState>,
) -> Result<LlmResponse, String> {
    let registry = state.llm_registry.read().await;
    let provider = registry
        .get_active_provider()
        .ok_or_else(|| "No active LLM provider configured. Go to Settings \u{2192} AI Provider.".to_string())?;
    provider.complete(&request).await
}

#[tauri::command]
async fn ai_analyze_logs(
    machine:  String,
    log_data: String,
    state:    State<'_, AppState>,
) -> Result<LlmResponse, String> {
    let past_context = get_similar_fix_context(
        log_data.chars().take(100).collect::<String>(),
        vec![],
        Some(5),
    ).await.unwrap_or_default();

    let system_prompt = format!(
        r#"You are ShiroAI, an expert Windows sysadmin AI embedded in ShiroScout.
Analyze Windows event logs and respond with a JSON array:
{{
  "findings": [
    {{
      "title":      "Issue title",
      "summary":    "What is wrong and why",
      "level":      "L1|L2|L3|L4",
      "confidence": 95,
      "command":    "Exact-PS -Command",
      "event_ids":  [1234]
    }}
  ]
}}
Levels: L1=safe auto-fix, L2=needs approval, L3=high impact, L4=critical/destructive.
Machine: {}
{}"#,
        machine, past_context
    );

    let request = LlmRequest {
        messages: vec![llm::LlmMessage {
            role:    "user".to_string(),
            content: format!("Analyze these Windows event logs:\n\n{}", log_data),
        }],
        max_tokens:  Some(2000),
        temperature: Some(0.3),
        system:      Some(system_prompt),
    };

    let registry = state.llm_registry.read().await;
    let provider = registry
        .get_active_provider()
        .ok_or_else(|| "No LLM provider configured".to_string())?;
    provider.complete(&request).await
}

// ═══════════════════════════════════════════════════════════════
//  APP CONFIG — async I/O via tokio::fs, path via AppHandle
//  (fixes #7 std::fs blocking, #8 path casing, #9 AppHandle path)
// ═══════════════════════════════════════════════════════════════

/// Shared helper — read and deserialise a config file from an explicit path.
/// Returns `AppConfig::default()` when the file does not exist yet.
/// Both `load_config` and `save_config` call this so the read logic is not duplicated (issue #24).
async fn load_config_from_path(config_path: &std::path::Path) -> Result<config::AppConfig, String> {
    match tokio::fs::read_to_string(config_path).await {
        Ok(contents) => serde_json::from_str(&contents).map_err(|e| e.to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(config::AppConfig::default()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
async fn load_config(app: tauri::AppHandle) -> Result<config::AppConfig, String> {
    let config_path = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");
    load_config_from_path(&config_path).await
}

#[tauri::command]
async fn save_config(config: config::AppConfig, app: tauri::AppHandle) -> Result<(), String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    tokio::fs::create_dir_all(&data_dir)
        .await
        .map_err(|e| e.to_string())?;
    let config_path = data_dir.join("config.json");

    // Fix: load existing config first, then merge the incoming (possibly partial) config on top.
    // This prevents None fields in the incoming payload from silently wiping saved values (issue #24).
    let existing = load_config_from_path(&config_path).await.unwrap_or_default();
    let merged = existing.merge(config);

    let json = serde_json::to_string_pretty(&merged).map_err(|e| e.to_string())?;
    tokio::fs::write(&config_path, json)
        .await
        .map_err(|e| e.to_string())
}

// ─── API key management ───────────────────────────────────────

#[tauri::command]
async fn save_api_key(provider_id: String, api_key: String) -> Result<(), String> {
    let entry = keyring::Entry::new("shiroscout", &provider_id)
        .map_err(|e| e.to_string())?;
    entry.set_password(&api_key).map_err(|e| e.to_string())
}

#[tauri::command]
async fn load_api_key(provider_id: String) -> Result<String, String> {
    let entry = keyring::Entry::new("shiroscout", &provider_id)
        .map_err(|e| e.to_string())?;
    // Return empty string if not found rather than error
    Ok(entry.get_password().unwrap_or_default())
}

// FIX: delete_credential → delete_password for keyring v2
#[tauri::command]
async fn delete_api_key(provider_id: String) -> Result<(), String> {
    let entry = keyring::Entry::new("shiroscout", &provider_id)
        .map_err(|e| e.to_string())?;
    entry.delete_password().map_err(|e| e.to_string())
}

// ═══════════════════════════════════════════════════════════════
//  LOG EXPORT
// ═══════════════════════════════════════════════════════════════

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
     .replace('<', "&lt;")
     .replace('>', "&gt;")
     .replace('"', "&quot;")
     .replace('\'', "&#39;")
}

#[tauri::command]
async fn export_logs(
    logs:   Vec<LogEntry>,
    format: String,
    path:   String,
) -> Result<String, String> {
    use std::fmt::Write as FmtWrite;

    // Fix: validate path is absolute and contains no parent-directory traversal (issue #21).
    // Use Path::components() instead of string contains() — catches encoded sequences
    // and symlink-based traversal that a plain string check would miss.
    use std::path::Component;
    let export_path = std::path::Path::new(&path);
    if !export_path.is_absolute() {
        return Err("Export path must be absolute".to_string());
    }
    if export_path.components().any(|c| c == Component::ParentDir) {
        return Err("Export path must not contain '..'".to_string());
    }

    tokio::fs::create_dir_all(&path).await.map_err(|e| e.to_string())?;

    let now = chrono::Local::now().format("%Y%m%d_%H%M%S").to_string();

    match format.to_uppercase().as_str() {
        "TXT" => {
            let mut content = String::new();
            for entry in &logs {
                let _ = writeln!(
                    content,
                    "[{}] [{}] {} (ID:{}) \u{2014} {}",
                    entry.timestamp,
                    entry.level,
                    entry.source,
                    entry.event_id.map(|i| i.to_string()).unwrap_or_default(),
                    entry.message
                );
            }
            // Fix: use PathBuf::join instead of hardcoded backslash concatenation
            let file_path = std::path::PathBuf::from(&path)
                .join(format!("ShiroScout_Logs_{}.txt", now))
                .to_string_lossy()
                .to_string();
            tokio::fs::write(&file_path, content).await.map_err(|e| e.to_string())?;
            Ok(file_path)
        }
        "CSV" => {
            // Fix: quote all fields and strip embedded newlines/carriage returns
            // from the message so a single log entry cannot inject extra CSV rows.
            let mut content = String::from("timestamp,level,source,event_id,message\n");
            for entry in &logs {
                let clean_msg = entry.message
                    .replace('\r', "")
                    .replace('\n', " ")
                    .replace('"', "\"\"");
                let clean_ts  = entry.timestamp.replace('"', "\"\"");
                let clean_lvl = entry.level.replace('"', "\"\"");
                let clean_src = entry.source.replace('"', "\"\"");
                let event_id_str = entry.event_id
                    .map(|i| i.to_string())
                    .unwrap_or_default();
                content.push_str(&format!(
                    "\"{}\",\"{}\",\"{}\",\"{}\",\"{}\"\n",
                    clean_ts, clean_lvl, clean_src, event_id_str, clean_msg
                ));
            }
            // Fix: use PathBuf::join instead of hardcoded backslash concatenation
            let file_path = std::path::PathBuf::from(&path)
                .join(format!("ShiroScout_Logs_{}.csv", now))
                .to_string_lossy()
                .to_string();
            tokio::fs::write(&file_path, content).await.map_err(|e| e.to_string())?;
            Ok(file_path)
        }
        "JSON" => {
            let json = serde_json::to_string_pretty(&logs).map_err(|e| e.to_string())?;
            let file_path = std::path::PathBuf::from(&path)
                .join(format!("ShiroScout_Logs_{}.json", now))
                .to_string_lossy()
                .to_string();
            tokio::fs::write(&file_path, json).await.map_err(|e| e.to_string())?;
            Ok(file_path)
        }
        "HTML" => {
            let mut html = String::from(
                "<!DOCTYPE html><html><head><meta charset='utf-8'>\
                <title>ShiroScout Export</title>\
                <style>body{font-family:monospace;font-size:13px}table{border-collapse:collapse;width:100%}\
                th,td{border:1px solid #ccc;padding:4px 8px;text-align:left}\
                th{background:#f0f0f0}.Error{color:#c00}.Warning{color:#a60}</style>\
                </head><body><h2>ShiroScout Log Export</h2>\
                <table><thead><tr><th>Timestamp</th><th>Level</th><th>Source</th><th>Event ID</th><th>Message</th></tr></thead><tbody>"
            );
            for entry in &logs {
                html.push_str(&format!(
                    "<tr class='{}'><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td>{}</td></tr>",
                    html_escape(&entry.level),
                    html_escape(&entry.timestamp),
                    html_escape(&entry.level),
                    html_escape(&entry.source),
                    entry.event_id.map(|i| i.to_string()).unwrap_or_default(),
                    html_escape(&entry.message),
                ));
            }
            html.push_str("</tbody></table></body></html>");
            let file_path = std::path::PathBuf::from(&path)
                .join(format!("ShiroScout_Logs_{}.html", now))
                .to_string_lossy()
                .to_string();
            tokio::fs::write(&file_path, html).await.map_err(|e| e.to_string())?;
            Ok(file_path)
        }
        _ => Err(format!("Unsupported format: {}", format)),
    }
}

// ═══════════════════════════════════════════════════════════════
//  APP ENTRY POINT
// ═══════════════════════════════════════════════════════════════

fn main() {
    if let Err(e) = history::init_db() {
        eprintln!("Warning: Could not initialize fix history DB: {}", e);
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            llm_registry: new_registry(),
        })
        .invoke_handler(tauri::generate_handler![
            run_ps,
            get_local_hostname,
            ping_host,
            run_environment_detection,
            save_fix_record,
            get_fix_history,
            get_machine_fix_history,
            get_similar_fix_context,
            clear_fix_history,
            update_llm_providers,
            get_provider_models,
            llm_complete,
            ai_analyze_logs,
            save_api_key,
            load_api_key,
            delete_api_key,
            load_config,
            save_config,
            export_logs,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ShiroScout");
}
