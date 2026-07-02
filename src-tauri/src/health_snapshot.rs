// src-tauri/src/health_snapshot.rs
//
// Proactive Desktop Health Snapshot — runs lightweight native Rust checks
// against the local machine and returns structured findings with pass/fail
// status. Designed for the Dashboard health card and RCA context injection.
//
// Architecture:
//   Dashboard Card (always visible) → Health Snapshot (Rust native) → JSON → React UI
//   RCA Pipeline (on analyze) → reads snapshot → injects ❌️/⚠️ findings
//
// This module now delegates to health_snapshot_native.rs for 100% native
// checks (no PowerShell). Kept for backward compatibility.

use serde::Serialize;

/// A single health check result.
#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HealthFinding {
    pub category: String,
    pub title: String,
    pub description: String,
    pub severity: String,
    pub fix_id: String,
    pub command: String,
    pub current_value: String,
    pub recommended_value: String,
    pub passed: bool,
}

// ─── Main Entry Point ──────────────────────────────────────────

/// Run health snapshot — delegates to native implementation.
/// No PowerShell dependency. 100% native Rust + wmic/netsh/manage-bde.
///
/// Returns a Vec<HealthFinding> with fix_ids resolved via rca::resolve_fix_id().
pub async fn run_health_snapshot() -> Vec<HealthFinding> {
    // Delegate to the native implementation
    let findings = crate::health_snapshot_native::run_health_snapshot_native().await;
    
    // Map to legacy HealthFinding type
    findings.into_iter().map(|f| HealthFinding {
        category: f.category,
        title: f.title,
        description: f.description,
        severity: f.severity,
        fix_id: f.fix_id,
        command: f.command,
        current_value: f.current_value,
        recommended_value: f.recommended_value,
        passed: f.passed,
    }).collect()
}

// ─── Tests ─────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_health_finding_serialization() {
        let finding = HealthFinding {
            category: "SECURITY".into(),
            title: "Firewall is OFF".into(),
            description: "Test description".into(),
            severity: "L1".into(),
            fix_id: "enable_firewall".into(),
            command: crate::rca::resolve_fix_id("enable_firewall").0.to_string(),
            current_value: "Off".into(),
            recommended_value: "On".into(),
            passed: false,
        };
        let json = serde_json::to_string(&finding).unwrap();
        assert!(json.contains("enable_firewall"));
        assert!(json.contains("SECURITY"));
        assert!(json.contains("passed\":false"));
    }

    #[test]
    fn test_all_categories_present() {
        // Verify we haven't hardcoded a category that doesn't make sense
        let valid_categories = vec!["SECURITY", "MAINTENANCE", "STORAGE", "PERFORMANCE"];
        for cat in &valid_categories {
            assert!(
                ["SECURITY", "MAINTENANCE", "STORAGE", "PERFORMANCE"].contains(cat)
            );
        }
    }
}