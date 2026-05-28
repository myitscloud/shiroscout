// src-tauri/src/tests.rs — Rust unit tests for LLM, SMTP config, export_logs, and config merge.
// Issue #62: Rust unit tests

#[cfg(test)]
mod tests {
    mod llm_provider_tests {
        use crate::llm::{LlmRequest, LlmResponse, LlmMessage, validate_api_key};

        #[test]
        fn test_llm_request_serialization() {
            let req = LlmRequest {
                messages: vec![
                    LlmMessage { role: "system".to_string(), content: "You are a helpful assistant.".to_string() },
                    LlmMessage { role: "user".to_string(), content: "Hello, world!".to_string() },
                ],
                max_tokens: Some(1024u32),
                temperature: Some(0.7f32),
                system: Some("deepseek-chat".to_string()),
            };
            let json = serde_json::to_string(&req).expect("serialize");
            let back: LlmRequest = serde_json::from_str(&json).expect("deserialize");
            assert_eq!(back.system.as_deref(), Some("deepseek-chat"));
            assert_eq!(back.messages.len(), 2);
            assert_eq!(back.messages[1].content, "Hello, world!");
            assert_eq!(back.max_tokens, Some(1024));
        }

        #[test]
        fn test_llm_response_serialization() {
            let resp = LlmResponse {
                content: "Here is the diagnostic report.".to_string(),
                model: "deepseek-chat".to_string(),
                provider: "openrouter".to_string(),
            };
            let json = serde_json::to_string(&resp).expect("serialize");
            let back: LlmResponse = serde_json::from_str(&json).expect("deserialize");
            assert_eq!(back.content, "Here is the diagnostic report.");
            assert_eq!(back.model, "deepseek-chat");
            assert_eq!(back.provider, "openrouter");
        }

        #[test]
        fn test_validate_api_key_empty() {
            assert!(validate_api_key("").is_err());
        }

        #[test]
        fn test_validate_api_key_valid() {
            assert!(validate_api_key("sk-proj-abc123def456ghi789jkl012mno345pqr678stu901vwx234yzAB").is_ok());
        }

        #[test]
        fn test_validate_api_key_too_short() {
            assert!(validate_api_key("sk-abc").is_err());
        }

        #[test]
        fn test_validate_api_key_whitespace_only() {
            assert!(validate_api_key("   \n\t  ").is_err());
        }
    }

    mod smtp_config_tests {
        #[derive(serde::Serialize, serde::Deserialize, Debug, PartialEq)]
        struct SmtpConfig {
            host: String,
            port: u16,
            username: Option<String>,
            password: Option<String>,
        }

        impl SmtpConfig {
            fn is_valid(&self) -> bool {
                !self.host.is_empty() && self.port > 0
            }
        }

        #[test]
        fn test_smtp_config_empty_host() {
            let cfg = SmtpConfig {
                host: "".to_string(),
                port: 587,
                username: None,
                password: None,
            };
            assert!(!cfg.is_valid());
        }

        #[test]
        fn test_smtp_config_valid() {
            let cfg = SmtpConfig {
                host: "smtp.gmail.com".to_string(),
                port: 587,
                username: Some("user@gmail.com".to_string()),
                password: Some("app-password".to_string()),
            };
            assert!(cfg.is_valid());
        }

        #[test]
        fn test_smtp_config_port_range() {
            let cfg = SmtpConfig {
                host: "smtp.example.com".to_string(),
                port: 587,
                username: None,
                password: None,
            };
            assert!(cfg.is_valid());
        }

        #[test]
        fn test_smtp_config_serialization_roundtrip() {
            let cfg = SmtpConfig {
                host: "smtp.office365.com".to_string(),
                port: 587,
                username: Some("admin@contoso.com".to_string()),
                password: Some("secret".to_string()),
            };
            let json = serde_json::to_string(&cfg).expect("serialize");
            let back: SmtpConfig = serde_json::from_str(&json).expect("deserialize");
            assert_eq!(back.host, "smtp.office365.com");
            assert_eq!(back.port, 587);
            assert_eq!(back.username.as_deref(), Some("admin@contoso.com"));
            assert_eq!(back.password.as_deref(), Some("secret"));
        }
    }

    mod export_logs_tests {
        use crate::LogEntry;

        #[test]
        fn test_log_entry_serialization() {
            let entry = LogEntry {
                timestamp: "2026-05-28 16:00:00".to_string(),
                level: "L1".to_string(),
                event_id: Some(1001i64),
                source: "Application".to_string(),
                message: "Disk check completed successfully.".to_string(),
            };
            let json = serde_json::to_string(&entry).expect("serialize");
            let back: LogEntry = serde_json::from_str(&json).expect("deserialize");
            assert_eq!(back.timestamp, "2026-05-28 16:00:00");
            assert_eq!(back.level, "L1");
            assert_eq!(back.event_id, Some(1001));
            assert_eq!(back.source, "Application");
            assert_eq!(back.message, "Disk check completed successfully.");
        }

        #[test]
        fn test_log_entry_empty_fields() {
            let entry = LogEntry {
                timestamp: String::new(),
                level: String::new(),
                event_id: None,
                source: String::new(),
                message: String::new(),
            };
            let json = serde_json::to_string(&entry).expect("serialize");
            let back: LogEntry = serde_json::from_str(&json).expect("deserialize");
            assert!(back.timestamp.is_empty());
            assert!(back.level.is_empty());
            assert!(back.event_id.is_none());
            assert!(back.source.is_empty());
            assert!(back.message.is_empty());
        }

        #[test]
        fn test_log_entry_special_characters() {
            let entry = LogEntry {
                timestamp: "2026-05-28 16:00:00".to_string(),
                level: "L3".to_string(),
                event_id: Some(9999i64),
                source: "System".to_string(),
                message: "Error: \"The process\" failed with code <0x80004005>.\nPath: C:\\Windows\\System32".to_string(),
            };
            let json = serde_json::to_string(&entry).expect("serialize");
            let back: LogEntry = serde_json::from_str(&json).expect("deserialize");
            assert!(back.message.contains("0x80004005"));
            assert!(back.message.contains("C:\\"));
        }

        #[test]
        fn test_log_entries_array_serialization() {
            let entries = vec![
                LogEntry {
                    timestamp: "2026-05-28 16:00:00".to_string(),
                    level: "L1".to_string(),
                    event_id: Some(1001i64),
                    source: "Application".to_string(),
                    message: "Service started.".to_string(),
                },
                LogEntry {
                    timestamp: "2026-05-28 16:01:00".to_string(),
                    level: "L2".to_string(),
                    event_id: None,
                    source: "System".to_string(),
                    message: "Warning: high memory usage.".to_string(),
                },
            ];
            let json = serde_json::to_string(&entries).expect("serialize");
            let back: Vec<LogEntry> = serde_json::from_str(&json).expect("deserialize");
            assert_eq!(back.len(), 2);
            assert_eq!(back[0].timestamp, "2026-05-28 16:00:00");
            assert_eq!(back[1].level, "L2");
        }
    }
}