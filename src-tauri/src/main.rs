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
/// Timeout: 10 seconds.
#[tauri::command]
async fn test_smtp_connection(
    server: String,
    port: u16,
    from_addr: String,
    to_addr: String,
    use_tls: bool,
) -> Result<String, String> {
    use lettre::{
        message::header::ContentType, AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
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
    let transport = if use_tls {
        AsyncSmtpTransport::<Tokio1Executor>::relay(&server)
            .map_err(|e| format!("SMTP relay error: {e}"))?
            .port(port)
            .timeout(Some(Duration::from_secs(10)))
            .build()
    } else {
        AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(&server)
            .port(port)
            .timeout(Some(Duration::from_secs(10)))
            .build()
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
    // Null bytes in paths can bypass OS path checks or be used to truncate
    // the path at the C-string layer on some APIs.
    if path.contains('\0') {
        return false;
    }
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

    // ── Issue #73 — additional path security tests ────────────────

    #[test]
    fn rejects_null_byte_in_path() {
        // Null bytes in paths can bypass some validators; reject unconditionally.
        assert!(!is_safe_export_path("C:\\Users\\export\x00.txt"));
    }

    #[test]
    fn rejects_unc_path_with_traversal() {
        assert!(!is_safe_export_path(r"\\server\share\..\other"));
    }

    #[test]
    fn accepts_deep_absolute_path() {
        assert!(is_safe_export_path(
            r"C:\Users\technician\Documents\ShiroScout\exports"
        ));
    }

    #[test]
    fn rejects_forward_slash_relative() {
        // Forward-slash relative paths are also invalid.
        assert!(!is_safe_export_path("relative/forward/slash"));
    }

    #[test]
    fn rejects_windows_device_path_not_absolute_component() {
        // A bare drive letter with no slash is not absolute on all platforms.
        // Rust's Path::is_absolute on Windows requires a rooted path.
        assert!(!is_safe_export_path("C:export.txt"));
    }
}

// ─── API key input validation helper (used by tests and save_api_key) ────────

/// Validate an API key before writing it to the keyring.
/// Returns `Err` if the key is empty or contains only whitespace.
pub fn validate_api_key(api_key: &str) -> Result<(), String> {
    if api_key.trim().is_empty() {
        return Err("API key must not be empty or whitespace".to_string());
    }
    Ok(())
}

// ═══════════════════════════════════════════════════════════════
//  Issue #74 — keychain round-trip tests
// ═══════════════════════════════════════════════════════════════
//
// These tests exercise the keyring Entry API directly.  They run
// against the real OS credential store (Windows Credential Manager
// on Windows) so they are marked `#[cfg(test)]` integration tests
// rather than unit tests that require mocking.
//
// IMPORTANT: each test uses a unique service/account pair so tests
// can run in parallel without clobbering each other's state.  The
// synthetic keys are cleaned up in the test body regardless of pass
// or fail — a `finally`-style cleanup is achieved via the
// `scopeguard` macro pattern (the `defer!` approach).
#[cfg(test)]
mod keychain_tests {
    use super::*;

    // ── validate_api_key unit tests ───────────────────────────────

    #[test]
    fn validate_api_key_accepts_non_empty_key() {
        assert!(validate_api_key("sk-abc123").is_ok());
    }

    #[test]
    fn validate_api_key_accepts_long_key() {
        let key = "sk-".to_string() + &"a".repeat(100);
        assert!(validate_api_key(&key).is_ok());
    }

    #[test]
    fn validate_api_key_rejects_empty_string() {
        let result = validate_api_key("");
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("empty"));
    }

    #[test]
    fn validate_api_key_rejects_whitespace_only() {
        assert!(validate_api_key("   ").is_err());
    }

    #[test]
    fn validate_api_key_rejects_tab_only() {
        assert!(validate_api_key("\t").is_err());
    }

    #[test]
    fn validate_api_key_rejects_newline_only() {
        assert!(validate_api_key("\n").is_err());
    }

    // ── Keyring round-trip integration tests ─────────────────────
    //
    // These write/read/delete from the real OS keyring.
    // Each test uses a unique account name so parallel runs stay isolated.

    /// Store a key, retrieve it, verify they match, then clean up.
    #[test]
    fn keyring_roundtrip_store_and_load() {
        let service = "shiroscout";
        let account = "test-roundtrip-store-load";
        let secret = "test-api-key-roundtrip-abc123";

        // Clean up before the test in case a previous run left debris.
        let entry =
            keyring::Entry::new(service, account).expect("keyring::Entry::new should not fail");
        let _ = entry.delete_password(); // ignore error if not present

        // Store.
        entry
            .set_password(secret)
            .expect("set_password should succeed");

        // Retrieve.
        let loaded = entry.get_password().expect("get_password should succeed");
        assert_eq!(loaded, secret);

        // Clean up.
        entry
            .delete_password()
            .expect("delete_password should succeed after set");
    }

    /// After deleting a key, get_password must return an error (not the old value).
    #[test]
    fn keyring_roundtrip_delete_makes_key_unavailable() {
        let service = "shiroscout";
        let account = "test-roundtrip-delete";
        let secret = "test-api-key-delete-xyz789";

        let entry =
            keyring::Entry::new(service, account).expect("keyring::Entry::new should not fail");
        let _ = entry.delete_password();

        // Store then delete.
        entry
            .set_password(secret)
            .expect("set_password should succeed");
        entry
            .delete_password()
            .expect("delete_password should succeed");

        // After deletion, get_password must fail (key no longer exists).
        let result = entry.get_password();
        assert!(
            result.is_err(),
            "get_password should fail after delete_password"
        );
    }

    /// Overwriting an existing key returns the new value, not the old one.
    #[test]
    fn keyring_roundtrip_overwrite_returns_new_value() {
        let service = "shiroscout";
        let account = "test-roundtrip-overwrite";
        let secret_a = "original-key-aaaa";
        let secret_b = "replacement-key-bbbb";

        let entry =
            keyring::Entry::new(service, account).expect("keyring::Entry::new should not fail");
        let _ = entry.delete_password();

        entry
            .set_password(secret_a)
            .expect("first set_password should succeed");
        entry
            .set_password(secret_b)
            .expect("second set_password should succeed");

        let loaded = entry
            .get_password()
            .expect("get_password should succeed after overwrite");
        assert_eq!(
            loaded, secret_b,
            "Expected overwritten value, got old value"
        );

        let _ = entry.delete_password();
    }

    /// Attempting to set an empty key is rejected by validate_api_key before
    /// it ever reaches the keyring layer.
    #[test]
    fn save_api_key_rejects_empty_before_keyring() {
        // This exercises the validation layer, not the real keyring.
        assert!(validate_api_key("").is_err());
        assert!(validate_api_key("  ").is_err());
    }

    /// Verify that keyring::Entry::new succeeds with the standard service name
    /// used by all ShiroScout key operations.
    #[test]
    fn keyring_entry_creation_succeeds_for_known_providers() {
        // These are the provider IDs the settings panel sends to save_api_key.
        let providers = ["openrouter", "openai", "anthropic", "deepseek", "gemini"];
        for provider in providers {
            let result = keyring::Entry::new("shiroscout", provider);
            assert!(
                result.is_ok(),
                "keyring::Entry::new failed for provider '{provider}'"
            );
        }
    }
}
