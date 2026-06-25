// src-tauri/src/screenshot.rs
//
// Screenshot capture — saves base64-encoded PNG data to disk & captures monitors natively.

use base64::Engine;
use image::{DynamicImage, ImageFormat};
use std::io::Cursor;
use xcap::Monitor;

/// Capture all connected monitors and return them as base64-encoded PNG data URLs.
#[tauri::command]
pub async fn capture_all_screens() -> Result<Vec<String>, String> {
    tokio::task::spawn_blocking(|| {
        let monitors = Monitor::all().map_err(|e| format!("Failed to list monitors: {e}"))?;
        let mut base64_images = Vec::new();

        for (i, monitor) in monitors.iter().enumerate() {
            let image_buffer = monitor
                .capture_image()
                .map_err(|e| format!("Failed to capture monitor {i}: {e}"))?;

            let dynamic_image = DynamicImage::ImageRgba8(image_buffer);
            let mut png_bytes = Vec::new();
            let mut cursor = Cursor::new(&mut png_bytes);

            dynamic_image
                .write_to(&mut cursor, ImageFormat::Png)
                .map_err(|e| format!("Failed to encode monitor {i} as PNG: {e}"))?;

            let b64 = base64::engine::general_purpose::STANDARD.encode(&png_bytes);
            let data_url = format!("data:image/png;base64,{}", b64);
            base64_images.push(data_url);
        }

        Ok(base64_images)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

/// Save a screenshot (base64-encoded PNG) to C:\ShiroScout_Logs\photos\.
#[tauri::command]
pub async fn save_screenshot(data_url: String) -> Result<String, String> {
    let b64 = data_url
        .strip_prefix("data:image/png;base64,")
        .ok_or_else(|| "Invalid screenshot data URL — expected data:image/png;base64, prefix".to_string())?;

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
