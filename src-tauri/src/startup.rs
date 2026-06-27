// src-tauri/src/startup.rs
//
// A-3: Startup configuration validation.
// Validates critical config fields before the app window opens.
// Non-blocking warnings — never prevents the app from starting.

use crate::config::AppConfig;
use crate::vault::VaultModule;

/// Result of a single config validation check.
#[derive(Debug, Clone)]
pub struct ConfigCheck {
    pub field: &'static str,
    pub level: ConfigCheckLevel,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ConfigCheckLevel {
    Info,
    Warning,
    Error,
}

/// Validate critical configuration fields at startup.
/// Takes the loaded config and an optional vault reference for secret checks.
/// Returns a Vec of all issues found (non-blocking — all are warnings/info).
pub fn validate_config(
    config: &AppConfig,
    vault: Option<&VaultModule>,
) -> Vec<ConfigCheck> {
    let mut checks: Vec<ConfigCheck> = Vec::new();

    // ── LLM Provider Validation ──────────────────────────────
    if let Some(ref providers) = config.llm_providers {
        if providers.is_empty() {
            checks.push(ConfigCheck {
                field: "llm_providers",
                level: ConfigCheckLevel::Info,
                message: "No LLM providers configured. AI chat/analysis features will be unavailable until a provider is added.".to_string(),
            });
        } else {
            let enabled_count = providers.iter().filter(|p| p.enabled).count();
            if enabled_count == 0 {
                checks.push(ConfigCheck {
                    field: "llm_providers",
                    level: ConfigCheckLevel::Warning,
                    message: format!("{} LLM provider(s) configured but none are enabled. Enable at least one provider in Settings > LLM Providers.", providers.len()),
                });
            }

            // Check primary provider
            if let Some(ref primary_id) = config.llm_primary_id {
                let primary_exists = providers.iter().any(|p| p.id == *primary_id);
                if !primary_exists {
                    checks.push(ConfigCheck {
                        field: "llm_primary_id",
                        level: ConfigCheckLevel::Warning,
                        message: format!("Primary LLM provider '{}' not found in configured providers. Reset primary selection in Settings > LLM Providers.", primary_id),
                    });
                } else {
                    let primary = providers.iter().find(|p| p.id == *primary_id).unwrap();
                    if !primary.enabled {
                        checks.push(ConfigCheck {
                            field: "llm_primary_id",
                            level: ConfigCheckLevel::Warning,
                            message: format!("Primary LLM provider '{}' is not enabled. AI features may fail until enabled.", primary.display_name),
                        });
                    }
                    // Check if API key exists for cloud providers
                    if primary.category == "cloud" && !primary.api_key_set {
                        if let Some(vault) = vault {
                            let key = vault.get_secret(&format!("api_key_{}", primary.id));
                            if key.is_none() || key.as_deref().unwrap_or("").is_empty() {
                                checks.push(ConfigCheck {
                                    field: "api_key",
                                    level: ConfigCheckLevel::Warning,
                                    message: format!("No API key set for primary provider '{}'. AI features will fail.", primary.display_name),
                                });
                            }
                        }
                    }
                }
            } else {
                checks.push(ConfigCheck {
                    field: "llm_primary_id",
                    level: ConfigCheckLevel::Info,
                    message: "No primary LLM provider selected. AI chat will require explicit provider selection.".to_string(),
                });
            }
        }
    } else {
        checks.push(ConfigCheck {
            field: "llm_providers",
            level: ConfigCheckLevel::Info,
            message: "LLM providers section not configured. First-time setup recommended.".to_string(),
        });
    }

    // ── SMTP Validation ──────────────────────────────────────
    if config.smtp_server.is_some() || config.smtp_from.is_some() {
        let server = config.smtp_server.as_deref().unwrap_or("");
        let from = config.smtp_from.as_deref().unwrap_or("");
        if server.is_empty() {
            checks.push(ConfigCheck {
                field: "smtp_server",
                level: ConfigCheckLevel::Warning,
                message: "SMTP server address is empty but SMTP fields are partially configured. Email notifications will fail.".to_string(),
            });
        }
        if from.is_empty() {
            checks.push(ConfigCheck {
                field: "smtp_from",
                level: ConfigCheckLevel::Warning,
                message: "SMTP from address is empty. Email notifications will fail.".to_string(),
            });
        }
        // Check port validity
        if let Some(port) = config.smtp_port {
            if port == 0 || port > 65535 {
                checks.push(ConfigCheck {
                    field: "smtp_port",
                    level: ConfigCheckLevel::Error,
                    message: format!("SMTP port {} is invalid. Must be between 1 and 65535.", port),
                });
            }
        }
    }

    // ── Idle Lock Validation ──────────────────────────────────
    if let Some(timeout) = config.idle_timeout_minutes {
        if timeout < 1 {
            checks.push(ConfigCheck {
                field: "idle_timeout_minutes",
                level: ConfigCheckLevel::Warning,
                message: "Idle timeout is set to less than 1 minute. This may cause excessive locking.".to_string(),
            });
        } else if timeout > 1440 {
            checks.push(ConfigCheck {
                field: "idle_timeout_minutes",
                level: ConfigCheckLevel::Info,
                message: format!("Idle timeout is set to {} minutes ({} hours). Consider a shorter timeout for security.", timeout, timeout / 60),
            });
        }
    }

    // ── ServiceNow / Jira Validation ─────────────────────────
    if let Some(ref instance) = config.snow_instance {
        if instance.is_empty() {
            checks.push(ConfigCheck {
                field: "snow_instance",
                level: ConfigCheckLevel::Warning,
                message: "ServiceNow instance URL is empty. ServiceNow integration will fail.".to_string(),
            });
        } else if !instance.contains('.') {
            checks.push(ConfigCheck {
                field: "snow_instance",
                level: ConfigCheckLevel::Warning,
                message: format!("ServiceNow instance '{}' does not look like a valid FQDN.", instance),
            });
        }
    }

    if let Some(ref jira_url) = config.jira_url {
        if jira_url.is_empty() {
            checks.push(ConfigCheck {
                field: "jira_url",
                level: ConfigCheckLevel::Warning,
                message: "Jira URL is empty. Jira integration will fail.".to_string(),
            });
        } else if !jira_url.starts_with("https://") {
            checks.push(ConfigCheck {
                field: "jira_url",
                level: ConfigCheckLevel::Warning,
                message: "Jira URL should use HTTPS for secure connections.".to_string(),
            });
        }
    }

    // ── CMDB Validation ──────────────────────────────────────
    if let Some(ref cmdb_type) = config.cmdb_type {
        if !cmdb_type.is_empty() && cmdb_type != "none" {
            if config.cmdb_url.as_deref().unwrap_or("").is_empty() {
                checks.push(ConfigCheck {
                    field: "cmdb_url",
                    level: ConfigCheckLevel::Warning,
                    message: format!("CMDB type is '{}' but no URL is configured.", cmdb_type),
                });
            }
        }
    }

    // ── KB Integration Validation ────────────────────────────
    if let Some(ref url) = config.kb_confluence_url {
        if url.is_empty() {
            checks.push(ConfigCheck {
                field: "kb_confluence_url",
                level: ConfigCheckLevel::Info,
                message: "Confluence KB URL is empty. KB search for Confluence will be unavailable.".to_string(),
            });
        } else if !url.starts_with("https://") {
            checks.push(ConfigCheck {
                field: "kb_confluence_url",
                level: ConfigCheckLevel::Warning,
                message: "Confluence URL should use HTTPS.".to_string(),
            });
        }
    }

    // ── Vault Status ─────────────────────────────────────────
    if let Some(vault) = vault {
        if !vault.is_initialized() {
            checks.push(ConfigCheck {
                field: "vault",
                level: ConfigCheckLevel::Info,
                message: "Credential vault is not initialized. API keys will be stored as config.json fields until vault setup is completed.".to_string(),
            });
        }
    }

    checks
}

/// Log all config validation results to stderr at startup.
pub fn log_config_checks(checks: &[ConfigCheck]) {
    if checks.is_empty() {
        eprintln!("[ShiroScout::Startup] Config validation: All checks passed.");
        return;
    }
    let error_count = checks.iter().filter(|c| c.level == ConfigCheckLevel::Error).count();
    let warning_count = checks.iter().filter(|c| c.level == ConfigCheckLevel::Warning).count();
    let info_count = checks.iter().filter(|c| c.level == ConfigCheckLevel::Info).count();
    eprintln!(
        "[ShiroScout::Startup] Config validation: {} errors, {} warnings, {} info notices.",
        error_count, warning_count, info_count
    );
    for check in checks {
        let level_str = match check.level {
            ConfigCheckLevel::Error => "ERROR",
            ConfigCheckLevel::Warning => "WARN",
            ConfigCheckLevel::Info => "INFO",
        };
        eprintln!("  [{level_str}] [{}] {}", check.field, check.message);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::AppConfig;

    fn make_empty_config() -> AppConfig {
        AppConfig::default()
    }

    #[test]
    fn test_no_llm_providers_is_info_not_error() {
        let config = make_empty_config();
        let checks = validate_config(&config, None);
        let llm_checks: Vec<_> = checks.iter().filter(|c| c.field == "llm_providers").collect();
        assert!(!llm_checks.is_empty());
        assert_eq!(llm_checks[0].level, ConfigCheckLevel::Info);
    }

    #[test]
    fn test_disabled_providers_warning() {
        let mut config = make_empty_config();
        config.llm_providers = Some(vec![
            crate::config::LlmProviderEntry {
                id: "test".into(),
                display_name: "Test".into(),
                provider_type: "openai-compat".into(),
                model: None,
                base_url: None,
                enabled: false,
                api_key_set: false,
                category: "cloud".into(),
                is_fallback: false,
                sort_order: 0,
            },
        ]);
        let checks = validate_config(&config, None);
        let warning = checks.iter().find(|c| c.field == "llm_providers" && c.level == ConfigCheckLevel::Warning);
        assert!(warning.is_some(), "Should warn about disabled providers");
    }

    #[test]
    fn test_invalid_smtp_port() {
        let mut config = make_empty_config();
        config.smtp_server = Some("smtp.test.com".into());
        config.smtp_from = Some("a@b.com".into());
        config.smtp_port = Some(0);
        let checks = validate_config(&config, None);
        let port_check = checks.iter().find(|c| c.field == "smtp_port");
        assert!(port_check.is_some());
        assert_eq!(port_check.unwrap().level, ConfigCheckLevel::Error);
    }

    #[test]
    fn test_valid_config_no_warnings() {
        let mut config = make_empty_config();
        config.llm_providers = Some(vec![
            crate::config::LlmProviderEntry {
                id: "test".into(),
                display_name: "Test".into(),
                provider_type: "openai-compat".into(),
                model: Some("gpt-4".into()),
                base_url: Some("https://api.test.com".into()),
                enabled: true,
                api_key_set: true,
                category: "cloud".into(),
                is_fallback: false,
                sort_order: 0,
            },
        ]);
        config.llm_primary_id = Some("test".into());
        config.smtp_server = Some("smtp.test.com".into());
        config.smtp_from = Some("a@b.com".into());
        config.smtp_port = Some(587);
        let checks = validate_config(&config, None);
        let errors: Vec<_> = checks.iter().filter(|c| c.level == ConfigCheckLevel::Error).collect();
        assert!(errors.is_empty(), "Should have no errors: {:?}", errors);
    }

    #[test]
    fn test_idle_timeout_too_short() {
        let mut config = make_empty_config();
        config.idle_timeout_minutes = Some(0);
        let checks = validate_config(&config, None);
        let timeout_check = checks.iter().find(|c| c.field == "idle_timeout_minutes");
        assert!(timeout_check.is_some());
    }

    #[test]
    fn test_jira_url_not_https_warning() {
        let mut config = make_empty_config();
        config.jira_url = Some("http://jira.local".into());
        let checks = validate_config(&config, None);
        let jira_check = checks.iter().find(|c| c.field == "jira_url");
        assert!(jira_check.is_some());
        assert_eq!(jira_check.unwrap().level, ConfigCheckLevel::Warning);
    }

    #[test]
    fn test_log_config_checks_no_panic() {
        let checks = vec![
            ConfigCheck {
                field: "test",
                level: ConfigCheckLevel::Info,
                message: "Test message".to_string(),
            },
        ];
        // Should not panic
        log_config_checks(&checks);
        log_config_checks(&[]);
    }

    #[test]
    fn test_empty_primary_id_check() {
        let mut config = make_empty_config();
        config.llm_providers = Some(vec![
            crate::config::LlmProviderEntry {
                id: "test".into(),
                display_name: "Test".into(),
                provider_type: "openai-compat".into(),
                model: None,
                base_url: None,
                enabled: true,
                api_key_set: true,
                category: "cloud".into(),
                is_fallback: false,
                sort_order: 0,
            },
        ]);
        // No primary_id set
        let checks = validate_config(&config, None);
        let primary_check = checks.iter().find(|c| c.field == "llm_primary_id");
        assert!(primary_check.is_some());
        assert_eq!(primary_check.unwrap().level, ConfigCheckLevel::Info);
    }
}