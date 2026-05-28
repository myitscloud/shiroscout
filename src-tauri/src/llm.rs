// src-tauri/src/llm.rs
// OpenRouter + DeepSeek single-provider LLM integration.
// OpenRouter is OpenAI-compatible: https://openrouter.ai/api/v1
// Model: deepseek/deepseek-chat
// Auth:  Bearer {api_key} stored in OS keyring under service "openrouter"

use serde::{Deserialize, Serialize};

// ─── Public types kept for main.rs compatibility ──────────────

/// A single chat message (role + content).
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LlmMessage {
    pub role: String,
    pub content: String,
}

/// Wire format sent to OpenRouter /chat/completions.
#[derive(Debug, Serialize, Deserialize)]
struct ChatRequest {
    model: String,
    messages: Vec<LlmMessage>,
    max_tokens: u32,
}

/// Partial shape of the OpenRouter JSON response we care about.
#[derive(Debug, Deserialize)]
struct ChatResponse {
    choices: Vec<Choice>,
    #[serde(default)]
    error: Option<ApiError>,
}

#[derive(Debug, Deserialize)]
struct Choice {
    message: LlmMessage,
}

#[derive(Debug, Deserialize)]
struct ApiError {
    message: String,
}

// ─── LlmClient ───────────────────────────────────────────────

const OPENROUTER_BASE: &str = "https://openrouter.ai/api/v1";
const DEEPSEEK_MODEL: &str = "deepseek/deepseek-chat";

pub struct LlmClient {
    api_key: String,
    client: reqwest::Client,
}

impl LlmClient {
    /// Construct a client with an explicit API key.
    pub fn new(api_key: String) -> Self {
        Self {
            api_key,
            client: reqwest::Client::new(),
        }
    }

    /// Load the API key from the OS keyring (service = "openrouter") and
    /// return a ready-to-use client, or an error string if the key is absent.
    pub fn from_keyring() -> Result<Self, String> {
        let entry = keyring::Entry::new("openrouter", "api_key")
            .map_err(|e| format!("Keyring error: {e}"))?;
        let key = entry
            .get_password()
            .map_err(|_| "OpenRouter API key not found. Set it in Settings → AI.".to_string())?;
        if key.trim().is_empty() {
            return Err("OpenRouter API key is empty. Set it in Settings → AI.".to_string());
        }
        Ok(Self::new(key))
    }

    /// Send a chat request to OpenRouter and return the assistant reply text.
    pub async fn chat(&self, system_prompt: &str, user_message: &str) -> Result<String, String> {
        let messages = vec![
            LlmMessage {
                role: "system".to_string(),
                content: system_prompt.to_string(),
            },
            LlmMessage {
                role: "user".to_string(),
                content: user_message.to_string(),
            },
        ];

        let body = ChatRequest {
            model: DEEPSEEK_MODEL.to_string(),
            messages,
            max_tokens: 2048,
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

        // Deserialize regardless of status so we can surface API-level error messages.
        let raw: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse OpenRouter response: {e}"))?;

        if !status.is_success() {
            // Try to extract a human-readable message from the JSON error body.
            let msg = raw["error"]["message"]
                .as_str()
                .unwrap_or("Unknown API error");
            return Err(format!("OpenRouter HTTP {status}: {msg}"));
        }

        // Deserialize the success shape.
        let chat_resp: ChatResponse = serde_json::from_value(raw)
            .map_err(|e| format!("Unexpected OpenRouter response shape: {e}"))?;

        // Surface an explicit API error if present even on 2xx (some providers do this).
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

// ─── API key helpers ──────────────────────────────────────────

/// Return true if an OpenRouter API key is stored in the keyring.
pub fn api_key_exists() -> bool {
    keyring::Entry::new("openrouter", "api_key")
        .ok()
        .and_then(|e| e.get_password().ok())
        .map(|k| !k.trim().is_empty())
        .unwrap_or(false)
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
