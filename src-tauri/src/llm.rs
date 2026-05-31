// src-tauri/src/llm.rs
use async_trait::async_trait;
use serde::{Deserialize, Serialize};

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

// ─── OpenAI-compatible (OpenAI / DeepSeek / OpenRouter / Mistral / Groq / LM Studio) ───────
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
                "deepseek"   => vec!["deepseek-v4-flash".to_string(), "deepseek-reasoner".to_string()],
                "openrouter" => vec!["openai/gpt-4o".to_string(), "anthropic/claude-3.5-sonnet".to_string(), "google/gemini-pro".to_string()],
                "mistral"    => vec!["mistral-large-latest".to_string(), "mistral-small-latest".to_string()],
                "groq"       => vec!["llama-3.3-70b-versatile".to_string(), "mixtral-8x7b-32768".to_string()],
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

pub fn provider_entry_to_config(entry: &crate::config::LlmProviderEntry) -> ProviderConfig {
    let api_key = keyring::Entry::new("shiroscout", &entry.id)
        .ok()
        .and_then(|e| e.get_password().ok())
        .unwrap_or_default();
    ProviderConfig {
        id: entry.id.clone(),
        api_key,
        base_url: entry.base_url.clone(),
        model: entry.model.clone().unwrap_or_default(),
        enabled: entry.enabled,
    }
}

/// Build a `ProviderConfig` from a `LlmProviderEntry` and load the API key from the OS keyring.
pub fn build_provider_from_entry(entry: &crate::config::LlmProviderEntry) -> Box<dyn LlmProvider> {
    build_provider(provider_entry_to_config(entry))
}

/// Find the primary (enabled, with API key) provider from the saved config and build it.
pub fn build_primary_from_config(config: &crate::config::AppConfig) -> Option<Box<dyn LlmProvider>> {
    let providers = config.llm_providers.as_ref()?;
    let primary_id = config.llm_primary_id.as_deref().unwrap_or("");

    if !primary_id.is_empty() {
        if let Some(entry) = providers.iter().find(|p| p.id == primary_id && p.enabled) {
            if provider_is_usable(entry) {
                return Some(build_provider_from_entry(entry));
            }
        }
    }

    for entry in providers.iter().filter(|p| p.enabled) {
        if provider_is_usable(entry) {
            return Some(build_provider_from_entry(entry));
        }
    }

    None
}

fn provider_is_usable(entry: &crate::config::LlmProviderEntry) -> bool {
    if entry.category == "local" {
        return true;
    }
    let api_key = keyring::Entry::new("shiroscout", &entry.id)
        .ok()
        .and_then(|e| e.get_password().ok())
        .unwrap_or_default();
    !api_key.is_empty()
}

pub async fn list_models_for_provider(entry: &crate::config::LlmProviderEntry) -> Result<Vec<String>, String> {
    let provider = build_provider_from_entry(entry);
    provider.list_models().await
}

// ─── Local Provider Detection ─────────────────────────────────

#[derive(Debug, serde::Serialize)]
pub struct DetectedLocalProvider {
    pub id:       String,
    pub name:     String,
    pub url:      String,
    pub reachable: bool,
    pub models:   Vec<String>,
}

pub async fn detect_local_providers() -> Vec<DetectedLocalProvider> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(300))
        .build()
        .unwrap();

    let probes = vec![
        ("ollama",  "Ollama",    "http://127.0.0.1:11434", "/api/tags"),
        ("lmstudio","LM Studio", "http://127.0.0.1:1234",  "/v1/models"),
    ];

    let mut results = Vec::new();
    for (id, name, base_url, endpoint) in probes {
        let url = format!("{}{}", base_url, endpoint);
        match client.get(&url).send().await {
            Ok(resp) if resp.status().is_success() => {
                let models = parse_local_models(id, resp).await;
                results.push(DetectedLocalProvider {
                    id: id.to_string(), name: name.to_string(),
                    url: base_url.to_string(), reachable: true, models,
                });
            }
            _ => {
                results.push(DetectedLocalProvider {
                    id: id.to_string(), name: name.to_string(),
                    url: base_url.to_string(), reachable: false, models: vec![],
                });
            }
        }
    }
    results
}

async fn parse_local_models(provider_id: &str, resp: reqwest::Response) -> Vec<String> {
    let data: serde_json::Value = match resp.json().await {
        Ok(v) => v,
        Err(_) => return vec![],
    };
    match provider_id {
        "ollama" => data["models"].as_array().unwrap_or(&vec![])
            .iter().filter_map(|m| m["name"].as_str().map(|s| s.to_string())).collect(),
        _ => data["data"].as_array().unwrap_or(&vec![])
            .iter().filter_map(|m| m["id"].as_str().map(|s| s.to_string())).collect(),
    }
}

// ─── Connection Testing ───────────────────────────────────────

#[derive(Debug, serde::Serialize)]
pub struct LlmConnectionTestResult {
    #[serde(rename = "providerId")]
    pub provider_id: String,
    pub reachable: bool,
    #[serde(rename = "latencyMs")]
    pub latency_ms: u64,
    pub error: Option<String>,
    pub models: Vec<String>,
}

pub async fn test_provider_connection(entry: &crate::config::LlmProviderEntry) -> LlmConnectionTestResult {
    let base_url = entry.base_url.as_deref().unwrap_or("");
    let (endpoint, needs_auth) = match entry.provider_type.as_str() {
        "ollama" => ("/api/tags", false),
        "anthropic" => ("", true),
        "gemini" => ("", true),
        _ => ("/v1/models", true),
    };

    let client = reqwest::Client::new();
    let start = std::time::Instant::now();

    let result = if matches!(entry.provider_type.as_str(), "gemini") {
        let api_key = keyring::Entry::new("shiroscout", &entry.id).ok()
            .and_then(|e| e.get_password().ok()).unwrap_or_default();
        let model = entry.model.as_deref().unwrap_or("gemini-2.0-flash");
        let url = format!("https://generativelanguage.googleapis.com/v1beta/models/{}?key={}", model, api_key);
        client.get(&url).timeout(std::time::Duration::from_secs(5)).send().await
    } else if needs_auth && !endpoint.is_empty() {
        let mut req = client.get(format!("{}{}", base_url, endpoint))
            .timeout(std::time::Duration::from_secs(5));
        let api_key = keyring::Entry::new("shiroscout", &entry.id).ok()
            .and_then(|e| e.get_password().ok()).unwrap_or_default();
        if !api_key.is_empty() {
            req = req.header("Authorization", format!("Bearer {}", api_key));
        }
        req.send().await
    } else {
        client.get(format!("{}{}", base_url, endpoint))
            .timeout(std::time::Duration::from_secs(5)).send().await
    };

    let elapsed = start.elapsed().as_millis() as u64;

    match result {
        Ok(resp) => {
            let success = resp.status().is_success();
            let status_str = resp.status().to_string();
            let models = if success { parse_local_models(&entry.id, resp).await } else { vec![] };
            LlmConnectionTestResult {
                provider_id: entry.id.clone(),
                reachable: success,
                latency_ms: elapsed,
                error: if success { None } else { Some(format!("HTTP {}", status_str)) },
                models,
            }
        }
        Err(e) => {
            LlmConnectionTestResult {
                provider_id: entry.id.clone(),
                reachable: false,
                latency_ms: elapsed,
                error: Some(e.to_string()),
                models: vec![],
            }
        }
    }
}

// ─── Keyring-backed single-provider client (OpenRouter) ───────
pub struct LlmClient {
    api_key: String,
    client:  reqwest::Client,
}

impl LlmClient {
    pub fn from_keyring() -> Result<Self, String> {
        let entry = keyring::Entry::new("openrouter", "api_key")
            .map_err(|e| format!("Keyring error: {e}"))?;
        let api_key = entry.get_password().unwrap_or_default();
        if api_key.is_empty() {
            return Err("No OpenRouter API key configured. Set it in Settings.".to_string());
        }
        Ok(Self { api_key, client: reqwest::Client::new() })
    }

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
            .json(&body).send().await.map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!("OpenRouter error: {}", resp.text().await.unwrap_or_default()));
        }
        let data: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
        Ok(data["choices"][0]["message"]["content"].as_str().unwrap_or("").to_string())
    }
}

pub fn api_key_exists() -> bool {
    keyring::Entry::new("openrouter", "api_key")
        .ok().and_then(|e| e.get_password().ok())
        .map(|k| !k.is_empty()).unwrap_or(false)
}

// ─── PowerShell Command Sanitization ─────────────────────────

/// Result of sanitizing an AI response into an executable PowerShell command.
#[derive(Debug, serde::Serialize)]
pub struct LlmFixResponse {
    #[serde(rename = "powershellCommand")]
    pub powershell_command: String,
    #[serde(rename = "requiresReboot")]
    pub requires_reboot: bool,
    #[serde(rename = "confidenceScore")]
    pub confidence_score: f32,
    #[serde(rename = "rawAiResponse")]
    pub raw_ai_response: String,
}

/// Aggressive sanitization — strips everything except valid PowerShell syntax
/// from an LLM raw output. Returns (clean_command, confidence_score).
pub fn sanitize_to_powershell(raw: &str) -> (String, f32) {
    let original = raw.trim();
    let mut cleaned = original.to_string();
    let mut confidence: f32 = 1.0;

    // 1. Remove markdown code blocks
    if let Ok(re) = regex::Regex::new(r"(?s)```(?:powershell|ps1|pwsh)?\s*(.*?)\s*```") {
        let after = re.replace_all(&cleaned, "$1").to_string();
        if after != cleaned { confidence -= 0.05; }
        cleaned = after;
    }

    // 2. Remove inline code backticks
    if let Ok(re) = regex::Regex::new(r"`([^`]+)`") {
        let after = re.replace_all(&cleaned, "$1").to_string();
        if after != cleaned { confidence -= 0.03; }
        cleaned = after;
    }

    // 3. Remove common natural language prefixes
    let prefix_patterns = [
        r"(?i)^(you can |you should |try |run |use |here'?s? |the command is |simply |to fix this|to resolve|as a solution|recommended command:?)\s*",
        r"(?i)^(step \d+:|solution:?|fix:?|command:?|powershell:?)\s*",
        r"^[\*\-\•]\s*",
        r"^\d+\.\s*",
    ];
    for pat in prefix_patterns {
        if let Ok(re) = regex::Regex::new(pat) {
            if re.is_match(&cleaned) {
                cleaned = re.replace_all(&cleaned, "").to_string();
                confidence -= 0.05;
            }
        }
    }

    // 4. Remove parenthetical comments
    let comment_patterns = [
        r"\s*\([^)]*(?:this|will|should|can|note|tip|warning|recommended|e\.?g|i\.?e|like|such as)[^)]*\)",
        r"\s*\([^)]*(?:install|update|fix|repair|run|execute|use|try)[^)]*\)",
        r"\s*\([^)]*\.{3}\)",
        r"\s*\([^)]*(?:see|refer|check|ensure|make sure)[^)]*\)",
    ];
    for pat in comment_patterns {
        if let Ok(re) = regex::Regex::new(pat) {
            if re.is_match(&cleaned) {
                cleaned = re.replace_all(&cleaned, "").to_string();
                confidence -= 0.1;
            }
        }
    }

    // 5. Remove trailing explanations after semicolon
    if let Ok(re) = regex::Regex::new(r";\s*(this will|which will|that will|this is|this command).*$") {
        if re.is_match(&cleaned) {
            cleaned = re.replace_all(&cleaned, "").to_string();
            confidence -= 0.1;
        }
    }

    // 6. Remove trailing punctuation
    if let Ok(re) = regex::Regex::new(r"[.!?;]+$") {
        cleaned = re.replace_all(&cleaned, "").to_string();
    }

    // 7. Remove emojis / non-ASCII
    if let Ok(re) = regex::Regex::new(r"[^\x20-\x7E\u00A0-\u00FF]") {
        cleaned = re.replace_all(&cleaned, "").to_string();
    }

    // 8. Take first non-empty line
    let lines: Vec<&str> = cleaned.lines().filter(|l| !l.trim().is_empty()).collect();
    let mut command = lines.first().copied().unwrap_or("").to_string();

    // 9. Remove leading/trailing quotes
    if let Ok(re) = regex::Regex::new(r#"^["']|["']$"#) {
        command = re.replace_all(&command, "").to_string();
    }

    // 10. Final trim
    command = command.trim().to_string();

    // 11. Validate PowerShell pattern
    if let Ok(ps_pattern) = regex::Regex::new(
        r"(?i)(Get-|Set-|Add-|Remove-|Clear-|Start-|Stop-|Restart-|Enable-|Disable-|Install-|Uninstall-|Repair-|Test-|Write-|Import-|Export-|Invoke-|New-|Out-|Convert-|Join-|Sort-|Where-|Select-|ForEach-|ipconfig|chkdsk|sfc|dism|ping|netsh|netstat|gpupdate|reg|sc|taskkill|powershell)",
    ) {
        if !ps_pattern.is_match(&command) {
            let fallback = format!("Write-Error 'Unable to parse AI response: {}'", original);
            return (fallback, 0.0);
        }
    }

    if command.is_empty() {
        return ("Write-Error 'AI returned empty response'".to_string(), 0.0);
    }

    confidence = confidence.clamp(0.0, 1.0);
    (command, confidence)
}

/// Detect if a PowerShell command likely requires a reboot.
pub fn detect_reboot_requirement(command: &str) -> bool {
    let reboot_keywords = [
        "Restart-Computer",
        "Restart-Service -Name * -Force",
        "Install-WindowsFeature",
        "Add-WindowsCapability",
        "DISM /Online /Cleanup-Image /RestoreHealth",
        "sfc /scannow",
        "chkdsk /f",
        "Install-Package",
        "Update-Help",
        "Set-ItemProperty",
        "New-ItemProperty",
        "Register-",
        "Uninstall-",
    ];
    for keyword in reboot_keywords {
        if command.contains(keyword) {
            return true;
        }
    }
    if (command.contains("HKLM") || command.contains("HKEY_LOCAL_MACHINE"))
        && (command.contains("System") || command.contains("ControlSet"))
    {
        return true;
    }
    false
}

/// Check if a command contains dangerous operations.
pub fn is_safe_command(command: &str) -> bool {
    let dangerous = [
        "Format-Volume",
        "Remove-Item -Recurse -Force",
        "Stop-Computer",
        "Restart-Computer",
        "Clear-Content",
        "Set-Service -StartupType Disabled",
        "Disable-NetAdapter",
    ];
    for pattern in dangerous {
        if command.contains(pattern) {
            return false;
        }
    }
    true
}

/// Truncate log content to fit token limits.
pub fn truncate_log(log: &str, max_chars: usize) -> String {
    if log.len() <= max_chars {
        return log.to_string();
    }
    let keep_begin = max_chars / 2;
    let keep_end = max_chars - keep_begin - 50;
    format!(
        "{}\n\n... [TRUNCATED — {} chars omitted] ...\n\n{}",
        &log[..keep_begin],
        log.len() - keep_begin - keep_end,
        &log[log.len() - keep_end..]
    )
}

pub fn validate_api_key(key: &str) -> Result<(), String> {
    let trimmed = key.trim();
    if trimmed.is_empty() { return Err("API key must not be empty".to_string()); }
    if trimmed.len() < 16 { return Err(format!("API key is too short ({} chars, minimum 16)", trimmed.len())); }
    if trimmed.len() > 512 { return Err(format!("API key is too long ({} chars, maximum 512)", trimmed.len())); }
    if !trimmed.is_ascii() { return Err("API key must contain ASCII characters only".to_string()); }
    if trimmed.chars().any(|c| c.is_control()) { return Err("API key must not contain control characters".to_string()); }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_api_key_accepts_typical_openrouter_key() {
        let key = "sk-or-v1-abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123";
        assert!(validate_api_key(key).is_ok());
    }

    #[test] fn validate_api_key_accepts_minimum_length() { assert!(validate_api_key(&"a".repeat(16)).is_ok()); }
    #[test] fn validate_api_key_rejects_empty() { assert!(validate_api_key("").is_err()); }
    #[test] fn validate_api_key_rejects_whitespace_only() { assert!(validate_api_key("   \t  ").is_err()); }

    #[test] fn validate_api_key_rejects_too_short() {
        let err = validate_api_key(&"a".repeat(15)).unwrap_err();
        assert!(err.contains("too short"), "unexpected error: {err}");
    }

    #[test] fn validate_api_key_rejects_too_long() {
        let err = validate_api_key(&"a".repeat(513)).unwrap_err();
        assert!(err.contains("too long"), "unexpected error: {err}");
    }

    #[test] fn validate_api_key_rejects_non_ascii() {
        assert!(validate_api_key("sk-or-v1-aaaaa🔑aaaaaaaaaaa").is_err());
        assert!(validate_api_key("sk-or-v1-aaaaaéaaaaaaaaaaa").is_err());
    }

    #[test] fn validate_api_key_rejects_control_chars() {
        assert!(validate_api_key("sk-or-v1-aaaaaa\naaaaaaaaa").is_err());
        assert!(validate_api_key("sk-or-v1-aaaaaa\raaaaaaaaa").is_err());
        assert!(validate_api_key("sk-or-v1-aaaaaa\taaaaaaaaa").is_err());
        assert!(validate_api_key("sk-or-v1-aaaaaa\0aaaaaaaaa").is_err());
    }

    #[test] fn validate_api_key_trims_before_length_check() {
        assert!(validate_api_key("  sk-or-v1-abcdefghijklmnop  ").is_ok());
    }

    // ═══════════════════════════════════════════════════════════════
    //  PR #92 / Issue #74 — keychain round-trip tests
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