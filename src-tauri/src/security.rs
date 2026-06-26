use std::ptr;
use tauri::{AppHandle, command, Manager};
use sha2::{Sha256, Digest};
use base64::{Engine as _, engine::general_purpose::STANDARD};
use windows::core::w;
use windows::Win32::Foundation::{HWND, BOOL, ERROR_CANCELLED, ERROR_SUCCESS};
use windows::Win32::Security::Credentials::{
    CredUIPromptForWindowsCredentialsW, CREDUI_INFOW, CREDUIWIN_GENERIC
};

use crate::config::AppConfig;

fn hash_pin(pin: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(pin.as_bytes());
    let result = hasher.finalize();
    STANDARD.encode(result)
}

#[command]
pub async fn verify_app_pin(
    app: AppHandle,
    pin: String,
) -> Result<bool, String> {
    let config_path = app.path().app_data_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");
        
    let config: AppConfig = crate::load_config_from_path(&config_path)
        .await
        .map_err(|e| e.to_string())?;
        
    if let Some(stored_hash) = config.app_pin {
        let input_hash = hash_pin(&pin);
        Ok(stored_hash == input_hash)
    } else {
        // If no PIN is set, verification always fails or succeeds? 
        // Let's say fails, because there is no pin to verify.
        Err("No PIN configured".to_string())
    }
}

#[command]
pub async fn set_app_pin(
    app: AppHandle,
    pin: String,
) -> Result<(), String> {
    let config_path = app.path().app_data_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");
        
    let mut config: serde_json::Value = tokio::fs::read_to_string(&config_path)
        .await
        .map_err(|e| e.to_string())
        .and_then(|c| serde_json::from_str(&c).map_err(|e| e.to_string()))?;
        
    config["appPin"] = serde_json::Value::String(hash_pin(&pin));
    
    let config_str = serde_json::to_string_pretty(&config)
        .map_err(|e| e.to_string())?;
        
    tokio::fs::write(&config_path, config_str)
        .await
        .map_err(|e| e.to_string())?;
        
    Ok(())
}

#[command]
pub async fn prompt_windows_hello() -> Result<bool, String> {
    // This will open the native Windows Security dialog
    // "Windows Security" - "Making sure it's you"
    
    let ui_info = CREDUI_INFOW {
        cbSize: std::mem::size_of::<CREDUI_INFOW>() as u32,
        hwndParent: HWND(std::ptr::null_mut()), // Can pass main window handle if we want
        pszMessageText: w!("Please verify your identity to reset the ShiroScout App PIN."),
        pszCaptionText: w!("ShiroScout Security"),
        hbmBanner: windows::Win32::Graphics::Gdi::HBITMAP(std::ptr::null_mut()),
    };
    
    let mut auth_package: u32 = 0;
    let mut out_cred_buffer: *mut std::ffi::c_void = ptr::null_mut();
    let mut out_cred_size: u32 = 0;
    let mut save: BOOL = false.into();
    
    // In Tauri, blocking UI calls in async commands run on a threadpool,
    // so this won't freeze the main app loop.
    let result = unsafe {
        CredUIPromptForWindowsCredentialsW(
            Some(&ui_info),
            0,
            &mut auth_package,
            None,
            0,
            &mut out_cred_buffer,
            &mut out_cred_size,
            Some(&mut save),
            CREDUIWIN_GENERIC,
        )
    };
    
    if result == ERROR_SUCCESS.0 {
        // We don't actually care about the credentials returned. We just care they authenticated.
        if !out_cred_buffer.is_null() {
            unsafe {
                // Free the buffer allocated by CredUI
                windows::Win32::System::Com::CoTaskMemFree(Some(out_cred_buffer));
            }
        }
        Ok(true)
    } else if result == ERROR_CANCELLED.0 {
        Ok(false) // User cancelled
    } else {
        Err(format!("Authentication failed with error code: {}", result))
    }
}
