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

// ─── OpenRouter / DeepSeek single-provider client ────────────
// Used by ai_chat, ai_analyze_session, get_api_key_status commands.
// Kept separate from the multi-provider registry above so PR #64 can
// replace the registry wholesale without breaking these commands.

const OPENROUTER_BASE: &str = "https://openrouter.ai/api/v1";
const DEEPSEEK_MODEL: &str = "deepseek/deepseek-chat";

#[derive(Debug, serde::Serialize, serde::Deserialize)]
struct ChatRequest {
    model: String,
    messages: Vec<LlmMessage>,
    max_tokens: u32,
}

#[derive(Debug, serde::Deserialize)]
struct ChatResponse {
    choices: Vec<ChatChoice>,
    #[serde(default)]
    error: Option<ChatApiError>,
}

#[derive(Debug, serde::Deserialize)]
struct ChatChoice {
    message: LlmMessage,
}

#[derive(Debug, serde::Deserialize)]
struct ChatApiError {
    message: String,
}

pub struct LlmClient {
    api_key: String,
    client: reqwest::Client,
}

impl LlmClient {
    pub fn new(api_key: String) -> Self {
        Self {
            api_key,
            client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(30))
                .build()
                .unwrap_or_default(),
        }
    }

    pub fn from_keyring() -> Result<Self, String> {
        let entry = keyring::Entry::new("shiroscout", "openrouter")
            .map_err(|e| format!("Keyring error: {e}"))?;
        let key = entry
            .get_password()
            .map_err(|_| "OpenRouter API key not found. Set it in Settings → AI.".to_string())?;
        if key.trim().is_empty() {
            return Err("OpenRouter API key is empty. Set it in Settings → AI.".to_string());
        }
        Ok(Self::new(key))
    }

    pub async fn chat(&self, system_prompt: &str, user_message: &str) -> Result<String, String> {
        let body = ChatRequest {
            model: DEEPSEEK_MODEL.to_string(),
            max_tokens: 2048,
            messages: vec![
                LlmMessage {
                    role: "system".to_string(),
                    content: system_prompt.to_string(),
                },
                LlmMessage {
                    role: "user".to_string(),
                    content: user_message.to_string(),
                },
            ],
        };
        let resp = self
            .client
            .post(format!("{OPENROUTER_BASE}/chat/completions"))
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("HTTP-Referer", "https://shiroscout.app")
            .header("X-Title", "ShiroScout")
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("OpenRouter request failed: {e}"))?;
        let status = resp.status();
        let raw: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse OpenRouter response: {e}"))?;
        if !status.is_success() {
            let msg = raw["error"]["message"]
                .as_str()
                .unwrap_or("Unknown API error");
            return Err(format!("OpenRouter HTTP {status}: {msg}"));
        }
        let chat_resp: ChatResponse = serde_json::from_value(raw)
            .map_err(|e| format!("Unexpected OpenRouter response shape: {e}"))?;
        if let Some(err) = chat_resp.error {
            return Err(format!("OpenRouter API error: {}", err.message));
        }
        chat_resp
            .choices
            .into_iter()
            .next()
            .map(|c| c.message.content)
            .ok_or_else(|| "OpenRouter returned no choices".to_string())
    }
}

pub fn api_key_exists() -> bool {
    keyring::Entry::new("shiroscout", "openrouter")
        .ok()
        .and_then(|e| e.get_password().ok())
        .map(|k| !k.trim().is_empty())
        .unwrap_or(false)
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
