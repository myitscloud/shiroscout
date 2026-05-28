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

impl AppConfig {
    /// Merge an incoming (possibly partial) config on top of `self`.
    /// For every Option field: if `incoming` has Some(v), use it; otherwise keep `self`'s value.
    /// This prevents a partial save from silently wiping fields the frontend did not send (issue #24).
    pub fn merge(self, incoming: AppConfig) -> AppConfig {
        AppConfig {
            ai_provider:       incoming.ai_provider.or(self.ai_provider),
            ai_model:          incoming.ai_model.or(self.ai_model),
            auto_analyze:      incoming.auto_analyze.or(self.auto_analyze),
            auto_detect:       incoming.auto_detect.or(self.auto_detect),
            recheck_on_change: incoming.recheck_on_change.or(self.recheck_on_change),
            ping_interval:     incoming.ping_interval.or(self.ping_interval),
            latency_threshold: incoming.latency_threshold.or(self.latency_threshold),
            text_primary:      incoming.text_primary.or(self.text_primary),
            text_secondary:    incoming.text_secondary.or(self.text_secondary),
            text_muted:        incoming.text_muted.or(self.text_muted),
            smtp_server:       incoming.smtp_server.or(self.smtp_server),
            smtp_from:         incoming.smtp_from.or(self.smtp_from),
            snow_instance:     incoming.snow_instance.or(self.snow_instance),
        }
    }
}
