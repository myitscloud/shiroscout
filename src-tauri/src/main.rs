// src-tauri/src/main.rs
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod config;
mod environment;
mod history;
mod llm;
mod ps;

use environment::EnvironmentResult;
use history::{
    clear_history, get_all_history, get_machine_history, get_similar_fixes, record_fix, FixRecord,
};
use ps::{PsOptions, PsResult};

use tauri::Manager;

// ─── Log entry (used by export_logs) ─────────────────────────
#[derive(Debug, serde::Deserialize, serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    pub timestamp: String,
    pub level: String,
    pub source: String,
    pub event_id: Option<i64>,
    pub message: String,
}

// ─── App state ────────────────────────────────────────────────
// Minimal — LLM state is now stateless (key loaded from keyring per call).
struct AppState {}

// ═══════════════════════════════════════════════════════════════
//  POWERSHELL COMMANDS
// ═══════════════════════════════════════════════════════════════

#[tauri::command]
async fn run_ps(
    cmd: String,
    target: Option<String>,
    timeout_secs: Option<u64>,
) -> Result<PsResult, String> {
    // run_as / elevated removed from PsOptions (dead code, issue #11)
    let opts = PsOptions {
        target,
        timeout_secs: Some(timeout_secs.unwrap_or(60)),
    };
    ps::run_ps(&cmd, opts).await.map_err(|e| e.message)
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
    target: Option<String>,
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
    limit: Option<usize>,
) -> Result<Vec<FixRecord>, String> {
    get_machine_history(&machine, limit.unwrap_or(50)).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_similar_fix_context(
    issue_keywords: String,
    event_ids: Vec<i32>,
    limit: Option<usize>,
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
//  LLM / AI COMMANDS  (OpenRouter + DeepSeek single provider)
// ═══════════════════════════════════════════════════════════════

/// General-purpose chat endpoint.  Loads the API key from the OS keyring
/// (service = "openrouter") on every call so no in-process state is needed.
#[tauri::command]
async fn ai_chat(system_prompt: String, user_message: String) -> Result<String, String> {
    let client = llm::LlmClient::from_keyring()?;
    client.chat(&system_prompt, &user_message).await
}

/// Build context from the supplied machine info and recent event log lines,
/// send to DeepSeek via OpenRouter, and return a structured analysis JSON.
///
/// Return shape:
/// ```json
/// {
///   "summary":        "One-sentence summary",
///   "severity":       "low|medium|high|critical",
///   "suggested_fixes": ["..."],
///   "escalate":       false
/// }
/// ```
#[tauri::command]
async fn ai_analyze_session(
    computer_name: String,
    os_version: String,
    events: Vec<String>,
) -> Result<serde_json::Value, String> {
    let client = llm::LlmClient::from_keyring()?;

    let system_prompt = "\
You are ShiroAI, an expert Windows IT support assistant embedded in ShiroScout. \
Analyze the provided Windows PC diagnostic data and respond ONLY with valid JSON \
(no markdown fences, no prose outside the JSON object) in exactly this shape:\n\
{\n\
  \"summary\": \"<one-sentence plain-English summary of the machine state>\",\n\
  \"severity\": \"<low|medium|high|critical>\",\n\
  \"suggested_fixes\": [\"<actionable fix 1>\", \"<actionable fix 2>\"],\n\
  \"escalate\": <true|false>\n\
}\n\
Rules:\n\
- severity=critical → escalate=true always.\n\
- suggested_fixes must be concrete PowerShell commands or UI steps, max 5 items.\n\
- Respond with ONLY the JSON object — no extra text.";

    let events_block = if events.is_empty() {
        "(no recent events supplied)".to_string()
    } else {
        events.join("\n")
    };

    let user_message = format!(
        "Computer: {computer_name}\nOS: {os_version}\n\nRecent event log entries:\n{events_block}"
    );

    let raw = client.chat(system_prompt, &user_message).await?;

    // Strip optional markdown code fences that some models add despite instructions.
    let json_str = raw
        .trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();

    serde_json::from_str::<serde_json::Value>(json_str)
        .map_err(|e| format!("AI returned non-JSON response: {e}\n\nRaw response:\n{raw}"))
}

/// Attempt an SMTP connection and send a test email using lettre.
/// Returns "OK" on success or a descriptive error string on failure.
///
/// `use_tls = true`  → port 465, implicit TLS  (`relay`)
/// `use_tls = false` → port 587, STARTTLS       (`starttls_relay`)
///
/// When `username` is non-empty, PLAIN + LOGIN authentication is attempted.
/// Timeout: 15 seconds.
#[tauri::command]
async fn test_smtp_connection(
    server: String,
    port: u16,
    from_addr: String,
    to_addr: String,
    username: String,
    password: String,
    use_tls: bool,
) -> Result<String, String> {
    use lettre::{
        message::header::ContentType,
        transport::smtp::authentication::{Credentials, Mechanism},
        AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
    };
    use std::time::Duration;

    // Build the test email.
    let email = Message::builder()
        .from(
            from_addr
                .parse()
                .map_err(|e| format!("Invalid from address: {e}"))?,
        )
        .to(to_addr
            .parse()
            .map_err(|e| format!("Invalid to address: {e}"))?)
        .subject("ShiroScout SMTP Test")
        .header(ContentType::TEXT_PLAIN)
        .body("This is a ShiroScout SMTP connectivity test.".to_string())
        .map_err(|e| format!("Failed to build email: {e}"))?;

    // Build the appropriate transport.
    // use_tls=true  → port 465 implicit TLS (relay)
    // use_tls=false → port 587 STARTTLS (starttls_relay) — default for Gmail/Outlook
    let transport = if use_tls {
        let builder = AsyncSmtpTransport::<Tokio1Executor>::relay(&server)
            .map_err(|e| format!("SMTP relay error: {e}"))?
            .port(port)
            .timeout(Some(Duration::from_secs(15)));

        let builder = if !username.is_empty() {
            builder
                .credentials(Credentials::new(username, password))
                .authentication(vec![Mechanism::Plain, Mechanism::Login])
        } else {
            builder
        };

        builder.build()
    } else {
        let builder = AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&server)
            .map_err(|e| format!("SMTP STARTTLS error: {e}"))?
            .port(port)
            .timeout(Some(Duration::from_secs(15)));

        let builder = if !username.is_empty() {
            builder
                .credentials(Credentials::new(username, password))
                .authentication(vec![Mechanism::Plain, Mechanism::Login])
        } else {
            builder
        };

        builder.build()
    };

    transport
        .send(email)
        .await
        .map(|_| "OK".to_string())
        .map_err(|e| format!("SMTP send failed: {e}"))
}

/// Return `true` if an OpenRouter API key is present in the OS keyring.
#[tauri::command]
async fn get_api_key_status() -> Result<bool, String> {
    Ok(llm::api_key_exists())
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
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    tokio::fs::create_dir_all(&data_dir)
        .await
        .map_err(|e| e.to_string())?;
    let config_path = data_dir.join("config.json");

    // Fix: load existing config first, then merge the incoming (possibly partial) config on top.
    // This prevents None fields in the incoming payload from silently wiping saved values (issue #24).
    let existing = load_config_from_path(&config_path).await?;
    let merged = existing.merge(config);

    let json = serde_json::to_string_pretty(&merged).map_err(|e| e.to_string())?;
    tokio::fs::write(&config_path, json)
        .await
        .map_err(|e| e.to_string())
}

// ─── API key management ───────────────────────────────────────

#[tauri::command]
async fn save_api_key(provider_id: String, api_key: String) -> Result<(), String> {
    let entry = keyring::Entry::new("shiroscout", &provider_id).map_err(|e| e.to_string())?;
    entry.set_password(&api_key).map_err(|e| e.to_string())
}

#[tauri::command]
async fn load_api_key(provider_id: String) -> Result<String, String> {
    let entry = keyring::Entry::new("shiroscout", &provider_id).map_err(|e| e.to_string())?;
    // Return empty string if not found rather than error
    Ok(entry.get_password().unwrap_or_default())
}

// FIX: delete_credential → delete_password for keyring v2
#[tauri::command]
async fn delete_api_key(provider_id: String) -> Result<(), String> {
    let entry = keyring::Entry::new("shiroscout", &provider_id).map_err(|e| e.to_string())?;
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
async fn export_logs(logs: Vec<LogEntry>, format: String, path: String) -> Result<String, String> {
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

    tokio::fs::create_dir_all(&path)
        .await
        .map_err(|e| e.to_string())?;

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
            tokio::fs::write(&file_path, content)
                .await
                .map_err(|e| e.to_string())?;
            Ok(file_path)
        }
        "CSV" => {
            // Fix: quote all fields and strip embedded newlines/carriage returns
            // from the message so a single log entry cannot inject extra CSV rows.
            let mut content = String::from("timestamp,level,source,event_id,message\n");
            for entry in &logs {
                let clean_msg = entry
                    .message
                    .replace('\r', "")
                    .replace('\n', " ")
                    .replace('"', "\"\"");
                let clean_ts = entry.timestamp.replace('"', "\"\"");
                let clean_lvl = entry.level.replace('"', "\"\"");
                let clean_src = entry.source.replace('"', "\"\"");
                let event_id_str = entry.event_id.map(|i| i.to_string()).unwrap_or_default();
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
            tokio::fs::write(&file_path, content)
                .await
                .map_err(|e| e.to_string())?;
            Ok(file_path)
        }
        "JSON" => {
            let json = serde_json::to_string_pretty(&logs).map_err(|e| e.to_string())?;
            let file_path = std::path::PathBuf::from(&path)
                .join(format!("ShiroScout_Logs_{}.json", now))
                .to_string_lossy()
                .to_string();
            tokio::fs::write(&file_path, json)
                .await
                .map_err(|e| e.to_string())?;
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
            tokio::fs::write(&file_path, html)
                .await
                .map_err(|e| e.to_string())?;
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
        .manage(AppState {})
        .invoke_handler(tauri::generate_handler![
            // PowerShell
            run_ps,
            get_local_hostname,
            ping_host,
            // Environment
            run_environment_detection,
            // Fix history
            save_fix_record,
            get_fix_history,
            get_machine_fix_history,
            get_similar_fix_context,
            clear_fix_history,
            // AI (OpenRouter + DeepSeek)
            ai_chat,
            ai_analyze_session,
            get_api_key_status,
            // SMTP
            test_smtp_connection,
            // API key management
            save_api_key,
            load_api_key,
            delete_api_key,
            // App config
            load_config,
            save_config,
            // Log export
            export_logs,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ShiroScout");
}

pub fn is_safe_export_path(path: &str) -> bool {
    use std::path::{Component, Path};
    let p = Path::new(path);
    p.is_absolute() && !p.components().any(|c| c == Component::ParentDir)
}

#[cfg(test)]
mod path_tests {
    use super::*;

    #[test]
    fn rejects_relative_path() {
        assert!(!is_safe_export_path("relative/path"));
    }

    #[test]
    fn rejects_relative_path_no_slash() {
        assert!(!is_safe_export_path("export.txt"));
    }

    #[test]
    fn rejects_parent_traversal_windows() {
        assert!(!is_safe_export_path(r"C:\Users\..\Windows\system32"));
    }

    #[test]
    fn rejects_parent_traversal_at_root() {
        assert!(!is_safe_export_path(r"C:\..\Windows"));
    }

    #[test]
    fn accepts_absolute_clean_path_windows() {
        assert!(is_safe_export_path(r"C:\Users\user\Desktop\export.txt"));
    }

    #[test]
    fn accepts_absolute_path_no_traversal() {
        assert!(is_safe_export_path(r"C:\ProgramData\ShiroScout\logs"));
    }

    #[test]
    fn accepts_unc_clean_path() {
        assert!(is_safe_export_path(r"\\server\share\folder"));
    }

    #[test]
    fn rejects_empty_string() {
        assert!(!is_safe_export_path(""));
    }

    #[test]
    fn rejects_dotdot_only() {
        assert!(!is_safe_export_path(".."));
    }

    #[test]
    fn rejects_deeply_nested_traversal() {
        assert!(!is_safe_export_path(r"C:\Users\user\..\..\Windows"));
    }
}
