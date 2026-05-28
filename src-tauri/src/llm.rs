// src-tauri/src/llm.rs
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LlmMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LlmRequest {
    pub messages: Vec<LlmMessage>,
    pub max_tokens: Option<u32>,
    pub temperature: Option<f32>,
    pub system: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LlmResponse {
    pub content: String,
    pub model: String,
    pub provider: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProviderConfig {
    pub id: String,
    pub api_key: String,
    pub base_url: Option<String>,
    pub model: String,
    pub enabled: bool,
}

#[async_trait]
pub trait LlmProvider: Send + Sync {
    async fn complete(&self, req: &LlmRequest) -> Result<LlmResponse, String>;
    async fn list_models(&self) -> Result<Vec<String>, String>;
    fn provider_id(&self) -> &str;
}

// ─── Anthropic ────────────────────────────────────────────────
pub struct AnthropicProvider {
    config: ProviderConfig,
    client: reqwest::Client,
}
impl AnthropicProvider {
    pub fn new(config: ProviderConfig) -> Self {
        Self {
            config,
            client: reqwest::Client::new(),
        }
    }
}
#[async_trait]
impl LlmProvider for AnthropicProvider {
    async fn complete(&self, req: &LlmRequest) -> Result<LlmResponse, String> {
        // FIX: removed unused `system` variable assignment
        let system_content = req
            .system
            .clone()
            .or_else(|| {
                req.messages
                    .iter()
                    .find(|m| m.role == "system")
                    .map(|m| m.content.clone())
            })
            .unwrap_or_default();

        let messages: Vec<serde_json::Value> = req
            .messages
            .iter()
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

        let resp = self
            .client
            .post("https://api.anthropic.com/v1/messages")
            .header("x-api-key", &self.config.api_key)
            .header("anthropic-version", "2023-06-01")
            .header("content-type", "application/json")
            .json(&body)
            .send()
            .await
            .map_err(|e| e.to_string())?;

        if !resp.status().is_success() {
            return Err(format!(
                "Anthropic error: {}",
                resp.text().await.unwrap_or_default()
            ));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(LlmResponse {
            content: data["content"][0]["text"]
                .as_str()
                .unwrap_or("")
                .to_string(),
            model: data["model"]
                .as_str()
                .unwrap_or(&self.config.model)
                .to_string(),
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
    fn provider_id(&self) -> &str {
        "anthropic"
    }
}

// ─── OpenAI-compatible (OpenAI / DeepSeek / OpenRouter) ───────
pub struct OpenAiCompatible {
    config: ProviderConfig,
    base_url: String,
    client: reqwest::Client,
}
impl OpenAiCompatible {
    pub fn new(config: ProviderConfig) -> Self {
        let base_url = config
            .base_url
            .clone()
            .unwrap_or_else(|| "https://api.openai.com".to_string());
        Self {
            config,
            base_url,
            client: reqwest::Client::new(),
        }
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
        let resp = self
            .client
            .post(format!("{}/v1/chat/completions", self.base_url))
            .header("Authorization", format!("Bearer {}", self.config.api_key))
            .json(&body)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!(
                "OpenAI error: {}",
                resp.text().await.unwrap_or_default()
            ));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(LlmResponse {
            content: data["choices"][0]["message"]["content"]
                .as_str()
                .unwrap_or("")
                .to_string(),
            model: data["model"]
                .as_str()
                .unwrap_or(&self.config.model)
                .to_string(),
            provider: self.config.id.clone(),
        })
    }
    async fn list_models(&self) -> Result<Vec<String>, String> {
        let resp = self
            .client
            .get(format!("{}/v1/models", self.base_url))
            .header("Authorization", format!("Bearer {}", self.config.api_key))
            .send()
            .await;
        match resp {
            Ok(r) if r.status().is_success() => {
                let data: serde_json::Value = r.json().await.map_err(|e| e.to_string())?;
                let models = data["data"]
                    .as_array()
                    .unwrap_or(&vec![])
                    .iter()
                    .filter_map(|m| m["id"].as_str().map(|s| s.to_string()))
                    .collect();
                Ok(models)
            }
            _ => Ok(match self.config.id.as_str() {
                "openai" => vec![
                    "gpt-4o".to_string(),
                    "gpt-4o-mini".to_string(),
                    "gpt-4-turbo".to_string(),
                ],
                "deepseek" => vec!["deepseek-chat".to_string(), "deepseek-reasoner".to_string()],
                "openrouter" => vec![
                    "openai/gpt-4o".to_string(),
                    "anthropic/claude-3.5-sonnet".to_string(),
                    "google/gemini-pro".to_string(),
                ],
                _ => vec![],
            }),
        }
    }
    fn provider_id(&self) -> &str {
        &self.config.id
    }
}

// ─── Google Gemini ────────────────────────────────────────────
pub struct GeminiProvider {
    config: ProviderConfig,
    client: reqwest::Client,
}
impl GeminiProvider {
    pub fn new(config: ProviderConfig) -> Self {
        Self {
            config,
            client: reqwest::Client::new(),
        }
    }
}
#[async_trait]
impl LlmProvider for GeminiProvider {
    async fn complete(&self, req: &LlmRequest) -> Result<LlmResponse, String> {
        let contents: Vec<serde_json::Value> = req
            .messages
            .iter()
            .map(|m| {
                serde_json::json!({
                    "role": if m.role == "assistant" { "model" } else { "user" },
                    "parts": [{ "text": m.content }]
                })
            })
            .collect();
        let body = serde_json::json!({
            "contents": contents,
            "generationConfig": { "maxOutputTokens": req.max_tokens.unwrap_or(1024), "temperature": req.temperature.unwrap_or(0.7) }
        });
        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
            self.config.model, self.config.api_key
        );
        let resp = self
            .client
            .post(&url)
            .json(&body)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!(
                "Gemini error: {}",
                resp.text().await.unwrap_or_default()
            ));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(LlmResponse {
            content: data["candidates"][0]["content"]["parts"][0]["text"]
                .as_str()
                .unwrap_or("")
                .to_string(),
            model: self.config.model.clone(),
            provider: "gemini".to_string(),
        })
    }
    async fn list_models(&self) -> Result<Vec<String>, String> {
        Ok(vec![
            "gemini-2.0-flash".to_string(),
            "gemini-1.5-pro".to_string(),
            "gemini-1.5-flash".to_string(),
        ])
    }
    fn provider_id(&self) -> &str {
        "gemini"
    }
}

// ─── Ollama (local / air-gapped) ─────────────────────────────
pub struct OllamaProvider {
    config: ProviderConfig,
    base_url: String,
    client: reqwest::Client,
}
impl OllamaProvider {
    pub fn new(config: ProviderConfig) -> Self {
        let base_url = config
            .base_url
            .clone()
            .unwrap_or_else(|| "http://localhost:11434".to_string());
        Self {
            config,
            base_url,
            client: reqwest::Client::new(),
        }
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
        let resp = self
            .client
            .post(format!("{}/api/chat", self.base_url))
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("Ollama not reachable (is Ollama running?): {}", e))?;
        if !resp.status().is_success() {
            return Err(format!(
                "Ollama error: {}",
                resp.text().await.unwrap_or_default()
            ));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(LlmResponse {
            content: data["message"]["content"]
                .as_str()
                .unwrap_or("")
                .to_string(),
            model: self.config.model.clone(),
            provider: "ollama".to_string(),
        })
    }
    async fn list_models(&self) -> Result<Vec<String>, String> {
        let resp = self
            .client
            .get(format!("{}/api/tags", self.base_url))
            .send()
            .await
            .map_err(|e| format!("Ollama not reachable: {}", e))?;
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        let models = data["models"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .filter_map(|m| m["name"].as_str().map(|s| s.to_string()))
            .collect();
        Ok(models)
    }
    fn provider_id(&self) -> &str {
        "ollama"
    }
}

// ─── Factory + Registry ───────────────────────────────────────
pub fn build_provider(config: ProviderConfig) -> Box<dyn LlmProvider> {
    match config.id.as_str() {
        "anthropic" => Box::new(AnthropicProvider::new(config)),
        "gemini" => Box::new(GeminiProvider::new(config)),
        "ollama" => Box::new(OllamaProvider::new(config)),
        _ => Box::new(OpenAiCompatible::new(config)),
    }
}

pub struct ProviderRegistry {
    pub configs: Vec<ProviderConfig>,
    pub active_id: String,
}
impl ProviderRegistry {
    pub fn new() -> Self {
        Self {
            configs: Vec::new(),
            active_id: String::new(),
        }
    }
    pub fn get_active_provider(&self) -> Option<Box<dyn LlmProvider>> {
        self.configs
            .iter()
            .find(|c| c.id == self.active_id && c.enabled && !c.api_key.is_empty())
            .map(|c| build_provider(c.clone()))
    }
    pub fn update(&mut self, configs: Vec<ProviderConfig>, active_id: String) {
        self.configs = configs;
        self.active_id = active_id;
    }
}

pub type SharedRegistry = Arc<RwLock<ProviderRegistry>>;
pub fn new_registry() -> SharedRegistry {
    Arc::new(RwLock::new(ProviderRegistry::new()))
}

// ─── Simple stateless client (keyring-backed, OpenRouter/DeepSeek) ──────────

/// Service name used by all keyring entries.
pub const KEYRING_SERVICE: &str = "openrouter";
/// OpenRouter base URL.
const OPENROUTER_BASE: &str = "https://openrouter.ai/api/v1";
/// Default model used for all ShiroAI calls.
const DEFAULT_MODEL: &str = "deepseek/deepseek-chat";

pub struct LlmClient {
    api_key: String,
    client: reqwest::Client,
}

impl LlmClient {
    /// Load the API key from the OS keyring and build a client.
    /// Returns `Err` if no key is stored.
    pub fn from_keyring() -> Result<Self, String> {
        let entry = keyring::Entry::new("shiroscout", KEYRING_SERVICE)
            .map_err(|e| format!("Keyring error: {e}"))?;
        let api_key = entry
            .get_password()
            .map_err(|_| "No OpenRouter API key stored. Set it in Settings → AI.".to_string())?;
        if api_key.trim().is_empty() {
            return Err("OpenRouter API key is empty. Set it in Settings → AI.".to_string());
        }
        Ok(Self {
            api_key,
            client: reqwest::Client::new(),
        })
    }

    /// Send a single-turn chat request and return the text content.
    pub async fn chat(&self, system: &str, user: &str) -> Result<String, String> {
        let body = serde_json::json!({
            "model": DEFAULT_MODEL,
            "messages": [
                { "role": "system", "content": system },
                { "role": "user",   "content": user   }
            ],
            "max_tokens": 1024,
            "temperature": 0.3,
        });
        let resp = self
            .client
            .post(format!("{OPENROUTER_BASE}/chat/completions"))
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("HTTP-Referer", "https://github.com/myitscloud/shiroscout")
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("OpenRouter request failed: {e}"))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(format!("OpenRouter {status}: {body}"));
        }

        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        let content = data["choices"][0]["message"]["content"]
            .as_str()
            .unwrap_or("")
            .to_string();
        Ok(content)
    }
}

/// Return `true` if an OpenRouter API key is stored in the keyring (non-empty).
pub fn api_key_exists() -> bool {
    keyring::Entry::new("shiroscout", KEYRING_SERVICE)
        .ok()
        .and_then(|e| e.get_password().ok())
        .map(|k| !k.trim().is_empty())
        .unwrap_or(false)
}
