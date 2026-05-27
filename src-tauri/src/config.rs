// src-tauri/src/config.rs
// Config schema and path helper.
// load_config / save_config live in main.rs and use AppHandle for the path
// (issues #7 async I/O, #8 path casing, #9 AppHandle path).
use serde::{Deserialize, Serialize};

// All fields are Option<> so older saved configs with missing keys
// deserialize cleanly without error when new fields are added.
#[derive(Serialize, Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub ai_provider:       Option<String>,
    pub ai_model:          Option<String>,
    pub auto_analyze:      Option<bool>,
    pub auto_detect:       Option<bool>,
    pub recheck_on_change: Option<bool>,
    pub ping_interval:     Option<u32>,
    pub latency_threshold: Option<u32>,
    pub text_primary:      Option<String>,
    pub text_secondary:    Option<String>,
    pub text_muted:        Option<String>,
    pub smtp_server:       Option<String>,
    pub smtp_from:         Option<String>,
    pub snow_instance:     Option<String>,
}
