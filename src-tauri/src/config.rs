// src-tauri/src/config.rs
// Config schema and path helper.
// load_config / save_config live in main.rs and use AppHandle for the path
// (issues #7 async I/O, #8 path casing, #9 AppHandle path).
use serde::{Deserialize, Serialize};

// All fields are Option<> so older saved configs with missing keys
// deserialize cleanly without error when new fields are added.
#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub ai_provider: Option<String>,
    pub ai_model: Option<String>,
    pub auto_analyze: Option<bool>,
    pub auto_detect: Option<bool>,
    pub recheck_on_change: Option<bool>,
    pub ping_interval: Option<u32>,
    pub latency_threshold: Option<u32>,
    pub text_primary: Option<String>,
    pub text_secondary: Option<String>,
    pub text_muted: Option<String>,
    pub smtp_server: Option<String>,
    pub smtp_from: Option<String>,
    pub snow_instance: Option<String>,
    /// SMTP port — 465 for implicit TLS, 587 for STARTTLS. Default: 587.
    #[serde(rename = "smtpPort")]
    pub smtp_port: Option<u16>,
    /// SMTP login username (usually the full email address for Gmail/Outlook).
    #[serde(rename = "smtpUsername")]
    pub smtp_username: Option<String>,
    /// SMTP login password or app-specific password. Stored in config for now; future: keyring.
    #[serde(rename = "smtpPassword")]
    pub smtp_password: Option<String>,
    /// true = implicit TLS on port 465, false = STARTTLS on port 587 (default).
    #[serde(rename = "smtpUseTls")]
    pub smtp_use_tls: Option<bool>,
    /// Provider hint for the UI — "gmail" | "outlook" | "office365" | "custom". Default: "custom".
    #[serde(rename = "smtpProvider")]
    pub smtp_provider: Option<String>,
    /// Default test-email recipient address.
    #[serde(rename = "smtpToAddr")]
    pub smtp_to_addr: Option<String>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            ai_provider: None,
            ai_model: None,
            auto_analyze: None,
            auto_detect: None,
            recheck_on_change: None,
            ping_interval: None,
            latency_threshold: None,
            text_primary: None,
            text_secondary: None,
            text_muted: None,
            smtp_server: None,
            smtp_from: None,
            snow_instance: None,
            smtp_port: Some(587),
            smtp_username: None,
            smtp_password: None,
            smtp_use_tls: Some(false),
            smtp_provider: Some("custom".to_string()),
            smtp_to_addr: None,
        }
    }
}

impl AppConfig {
    /// Merge an incoming (possibly partial) config on top of `self`.
    /// For every Option field: if `incoming` has Some(v), use it; otherwise keep `self`'s value.
    /// This prevents a partial save from silently wiping fields the frontend did not send (issue #24).
    pub fn merge(self, incoming: AppConfig) -> AppConfig {
        AppConfig {
            ai_provider: incoming.ai_provider.or(self.ai_provider),
            ai_model: incoming.ai_model.or(self.ai_model),
            auto_analyze: incoming.auto_analyze.or(self.auto_analyze),
            auto_detect: incoming.auto_detect.or(self.auto_detect),
            recheck_on_change: incoming.recheck_on_change.or(self.recheck_on_change),
            ping_interval: incoming.ping_interval.or(self.ping_interval),
            latency_threshold: incoming.latency_threshold.or(self.latency_threshold),
            text_primary: incoming.text_primary.or(self.text_primary),
            text_secondary: incoming.text_secondary.or(self.text_secondary),
            text_muted: incoming.text_muted.or(self.text_muted),
            smtp_server: incoming.smtp_server.or(self.smtp_server),
            smtp_from: incoming.smtp_from.or(self.smtp_from),
            snow_instance: incoming.snow_instance.or(self.snow_instance),
            smtp_port: incoming.smtp_port.or(self.smtp_port),
            smtp_username: incoming.smtp_username.or(self.smtp_username),
            smtp_password: incoming.smtp_password.or(self.smtp_password),
            smtp_use_tls: incoming.smtp_use_tls.or(self.smtp_use_tls),
            smtp_provider: incoming.smtp_provider.or(self.smtp_provider),
            smtp_to_addr: incoming.smtp_to_addr.or(self.smtp_to_addr),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merge_incoming_some_overrides_existing() {
        let existing = AppConfig {
            ai_provider: Some("old".to_string()),
            ai_model: None,
            ..Default::default()
        };
        let incoming = AppConfig {
            ai_provider: Some("new".to_string()),
            ai_model: Some("deepseek".to_string()),
            ..Default::default()
        };
        let merged = existing.merge(incoming);
        assert_eq!(merged.ai_provider, Some("new".to_string()));
        assert_eq!(merged.ai_model, Some("deepseek".to_string()));
    }

    #[test]
    fn merge_incoming_none_keeps_existing() {
        let existing = AppConfig {
            ai_provider: Some("keep".to_string()),
            ..Default::default()
        };
        let incoming = AppConfig {
            ai_provider: None,
            ..Default::default()
        };
        let merged = existing.merge(incoming);
        assert_eq!(merged.ai_provider, Some("keep".to_string()));
    }

    #[test]
    fn merge_all_fields_covered() {
        // Set every Option field on existing, pass all-None incoming.
        // If a new field is added to AppConfig without updating merge(), this test
        // will catch it: merged.<field> will be None instead of the existing value.
        let existing = AppConfig {
            ai_provider: Some("p".to_string()),
            ai_model: Some("m".to_string()),
            auto_analyze: Some(true),
            auto_detect: Some(false),
            recheck_on_change: Some(true),
            ping_interval: Some(30),
            latency_threshold: Some(100),
            text_primary: Some("#ffffff".to_string()),
            text_secondary: Some("#aaaaaa".to_string()),
            text_muted: Some("#666666".to_string()),
            smtp_server: Some("smtp.test".to_string()),
            smtp_from: Some("a@b.com".to_string()),
            snow_instance: Some("myinstance".to_string()),
            smtp_port: Some(465),
            smtp_username: Some("user@gmail.com".to_string()),
            smtp_password: Some("secret".to_string()),
            smtp_use_tls: Some(true),
            smtp_provider: Some("gmail".to_string()),
            smtp_to_addr: Some("dest@example.com".to_string()),
        };
        // Build an incoming that is all-None for the new fields so the test
        // verifies that existing values survive a partial save.
        let incoming = AppConfig {
            smtp_port: None,
            smtp_username: None,
            smtp_password: None,
            smtp_use_tls: None,
            smtp_provider: None,
            smtp_to_addr: None,
            ..AppConfig::default()
        };
        let merged = existing.clone().merge(incoming);
        assert_eq!(merged.ai_provider, existing.ai_provider);
        assert_eq!(merged.ai_model, existing.ai_model);
        assert_eq!(merged.auto_analyze, existing.auto_analyze);
        assert_eq!(merged.auto_detect, existing.auto_detect);
        assert_eq!(merged.recheck_on_change, existing.recheck_on_change);
        assert_eq!(merged.ping_interval, existing.ping_interval);
        assert_eq!(merged.latency_threshold, existing.latency_threshold);
        assert_eq!(merged.text_primary, existing.text_primary);
        assert_eq!(merged.text_secondary, existing.text_secondary);
        assert_eq!(merged.text_muted, existing.text_muted);
        assert_eq!(merged.smtp_server, existing.smtp_server);
        assert_eq!(merged.smtp_from, existing.smtp_from);
        assert_eq!(merged.snow_instance, existing.snow_instance);
        assert_eq!(merged.smtp_port, existing.smtp_port);
        assert_eq!(merged.smtp_username, existing.smtp_username);
        assert_eq!(merged.smtp_password, existing.smtp_password);
        assert_eq!(merged.smtp_use_tls, existing.smtp_use_tls);
        assert_eq!(merged.smtp_provider, existing.smtp_provider);
        assert_eq!(merged.smtp_to_addr, existing.smtp_to_addr);
    }

    #[test]
    fn merge_both_some_incoming_wins() {
        let existing = AppConfig {
            smtp_server: Some("old-smtp.example.com".to_string()),
            latency_threshold: Some(50),
            ..Default::default()
        };
        let incoming = AppConfig {
            smtp_server: Some("new-smtp.example.com".to_string()),
            latency_threshold: Some(200),
            ..Default::default()
        };
        let merged = existing.merge(incoming);
        assert_eq!(merged.smtp_server, Some("new-smtp.example.com".to_string()));
        assert_eq!(merged.latency_threshold, Some(200));
    }

    #[test]
    fn merge_default_plus_default_has_smtp_defaults() {
        // Default now seeds smtp_port, smtp_use_tls, and smtp_provider.
        let merged = AppConfig::default().merge(AppConfig::default());
        // Fields with no default remain None.
        assert!(merged.ai_provider.is_none());
        assert!(merged.ai_model.is_none());
        assert!(merged.smtp_server.is_none());
        assert!(merged.snow_instance.is_none());
        // Fields with explicit defaults.
        assert_eq!(merged.smtp_port, Some(587));
        assert_eq!(merged.smtp_use_tls, Some(false));
        assert_eq!(merged.smtp_provider, Some("custom".to_string()));
    }

    #[test]
    fn merge_bool_fields_incoming_overrides() {
        let existing = AppConfig {
            auto_analyze: Some(false),
            auto_detect: Some(true),
            recheck_on_change: Some(false),
            ..Default::default()
        };
        let incoming = AppConfig {
            auto_analyze: Some(true),
            auto_detect: Some(false),
            recheck_on_change: Some(true),
            ..Default::default()
        };
        let merged = existing.merge(incoming);
        assert_eq!(merged.auto_analyze, Some(true));
        assert_eq!(merged.auto_detect, Some(false));
        assert_eq!(merged.recheck_on_change, Some(true));
    }
}
