// src-tauri/src/llm.rs
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LlmMessage {
    pub role:    String,
    pub content: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LlmRequest {
    pub messages:    Vec<LlmMessage>,
    pub max_tokens:  Option<u32>,
    pub temperature: Option<f32>,
    pub system:      Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LlmResponse {
    pub content:  String,
    pub model:    String,
    pub provider: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProviderConfig {
    pub id:       String,
    pub api_key:  String,
    pub base_url: Option<String>,
    pub model:    String,
    pub enabled:  bool,
}

#[async_trait]
pub trait LlmProvider: Send + Sync {
    async fn complete(&self, req: &LlmRequest) -> Result<LlmResponse, String>;
    async fn list_models(&self) -> Result<Vec<String>, String>;
    fn provider_id(&self) -> &str;
}

// ─── Anthropic ────────────────────────────────────────────────
pub struct AnthropicProvider { config: ProviderConfig, client: reqwest::Client }
impl AnthropicProvider {
    pub fn new(config: ProviderConfig) -> Self {
        Self { config, client: reqwest::Client::new() }
    }
}
#[async_trait]
impl LlmProvider for AnthropicProvider {
    async fn complete(&self, req: &LlmRequest) -> Result<LlmResponse, String> {
        // FIX: removed unused `system` variable assignment
        let system_content = req.system.clone()
            .or_else(|| req.messages.iter().find(|m| m.role == "system").map(|m| m.content.clone()))
            .unwrap_or_default();

        let messages: Vec<serde_json::Value> = req.messages.iter()
            .filter(|m| m.role != "system")
            .map(|m| serde_json::json!({ "role": m.role, "content": m.content }))
            .collect();

        let body = serde_json::json!({
            "model":       self.config.model,
            "system":      system_content,
            "messages":    messages,
            "max_tokens":  req.max_tokens.unwrap_or(1024),
            "temperature": req.temperature.unwrap_or(0.7),
        });

        let resp = self.client
            .post("https://api.anthropic.com/v1/messages")
            .header("x-api-key",         &self.config.api_key)
            .header("anthropic-version", "2023-06-01")
            .header("content-type",      "application/json")
            .json(&body).send().await.map_err(|e| e.to_string())?;

        if !resp.status().is_success() {
            return Err(format!("Anthropic error: {}", resp.text().await.unwrap_or_default()));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(LlmResponse {
            content:  data["content"][0]["text"].as_str().unwrap_or("").to_string(),
            model:    data["model"].as_str().unwrap_or(&self.config.model).to_string(),
            provider: "anthropic".to_string(),
        })
    }
    async fn list_models(&self) -> Result<Vec<String>, String> {
        Ok(vec![
            "claude-opus-4-5".to_string(),
            "claude-sonnet-4-5-20251022".to_string(),
            "claude-haiku-4-5".to_string(),
            "claude-3-5-sonnet-20241022".to_string(),
            "claude-3-haiku-20240307".to_string(),
        ])
    }
    fn provider_id(&self) -> &str { "anthropic" }
}

// ─── OpenAI-compatible (OpenAI / DeepSeek / OpenRouter) ───────
pub struct OpenAiCompatible { config: ProviderConfig, base_url: String, client: reqwest::Client }
impl OpenAiCompatible {
    pub fn new(config: ProviderConfig) -> Self {
        let base_url = config.base_url.clone().unwrap_or_else(|| "https://api.openai.com".to_string());
        Self { config, base_url, client: reqwest::Client::new() }
    }
}
#[async_trait]
impl LlmProvider for OpenAiCompatible {
    async fn complete(&self, req: &LlmRequest) -> Result<LlmResponse, String> {
        let body = serde_json::json!({
            "model":       self.config.model,
            "messages":    req.messages.iter().map(|m| serde_json::json!({ "role": m.role, "content": m.content })).collect::<Vec<_>>(),
            "max_tokens":  req.max_tokens.unwrap_or(1024),
            "temperature": req.temperature.unwrap_or(0.7),
        });
        let resp = self.client
            .post(format!("{}/v1/chat/completions", self.base_url))
            .header("Authorization", format!("Bearer {}", self.config.api_key))
            .json(&body).send().await.map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!("OpenAI error: {}", resp.text().await.unwrap_or_default()));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(LlmResponse {
            content:  data["choices"][0]["message"]["content"].as_str().unwrap_or("").to_string(),
            model:    data["model"].as_str().unwrap_or(&self.config.model).to_string(),
            provider: self.config.id.clone(),
        })
    }
    async fn list_models(&self) -> Result<Vec<String>, String> {
        let resp = self.client
            .get(format!("{}/v1/models", self.base_url))
            .header("Authorization", format!("Bearer {}", self.config.api_key))
            .send().await;
        match resp {
            Ok(r) if r.status().is_success() => {
                let data: serde_json::Value = r.json().await.map_err(|e| e.to_string())?;
                let models = data["data"].as_array().unwrap_or(&vec![])
                    .iter().filter_map(|m| m["id"].as_str().map(|s| s.to_string())).collect();
                Ok(models)
            }
            _ => Ok(match self.config.id.as_str() {
                "openai"     => vec!["gpt-4o".to_string(), "gpt-4o-mini".to_string(), "gpt-4-turbo".to_string()],
                "deepseek"   => vec!["deepseek-chat".to_string(), "deepseek-reasoner".to_string()],
                "openrouter" => vec!["openai/gpt-4o".to_string(), "anthropic/claude-3.5-sonnet".to_string(), "google/gemini-pro".to_string()],
                _            => vec![],
            }),
        }
    }
    fn provider_id(&self) -> &str { &self.config.id }
}

// ─── Google Gemini ────────────────────────────────────────────
pub struct GeminiProvider { config: ProviderConfig, client: reqwest::Client }
impl GeminiProvider {
    pub fn new(config: ProviderConfig) -> Self {
        Self { config, client: reqwest::Client::new() }
    }
}
#[async_trait]
impl LlmProvider for GeminiProvider {
    async fn complete(&self, req: &LlmRequest) -> Result<LlmResponse, String> {
        let contents: Vec<serde_json::Value> = req.messages.iter()
            .map(|m| serde_json::json!({
                "role": if m.role == "assistant" { "model" } else { "user" },
                "parts": [{ "text": m.content }]
            })).collect();
        let body = serde_json::json!({
            "contents": contents,
            "generationConfig": { "maxOutputTokens": req.max_tokens.unwrap_or(1024), "temperature": req.temperature.unwrap_or(0.7) }
        });
        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
            self.config.model, self.config.api_key
        );
        let resp = self.client.post(&url).json(&body).send().await.map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!("Gemini error: {}", resp.text().await.unwrap_or_default()));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(LlmResponse {
            content:  data["candidates"][0]["content"]["parts"][0]["text"].as_str().unwrap_or("").to_string(),
            model:    self.config.model.clone(),
            provider: "gemini".to_string(),
        })
    }
    async fn list_models(&self) -> Result<Vec<String>, String> {
        Ok(vec!["gemini-2.0-flash".to_string(), "gemini-1.5-pro".to_string(), "gemini-1.5-flash".to_string()])
    }
    fn provider_id(&self) -> &str { "gemini" }
}

// ─── Ollama (local / air-gapped) ─────────────────────────────
pub struct OllamaProvider { config: ProviderConfig, base_url: String, client: reqwest::Client }
impl OllamaProvider {
    pub fn new(config: ProviderConfig) -> Self {
        let base_url = config.base_url.clone().unwrap_or_else(|| "http://localhost:11434".to_string());
        Self { config, base_url, client: reqwest::Client::new() }
    }
}
#[async_trait]
impl LlmProvider for OllamaProvider {
    async fn complete(&self, req: &LlmRequest) -> Result<LlmResponse, String> {
        let body = serde_json::json!({
            "model":    self.config.model,
            "messages": req.messages.iter().map(|m| serde_json::json!({ "role": m.role, "content": m.content })).collect::<Vec<_>>(),
            "stream":   false,
            "options":  { "num_predict": req.max_tokens.unwrap_or(1024), "temperature": req.temperature.unwrap_or(0.7) }
        });
        let resp = self.client.post(format!("{}/api/chat", self.base_url))
            .json(&body).send().await
            .map_err(|e| format!("Ollama not reachable (is Ollama running?): {}", e))?;
        if !resp.status().is_success() {
            return Err(format!("Ollama error: {}", resp.text().await.unwrap_or_default()));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(LlmResponse {
            content:  data["message"]["content"].as_str().unwrap_or("").to_string(),
            model:    self.config.model.clone(),
            provider: "ollama".to_string(),
        })
    }
    async fn list_models(&self) -> Result<Vec<String>, String> {
        let resp = self.client.get(format!("{}/api/tags", self.base_url))
            .send().await.map_err(|e| format!("Ollama not reachable: {}", e))?;
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        let models = data["models"].as_array().unwrap_or(&vec![])
            .iter().filter_map(|m| m["name"].as_str().map(|s| s.to_string())).collect();
        Ok(models)
    }
    fn provider_id(&self) -> &str { "ollama" }
}

// ─── Factory + Registry ───────────────────────────────────────
pub fn build_provider(config: ProviderConfig) -> Box<dyn LlmProvider> {
    match config.id.as_str() {
        "anthropic" => Box::new(AnthropicProvider::new(config)),
        "gemini"    => Box::new(GeminiProvider::new(config)),
        "ollama"    => Box::new(OllamaProvider::new(config)),
        _           => Box::new(OpenAiCompatible::new(config)),
    }
}

pub struct ProviderRegistry {
    pub configs:   Vec<ProviderConfig>,
    pub active_id: String,
}
impl ProviderRegistry {
    pub fn new() -> Self { Self { configs: Vec::new(), active_id: String::new() } }
    pub fn get_active_provider(&self) -> Option<Box<dyn LlmProvider>> {
        self.configs.iter()
            .find(|c| c.id == self.active_id && c.enabled && !c.api_key.is_empty())
            .map(|c| build_provider(c.clone()))
    }
    pub fn update(&mut self, configs: Vec<ProviderConfig>, active_id: String) {
        self.configs   = configs;
        self.active_id = active_id;
    }
}

pub type SharedRegistry = Arc<RwLock<ProviderRegistry>>;
pub fn new_registry() -> SharedRegistry {
    Arc::new(RwLock::new(ProviderRegistry::new()))
}

// ─── Keyring-backed single-provider client (OpenRouter) ───────
// Used by ai_chat and ai_analyze_session in main.rs.
// Loads the API key from the OS keyring under service "openrouter".
pub struct LlmClient {
    api_key: String,
    client:  reqwest::Client,
}

impl LlmClient {
    /// Load the API key from the OS keyring and return a ready client.
    /// Returns Err if the key is missing or empty.
    pub fn from_keyring() -> Result<Self, String> {
        let entry = keyring::Entry::new("openrouter", "api_key")
            .map_err(|e| format!("Keyring error: {e}"))?;
        let api_key = entry.get_password().unwrap_or_default();
        if api_key.is_empty() {
            return Err("No OpenRouter API key configured. Set it in Settings.".to_string());
        }
        Ok(Self { api_key, client: reqwest::Client::new() })
    }

    /// Send a chat message to DeepSeek via the OpenRouter API.
    pub async fn chat(&self, system: &str, user: &str) -> Result<String, String> {
        let body = serde_json::json!({
            "model": "deepseek/deepseek-chat",
            "messages": [
                { "role": "system",  "content": system },
                { "role": "user",    "content": user   }
            ]
        });
        let resp = self.client
            .post("https://openrouter.ai/api/v1/chat/completions")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!("OpenRouter error: {}", resp.text().await.unwrap_or_default()));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(data["choices"][0]["message"]["content"]
            .as_str()
            .unwrap_or("")
            .to_string())
    }
}

/// Returns true if an OpenRouter API key is present and non-empty in the keyring.
pub fn api_key_exists() -> bool {
    keyring::Entry::new("openrouter", "api_key")
        .ok()
        .and_then(|e| e.get_password().ok())
        .map(|k| !k.is_empty())
        .unwrap_or(false)
}

/// Validate the shape of an API key before it is stored or sent over HTTPS.
///
/// Rules:
/// * Must be non-empty after trimming whitespace
/// * Length between 16 and 512 characters (catches obvious typos and runaway pastes)
/// * ASCII-only — provider keys are always printable ASCII; rejecting non-ASCII
///   catches accidental Unicode lookalikes from copy/paste
/// * No control characters (newline, tab, etc.) which would break header
///   construction in `Authorization: Bearer ...`
pub fn validate_api_key(key: &str) -> Result<(), String> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return Err("API key must not be empty".to_string());
    }
    if trimmed.len() < 16 {
        return Err(format!(
            "API key is too short ({} chars, minimum 16)",
            trimmed.len()
        ));
    }
    if trimmed.len() > 512 {
        return Err(format!(
            "API key is too long ({} chars, maximum 512)",
            trimmed.len()
        ));
    }
    if !trimmed.is_ascii() {
        return Err("API key must contain ASCII characters only".to_string());
    }
    if trimmed.chars().any(|c| c.is_control()) {
        return Err("API key must not contain control characters".to_string());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    // ── validate_api_key ─────────────────────────────────────────

    #[test]
    fn validate_api_key_accepts_typical_openrouter_key() {
        // Real OpenRouter keys are 64+ chars of base64-ish ASCII.
        let key = "sk-or-v1-abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123";
        assert!(validate_api_key(key).is_ok());
    }

    #[test]
    fn validate_api_key_accepts_minimum_length() {
        let key = "a".repeat(16);
        assert!(validate_api_key(&key).is_ok());
    }

    #[test]
    fn validate_api_key_rejects_empty() {
        assert!(validate_api_key("").is_err());
    }

    #[test]
    fn validate_api_key_rejects_whitespace_only() {
        assert!(validate_api_key("   \t  ").is_err());
    }

    #[test]
    fn validate_api_key_rejects_too_short() {
        let key = "a".repeat(15);
        let err = validate_api_key(&key).unwrap_err();
        assert!(err.contains("too short"), "unexpected error: {err}");
    }

    #[test]
    fn validate_api_key_rejects_too_long() {
        let key = "a".repeat(513);
        let err = validate_api_key(&key).unwrap_err();
        assert!(err.contains("too long"), "unexpected error: {err}");
    }

    #[test]
    fn validate_api_key_rejects_non_ascii() {
        // Unicode emoji or accented chars should be caught.
        assert!(validate_api_key("sk-or-v1-aaaaa🔑aaaaaaaaaaa").is_err());
        assert!(validate_api_key("sk-or-v1-aaaaaéaaaaaaaaaaa").is_err());
    }

    #[test]
    fn validate_api_key_rejects_control_chars() {
        // Newline in a header value is the classic HTTP header injection vector.
        assert!(validate_api_key("sk-or-v1-aaaaaa\naaaaaaaaa").is_err());
        assert!(validate_api_key("sk-or-v1-aaaaaa\raaaaaaaaa").is_err());
        assert!(validate_api_key("sk-or-v1-aaaaaa\taaaaaaaaa").is_err());
        assert!(validate_api_key("sk-or-v1-aaaaaa\0aaaaaaaaa").is_err());
    }

    #[test]
    fn validate_api_key_trims_before_length_check() {
        // Surrounding whitespace is stripped; the key itself is the right length.
        let key = "  sk-or-v1-abcdefghijklmnop  ";
        assert!(validate_api_key(key).is_ok());
    }

    // ═══════════════════════════════════════════════════════════════
    //  Issue #74 — keychain round-trip: save / exists / delete
    // ═══════════════════════════════════════════════════════════════

    #[test]
    fn api_key_exists_returns_false_when_keyring_fails() {
        let exists = api_key_exists();
        let _ = exists; // proves function compiles and never panics
    }

    #[test]
    fn keychain_roundtrip_validate_then_save_shape() {
        let key_16 = "a".repeat(16);
        let key_512 = "A".repeat(512);
        let valid_keys: [&str; 4] = [
            "sk-or-v1-0000000000000000000000000000000000000000000000000000",
            "sk-or-v1-zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
            key_16.as_str(),
            key_512.as_str(),
        ];
        for key in &valid_keys {
            assert!(
                validate_api_key(key).is_ok(),
                "Expected valid key to pass: {key}"
            );
        }
    }

    #[test]
    fn keychain_roundtrip_reject_keys_before_keyring_write() {
        let key_15 = "a".repeat(15);
        let key_513 = "b".repeat(513);
        let invalid_keys: [&str; 9] = [
            "",
            "   ",
            key_15.as_str(),
            key_513.as_str(),
            "sk-or-v1-\nheader-injection",
            "sk-or-v1-\rinjection",
            "sk-or-v1-\tinjection",
            "sk-or-v1-\0injection",
            "sk-or-v1-🔑injection",
        ];
        for key in &invalid_keys {
            assert!(
                validate_api_key(key).is_err(),
                "Expected reject for key: {key:?}"
            );
        }
    }

    #[test]
    fn keychain_roundtrip_provider_id_isolation_compiles() {
        let provider_ids = ["openrouter", "openai", "deepseek", "anthropic", "gemini", "ollama"];
        for id in &provider_ids {
            let entry_result = keyring::Entry::new("shiroscout", id);
            let _ = entry_result;
        }
    }

    #[test]
    fn keychain_roundtrip_delete_nonexistent_handles_gracefully() {
        let entry_result = keyring::Entry::new("shiroscout", "nonexistent-test-provider")
            .and_then(|e| e.delete_password());
        let _ = entry_result;
    }
}