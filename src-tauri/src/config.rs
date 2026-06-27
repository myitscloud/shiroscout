// src-tauri/src/config.rs
// Config schema and path helper.
// load_config / save_config live in main.rs and use AppHandle for the path
// (issues #7 async I/O, #8 path casing, #9 AppHandle path).
use serde::{Deserialize, Serialize};

// ─── LLM Provider Entry ───────────────────────────────────────

/// A single LLM provider configuration entry.
/// Used in the multi-provider settings panel.
#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LlmProviderEntry {
    /// Unique provider ID: "anthropic", "openai", "gemini", "deepseek", "mistral", "groq", "openrouter", "ollama", "lmstudio"
    pub id: String,
    /// Human-readable display name: "Anthropic Claude", "OpenAI"
    pub display_name: String,
    /// API shape: "anthropic" | "openai-compat" | "gemini" | "ollama"
    pub provider_type: String,
    /// Currently selected model name
    pub model: Option<String>,
    /// Override base URL (Ollama defaults to http://127.0.0.1:11434, OpenRouter to https://openrouter.ai/api, etc.)
    pub base_url: Option<String>,
    /// Whether the provider is enabled and eligible for fallback
    pub enabled: bool,
    /// True if this provider has an API key stored in the OS keyring (cloud providers only)
    pub api_key_set: bool,
    /// Category grouping: "cloud" or "local"
    pub category: String,
    /// Whether this provider is the user's designated fallback (zero or one per category)
    pub is_fallback: bool,
    /// Display order hint (lower = higher in the list). Default 0.
    pub sort_order: i32,
}

/// Pre-built catalog of known LLM providers.
/// Used by the frontend to populate the "Add Provider" dropdown and by the backend
/// to construct the default provider list on first launch.
pub fn default_provider_catalog() -> Vec<LlmProviderEntry> {
    vec![
        // ── Cloud providers ──────────────────────────────────
        LlmProviderEntry {
            id: "anthropic".into(),
            display_name: "Anthropic Claude".into(),
            provider_type: "anthropic".into(),
            model: Some("claude-sonnet-4-5-20251022".into()),
            base_url: Some("https://api.anthropic.com".into()),
            enabled: false,
            api_key_set: false,
            category: "cloud".into(),
            is_fallback: false,
            sort_order: 0,
        },
        LlmProviderEntry {
            id: "openai".into(),
            display_name: "OpenAI".into(),
            provider_type: "openai-compat".into(),
            model: Some("gpt-4o".into()),
            base_url: Some("https://api.openai.com".into()),
            enabled: false,
            api_key_set: false,
            category: "cloud".into(),
            is_fallback: false,
            sort_order: 1,
        },
        LlmProviderEntry {
            id: "gemini".into(),
            display_name: "Google Gemini".into(),
            provider_type: "gemini".into(),
            model: Some("gemini-2.0-flash".into()),
            base_url: Some("https://generativelanguage.googleapis.com".into()),
            enabled: false,
            api_key_set: false,
            category: "cloud".into(),
            is_fallback: false,
            sort_order: 2,
        },
        LlmProviderEntry {
            id: "deepseek".into(),
            display_name: "DeepSeek".into(),
            provider_type: "openai-compat".into(),
            model: Some("deepseek-v4-flash".into()),
            base_url: Some("https://api.deepseek.com".into()),
            enabled: false,
            api_key_set: false,
            category: "cloud".into(),
            is_fallback: false,
            sort_order: 3,
        },
        LlmProviderEntry {
            id: "mistral".into(),
            display_name: "Mistral AI".into(),
            provider_type: "openai-compat".into(),
            model: Some("mistral-large-latest".into()),
            base_url: Some("https://api.mistral.ai".into()),
            enabled: false,
            api_key_set: false,
            category: "cloud".into(),
            is_fallback: false,
            sort_order: 4,
        },
        LlmProviderEntry {
            id: "groq".into(),
            display_name: "Groq".into(),
            provider_type: "openai-compat".into(),
            model: Some("llama-3.3-70b-versatile".into()),
            base_url: Some("https://api.groq.com/openai".into()),
            enabled: false,
            api_key_set: false,
            category: "cloud".into(),
            is_fallback: false,
            sort_order: 5,
        },
        LlmProviderEntry {
            id: "openrouter".into(),
            display_name: "OpenRouter".into(),
            provider_type: "openai-compat".into(),
            model: Some("anthropic/claude-sonnet-4-5".into()),
            base_url: Some("https://openrouter.ai/api".into()),
            enabled: false,
            api_key_set: false,
            category: "cloud".into(),
            is_fallback: false,
            sort_order: 6,
        },
        // ── Local providers ──────────────────────────────────
        LlmProviderEntry {
            id: "ollama".into(),
            display_name: "Ollama".into(),
            provider_type: "ollama".into(),
            model: Some("qwen2.5-coder:3b".into()),
            base_url: Some("http://127.0.0.1:11434".into()),
            enabled: false,
            api_key_set: false,
            category: "local".into(),
            is_fallback: false,
            sort_order: 7,
        },
        LlmProviderEntry {
            id: "lmstudio".into(),
            display_name: "LM Studio".into(),
            provider_type: "openai-compat".into(),
            model: Some("local-model".into()),
            base_url: Some("http://127.0.0.1:1234".into()),
            enabled: false,
            api_key_set: false,
            category: "local".into(),
            is_fallback: false,
            sort_order: 8,
        },
        // ── Custom provider (user-defined OpenAI-compatible endpoint) ──
        LlmProviderEntry {
            id: "custom".into(),
            display_name: "Custom (OpenAI-Compatible)".into(),
            provider_type: "openai-compat".into(),
            model: None,
            base_url: None,
            enabled: false,
            api_key_set: false,
            category: "cloud".into(),
            is_fallback: false,
            sort_order: 9,
        },
    ]
}

// ─── App Config ───────────────────────────────────────────────

// All fields are Option<> so older saved configs with missing keys
// deserialize cleanly without error when new fields are added.
#[derive(Serialize, Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    // Deprecated single-provider fields — kept for backward compat with legacy config.json.
    // New multi-provider config uses `llm_providers` instead.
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
    /// SMTP port — 465 for implicit TLS, 587 for STARTTLS. Default: 587.
    pub smtp_port: Option<u16>,
    /// SMTP login username (usually the full email address for Gmail/Outlook).
    pub smtp_username: Option<String>,
    /// SMTP login password is now stored in the OS keyring (shiroscout/smtp_password).
    /// This field is kept for deserializing legacy config.json files but is no longer
    /// populated on save — new password storage uses the keyring.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub smtp_password: Option<String>,
    /// true = implicit TLS on port 465, false = STARTTLS on port 587 (default).
    pub smtp_use_tls: Option<bool>,
    /// Provider hint for the UI — "gmail" | "outlook" | "office365" | "custom". Default: "custom".
    pub smtp_provider: Option<String>,
    /// Default test-email recipient address.
    pub smtp_to_addr: Option<String>,
    // ── ServiceNow config ──────────────────────────────────────
    /// ServiceNow instance URL (e.g. "corp.service-now.com")
    pub snow_instance: Option<String>,
    /// ServiceNow API username
    pub snow_username: Option<String>,
    /// ServiceNow API password
    pub snow_password: Option<String>,
    /// Default ServiceNow category
    pub snow_category: Option<String>,
    // ── Jira config ────────────────────────────────────────────
    /// Jira instance URL (e.g. "https://corp.atlassian.net")
    pub jira_url: Option<String>,
    /// Jira user email for basic auth
    pub jira_email: Option<String>,
    /// Jira API token
    pub jira_token: Option<String>,
    /// Jira project key (e.g. "IT")
    pub jira_project: Option<String>,
    // ── Multi-provider LLM config ─────────────────────────────

    /// Full list of configured LLM providers (replaces single ai_provider/ai_model).
    pub llm_providers: Option<Vec<LlmProviderEntry>>,
    /// ID of the primary (★) provider. Only one provider can be primary at a time.
    pub llm_primary_id: Option<String>,
    /// Whether automatic provider fallback is enabled.
    pub llm_fallback_enabled: Option<bool>,
    /// Seconds to wait before falling back to the next provider.
    pub llm_fallback_timeout_secs: Option<u32>,
    /// Whether "Lab Simulation Mode" is active to bypass Workgroup locks.
    pub lab_simulation_mode: Option<bool>,
    // ── CMDB Sync config ──────────────────────────────────────────
    /// CMDB Integration Type: "none" | "snipeit" | "servicenow"
    pub cmdb_type: Option<String>,
    /// CMDB Base URL
    pub cmdb_url: Option<String>,
    /// ServiceNow API Username
    pub cmdb_username: Option<String>,
    /// ServiceNow API Password (stored in Vault)
    pub cmdb_password: Option<String>,
    /// Snipe-IT API Token (stored in Vault)
    pub cmdb_api_token: Option<String>,
    /// Snipe-IT Default Model ID (or other general model field)
    pub cmdb_model_id: Option<String>,
    /// Snipe-IT Default Status ID (or other general status field)
    pub cmdb_status_id: Option<String>,
    // ── KB Integration config ──────────────────────────────────
    /// Confluence base URL (e.g. "https://corp.atlassian.net/wiki")
    pub kb_confluence_url: Option<String>,
    /// Confluence user email for basic auth
    pub kb_confluence_email: Option<String>,
    /// Confluence API token
    pub kb_confluence_token: Option<String>,
    /// ServiceNow instance URL for KB search
    pub kb_servicenow_url: Option<String>,
    /// ServiceNow KB username
    pub kb_servicenow_username: Option<String>,
    /// ServiceNow KB password
    pub kb_servicenow_password: Option<String>,
    // ── Security config ──────────────────────────────────────────
    /// Application PIN hash (SHA-256)
    pub app_pin: Option<String>,
    /// Idle timeout in minutes before app locks
    pub idle_timeout_minutes: Option<u32>,
    /// Extra unknown fields (e.g. dynamic API keys, encrypted vault entries)
    #[serde(flatten)]
    pub extra: std::collections::HashMap<String, serde_json::Value>,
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
            snow_username: incoming.snow_username.or(self.snow_username),
            snow_password: incoming.snow_password.or(self.snow_password),
            snow_category: incoming.snow_category.or(self.snow_category),
            jira_url: incoming.jira_url.or(self.jira_url),
            jira_email: incoming.jira_email.or(self.jira_email),
            jira_token: incoming.jira_token.or(self.jira_token),
            jira_project: incoming.jira_project.or(self.jira_project),
            llm_providers: incoming.llm_providers.or(self.llm_providers),
            llm_primary_id: incoming.llm_primary_id.or(self.llm_primary_id),
            llm_fallback_enabled: incoming.llm_fallback_enabled.or(self.llm_fallback_enabled),
            llm_fallback_timeout_secs: incoming.llm_fallback_timeout_secs.or(self.llm_fallback_timeout_secs),
            lab_simulation_mode: incoming.lab_simulation_mode.or(self.lab_simulation_mode),
            cmdb_type: incoming.cmdb_type.or(self.cmdb_type),
            cmdb_url: incoming.cmdb_url.or(self.cmdb_url),
            cmdb_username: incoming.cmdb_username.or(self.cmdb_username),
            cmdb_password: incoming.cmdb_password.or(self.cmdb_password),
            cmdb_api_token: incoming.cmdb_api_token.or(self.cmdb_api_token),
            cmdb_model_id: incoming.cmdb_model_id.or(self.cmdb_model_id),
            cmdb_status_id: incoming.cmdb_status_id.or(self.cmdb_status_id),
            // KB Integration
            kb_confluence_url: incoming.kb_confluence_url.or(self.kb_confluence_url),
            kb_confluence_email: incoming.kb_confluence_email.or(self.kb_confluence_email),
            kb_confluence_token: incoming.kb_confluence_token.or(self.kb_confluence_token),
            kb_servicenow_url: incoming.kb_servicenow_url.or(self.kb_servicenow_url),
            kb_servicenow_username: incoming.kb_servicenow_username.or(self.kb_servicenow_username),
            kb_servicenow_password: incoming.kb_servicenow_password.or(self.kb_servicenow_password),
            app_pin: incoming.app_pin.or(self.app_pin),
            idle_timeout_minutes: incoming.idle_timeout_minutes.or(self.idle_timeout_minutes),
            extra: {
                let mut e = self.extra;
                e.extend(incoming.extra);
                e
            },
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
        let incoming = AppConfig { ai_provider: None, ..Default::default() };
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
            snow_username: Some("admin".to_string()),
            snow_password: Some("pw".to_string()),
            snow_category: Some("IT".to_string()),
            smtp_port: Some(587),
            smtp_username: Some("u@b.com".to_string()),
            smtp_password: Some("pw".to_string()),
            smtp_use_tls: Some(false),
            smtp_provider: Some("gmail".to_string()),
            smtp_to_addr: Some("to@b.com".to_string()),
            jira_url: Some("https://corp.atlassian.net".to_string()),
            jira_email: Some("admin@corp.com".to_string()),
            jira_token: Some("token123".to_string()),
            jira_project: Some("IT".to_string()),
            llm_providers: Some(default_provider_catalog()),
            llm_primary_id: Some("anthropic".to_string()),
            llm_fallback_enabled: Some(true),
            llm_fallback_timeout_secs: Some(30),
            lab_simulation_mode: Some(true),
            cmdb_type: Some("snipeit".to_string()),
            cmdb_url: Some("https://snipeit.test".to_string()),
            cmdb_username: Some("user".to_string()),
            cmdb_password: Some("pass".to_string()),
            cmdb_api_token: Some("token".to_string()),
            cmdb_model_id: Some("1".to_string()),
            cmdb_status_id: Some("2".to_string()),
            kb_confluence_url: Some("https://confluence.test".to_string()),
            kb_confluence_email: Some("admin@test.com".to_string()),
            kb_confluence_token: Some("token".to_string()),
            kb_servicenow_url: Some("https://sn.test".to_string()),
            kb_servicenow_username: Some("user".to_string()),
            kb_servicenow_password: Some("pass".to_string()),
            app_pin: Some("hashedpin".to_string()),
            idle_timeout_minutes: Some(5),
            extra: std::collections::HashMap::new(),
        };
        let incoming = AppConfig::default();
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
        assert_eq!(merged.snow_username, existing.snow_username);
        assert_eq!(merged.snow_password, existing.snow_password);
        assert_eq!(merged.snow_category, existing.snow_category);
        assert_eq!(merged.smtp_port, existing.smtp_port);
        assert_eq!(merged.smtp_username, existing.smtp_username);
        assert_eq!(merged.smtp_password, existing.smtp_password);
        assert_eq!(merged.smtp_use_tls, existing.smtp_use_tls);
        assert_eq!(merged.smtp_provider, existing.smtp_provider);
        assert_eq!(merged.smtp_to_addr, existing.smtp_to_addr);
        assert_eq!(merged.jira_url, existing.jira_url);
        assert_eq!(merged.jira_email, existing.jira_email);
        assert_eq!(merged.jira_token, existing.jira_token);
        assert_eq!(merged.jira_project, existing.jira_project);
        assert_eq!(merged.llm_providers, existing.llm_providers);
        assert_eq!(merged.llm_primary_id, existing.llm_primary_id);
        assert_eq!(merged.llm_fallback_enabled, existing.llm_fallback_enabled);
        assert_eq!(merged.llm_fallback_timeout_secs, existing.llm_fallback_timeout_secs);
        assert_eq!(merged.lab_simulation_mode, existing.lab_simulation_mode);
        assert_eq!(merged.cmdb_type, existing.cmdb_type);
        assert_eq!(merged.cmdb_url, existing.cmdb_url);
        assert_eq!(merged.cmdb_username, existing.cmdb_username);
        assert_eq!(merged.cmdb_password, existing.cmdb_password);
        assert_eq!(merged.cmdb_api_token, existing.cmdb_api_token);
        assert_eq!(merged.cmdb_model_id, existing.cmdb_model_id);
        assert_eq!(merged.cmdb_status_id, existing.cmdb_status_id);
        assert_eq!(merged.kb_confluence_url, existing.kb_confluence_url);
        assert_eq!(merged.kb_confluence_email, existing.kb_confluence_email);
        assert_eq!(merged.kb_confluence_token, existing.kb_confluence_token);
        assert_eq!(merged.kb_servicenow_url, existing.kb_servicenow_url);
        assert_eq!(merged.kb_servicenow_username, existing.kb_servicenow_username);
        assert_eq!(merged.kb_servicenow_password, existing.kb_servicenow_password);
        assert_eq!(merged.app_pin, existing.app_pin);
        assert_eq!(merged.idle_timeout_minutes, existing.idle_timeout_minutes);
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
    fn merge_default_plus_default_is_all_none() {
        let merged = AppConfig::default().merge(AppConfig::default());
        assert!(merged.ai_provider.is_none());
        assert!(merged.ai_model.is_none());
        assert!(merged.smtp_server.is_none());
        assert!(merged.snow_instance.is_none());
        assert!(merged.llm_providers.is_none());
        assert!(merged.llm_primary_id.is_none());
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

    #[test]
    fn default_provider_catalog_has_ten_entries() {
        let catalog = default_provider_catalog();
        assert_eq!(catalog.len(), 10);
        // Verify cloud vs local counts
        let cloud = catalog.iter().filter(|p| p.category == "cloud").count();
        let local = catalog.iter().filter(|p| p.category == "local").count();
        assert_eq!(cloud, 8);
        assert_eq!(local, 2);
    }

    #[test]
    fn default_provider_catalog_all_disabled_by_default() {
        // No provider is pre-enabled — user must explicitly enable one
        let enabled: Vec<_> = default_provider_catalog().into_iter().filter(|p| p.enabled).collect();
        assert_eq!(enabled.len(), 0);
    }

    #[test]
    fn llm_provider_entry_is_serializable() {
        let entry = LlmProviderEntry {
            id: "test".into(),
            display_name: "Test Provider".into(),
            provider_type: "openai-compat".into(),
            model: Some("gpt-4o".into()),
            base_url: Some("https://api.test.com".into()),
            enabled: true,
            api_key_set: false,
            category: "cloud".into(),
            is_fallback: false,
            sort_order: 0,
        };
        let json = serde_json::to_string(&entry).unwrap();
        assert!(json.contains("\"id\":\"test\""));
        assert!(json.contains("\"displayName\":\"Test Provider\""));
        assert!(json.contains("\"providerType\":\"openai-compat\""));
        // Round-trip
        let parsed: LlmProviderEntry = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.id, entry.id);
        assert_eq!(parsed.display_name, entry.display_name);
        assert_eq!(parsed.model, entry.model);
    }
}