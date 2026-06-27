// src-tauri/src/feature_flags.rs
// A-6: Feature flags system — runtime toggles for feature enablement.
// Flags can be set via config.json under the "featureFlags" key.
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::OnceLock;

static FEATURE_FLAGS: OnceLock<FeatureFlagRegistry> = OnceLock::new();

/// A single feature flag definition.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FeatureFlag {
    /// Whether the feature is enabled
    pub enabled: bool,
    /// Human-readable description
    pub description: String,
    /// Optional storage path in config (e.g. "lab_simulation_mode")
    pub config_key: Option<String>,
}

impl FeatureFlag {
    pub const fn new(enabled: bool, description: String) -> Self {
        Self { enabled, description, config_key: None }
    }
}

/// Registry of all feature flags.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeatureFlagRegistry {
    flags: HashMap<String, FeatureFlag>,
}

impl FeatureFlagRegistry {
    /// Create the default feature flag registry with all known flags.
    pub fn default_registry() -> Self {
        let mut flags = HashMap::new();
        flags.insert(
            "lab_simulation".to_string(),
            FeatureFlag {
                enabled: false,
                description: "Lab simulation mode — bypasses Workgroup locks for development".to_string(),
                config_key: Some("lab_simulation_mode".to_string()),
            },
        );
        flags.insert(
            "experimental_ui".to_string(),
            FeatureFlag {
                enabled: false,
                description: "Experimental UI features — may change without notice".to_string(),
                config_key: None,
            },
        );
        flags.insert(
            "telemetry".to_string(),
            FeatureFlag {
                enabled: false,
                description: "Local usage telemetry collection".to_string(),
                config_key: None,
            },
        );
        flags.insert(
            "batch_operations".to_string(),
            FeatureFlag {
                enabled: true,
                description: "Batch operations panel".to_string(),
                config_key: None,
            },
        );
        flags.insert(
            "agent_orchestration".to_string(),
            FeatureFlag {
                enabled: true,
                description: "Multi-agent orchestration system with JIT credentials".to_string(),
                config_key: None,
            },
        );
        Self { flags }
    }

    /// Check if a feature flag is enabled.
    pub fn is_enabled(&self, flag: &str) -> bool {
        self.flags.get(flag).map(|f| f.enabled).unwrap_or(false)
    }

    /// Enable or disable a feature flag.
    pub fn set_enabled(&mut self, flag: &str, enabled: bool) {
        if let Some(f) = self.flags.get_mut(flag) {
            f.enabled = enabled;
        }
    }

    /// Get all flags (for UI rendering).
    pub fn all_flags(&self) -> &HashMap<String, FeatureFlag> {
        &self.flags
    }
}

/// Initialize the global feature flag registry.
pub fn init_feature_flags() {
    FEATURE_FLAGS.get_or_init(FeatureFlagRegistry::default_registry);
}

/// Check if a feature is enabled (thread-safe).
pub fn feature_enabled(flag: &str) -> bool {
    FEATURE_FLAGS.get().map(|r| r.is_enabled(flag)).unwrap_or(false)
}

/// Get the global registry (for inspection).
pub fn get_registry() -> &'static FeatureFlagRegistry {
    FEATURE_FLAGS.get().expect("Feature flags not initialized")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_registry_has_known_flags() {
        let reg = FeatureFlagRegistry::default_registry();
        assert!(reg.all_flags().contains_key("lab_simulation"));
        assert!(reg.all_flags().contains_key("experimental_ui"));
        assert!(reg.all_flags().contains_key("telemetry"));
        assert!(reg.all_flags().contains_key("batch_operations"));
        assert!(reg.all_flags().contains_key("agent_orchestration"));
    }

    #[test]
    fn test_batch_operations_enabled_by_default() {
        let reg = FeatureFlagRegistry::default_registry();
        assert!(reg.is_enabled("batch_operations"));
    }

    #[test]
    fn test_lab_simulation_disabled_by_default() {
        let reg = FeatureFlagRegistry::default_registry();
        assert!(!reg.is_enabled("lab_simulation"));
    }

    #[test]
    fn test_set_enabled_toggles_flag() {
        let mut reg = FeatureFlagRegistry::default_registry();
        assert!(!reg.is_enabled("experimental_ui"));
        reg.set_enabled("experimental_ui", true);
        assert!(reg.is_enabled("experimental_ui"));
    }

    #[test]
    fn test_unknown_flag_returns_false() {
        let reg = FeatureFlagRegistry::default_registry();
        assert!(!reg.is_enabled("nonexistent_feature"));
    }

    #[test]
    fn test_init_feature_flags_global() {
        init_feature_flags();
        assert!(feature_enabled("batch_operations"));
    }
}
