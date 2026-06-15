// src-tauri/src/screenshot.rs
//
// Screenshot capture — saves base64-encoded PNG data to disk.
// Called from the frontend navbar "Snap" button via save_screenshot Tauri command.

/// Save a screenshot (base64-encoded PNG) to C:\ShiroScout_Logs\photos\.
#[tauri::command]
pub async fn save_screenshot(data_url: String) -> Result<String, String> {
    let b64 = data_url
        .strip_prefix("data:image/png;base64,")
        .ok_or_else(|| "Invalid screenshot data URL — expected data:image/png;base64, prefix".to_string())?;

    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(b64.as_bytes())
        .map_err(|e| format!("Base64 decode error: {e}"))?;

    let dir = std::path::PathBuf::from("C:\\ShiroScout_Logs\\photos");
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| format!("Failed to create photos directory: {e}"))?;

    let ts = chrono::Local::now().format("%Y%m%d_%H%M%S").to_string();
    let file_path = dir.join(format!("ShiroScout_{}.png", ts));
    tokio::fs::write(&file_path, bytes)
        .await
        .map_err(|e| format!("Failed to write screenshot: {e}"))?;

    Ok(file_path.to_string_lossy().to_string())
}