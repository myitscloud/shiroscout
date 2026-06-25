// src-tauri/src/kb.rs
//
// KB Integration — searches Confluence and ServiceNow Knowledge Base
// from within ShiroScout. Config is stored in config.json.

use serde::{Deserialize, Serialize};
use tauri::Manager;

// ─── Types ─────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KbSearchQuery {
    pub query: String,
    pub provider: String,
    pub max_results: Option<u32>,
    pub space_key: Option<String>,
    pub category: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KbSearchResult {
    pub title: String,
    pub url: String,
    pub excerpt: String,
    pub source: String,
    pub score: f64,
    pub id: String,
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KbSearchResponse {
    pub results: Vec<KbSearchResult>,
    pub total: u32,
    pub provider: String,
    pub query: String,
    pub error: Option<String>,
}

// ─── Search Implementation ────────────────────────────────────

pub async fn search_confluence(
    cfg: &crate::config::AppConfig,
    query: &KbSearchQuery,
) -> Result<KbSearchResponse, String> {
    let base_url = cfg.kb_confluence_url.as_deref()
        .ok_or_else(|| "Confluence URL not configured. Set it in Settings -> Integrations.".to_string())?;
    let email = cfg.kb_confluence_email.as_deref()
        .ok_or_else(|| "Confluence email not configured.".to_string())?;
    let token = cfg.kb_confluence_token.as_deref()
        .ok_or_else(|| "Confluence API token not configured.".to_string())?;

    let max = query.max_results.unwrap_or(10).min(50);
    let mut cql = format!(r#"type=page and title~"{}""#, query.query.replace('"', "\\\""));
    if let Some(space) = &query.space_key {
        if !space.is_empty() {
            cql.push_str(&format!(r#" and space="{}""#, space));
        }
    }

    let url = format!(
        "{}/rest/api/content/search?cql={}&limit={}&expand=version",
        base_url.trim_end_matches('/'),
        urlencoding(&cql),
        max,
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let resp = client
        .get(&url)
        .basic_auth(email, Some(token))
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("Confluence request failed: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Confluence returned HTTP {status}: {body}"));
    }

    let json: serde_json::Value = resp.json().await
        .map_err(|e| format!("Failed to parse Confluence response: {e}"))?;

    let results_arr = json["results"].as_array().ok_or("Unexpected Confluence response format")?;
    let mut results = Vec::with_capacity(results_arr.len());

    for item in results_arr {
        let title = item["title"].as_str().unwrap_or("Untitled").to_string();
        let id = item["id"].as_str().unwrap_or("0").to_string();
        let extract = item["excerpt"].as_str().unwrap_or("").to_string();
        let version_when = item["version"]["when"].as_str().unwrap_or("").to_string();
        let url = format!("{}/spaces/viewpage.action?pageId={}", base_url.trim_end_matches('/'), id);

        results.push(KbSearchResult {
            title,
            url,
            excerpt: extract,
            source: "Confluence".to_string(),
            score: 1.0,
            id,
            updated: version_when,
        });
    }

    let total = json["size"].as_u64().unwrap_or(0) as u32;

    Ok(KbSearchResponse {
        results,
        total,
        provider: "confluence".to_string(),
        query: query.query.clone(),
        error: None,
    })
}

pub async fn search_servicenow_kb(
    cfg: &crate::config::AppConfig,
    query: &KbSearchQuery,
) -> Result<KbSearchResponse, String> {
    let base_url = cfg.kb_servicenow_url.as_deref()
        .ok_or_else(|| "ServiceNow URL not configured for KB search.".to_string())?;
    let username = cfg.kb_servicenow_username.as_deref()
        .ok_or_else(|| "ServiceNow KB username not configured.".to_string())?;
    let password = cfg.kb_servicenow_password.as_deref()
        .ok_or_else(|| "ServiceNow KB password not configured.".to_string())?;

    let max = query.max_results.unwrap_or(10).min(50);
    let mut sysparm = format!("short_descriptionLIKE{}^ORkb_knowledge.titleLIKE{}", query.query, query.query);
    if let Some(cat) = &query.category {
        if !cat.is_empty() {
            sysparm.push_str(&format!("^categoryLIKE{}", cat));
        }
    }

    let url = format!(
        "{}/api/now/table/kb_knowledge?sysparm_query={}&sysparm_limit={}&sysparm_fields=number,short_description,text,workflow_state,sys_updated_on",
        base_url.trim_end_matches('/'),
        urlencoding(&sysparm),
        max,
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let resp = client
        .get(&url)
        .basic_auth(username, Some(password))
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("ServiceNow KB request failed: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("ServiceNow KB returned HTTP {status}: {body}"));
    }

    let json: serde_json::Value = resp.json().await
        .map_err(|e| format!("Failed to parse ServiceNow KB response: {e}"))?;

    let results_arr = json["result"].as_array().ok_or("Unexpected ServiceNow KB response format")?;
    let mut results = Vec::with_capacity(results_arr.len());

    for item in results_arr {
        let title = item["short_description"].as_str().unwrap_or("Untitled").to_string();
        let number = item["number"].as_str().unwrap_or("").to_string();
        let text = item["text"].as_str().unwrap_or("").to_string();
        let excerpt = text.chars().take(200).collect::<String>();
        let updated = item["sys_updated_on"].as_str().unwrap_or("").to_string();
        let url = format!("{}/kb/view/{}", base_url.trim_end_matches('/'), number);

        results.push(KbSearchResult {
            title,
            url,
            excerpt,
            source: "ServiceNow KB".to_string(),
            score: 1.0,
            id: number,
            updated,
        });
    }

    let total = json["result"].as_array().map(|a| a.len() as u32).unwrap_or(0);

    Ok(KbSearchResponse {
        results,
        total,
        provider: "servicenow".to_string(),
        query: query.query.clone(),
        error: None,
    })
}

fn urlencoding(s: &str) -> String {
    let mut result = String::with_capacity(s.len() * 2);
    for byte in s.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'_' | b'-' | b'.' | b'~' => {
                result.push(byte as char);
            }
            b' ' => result.push_str("%20"),
            _ => {
                result.push_str(&format!("%{:02X}", byte));
            }
        }
    }
    result
}

// ─── Tauri Command ────────────────────────────────────────────

#[tauri::command]
pub async fn kb_search(
    query: KbSearchQuery,
    app: tauri::AppHandle,
) -> Result<KbSearchResponse, String> {
    let config_path = app.path().app_data_dir()
        .map_err(|e| format!("App data dir error: {e}"))?
        .join("config.json");

    let contents = tokio::fs::read_to_string(&config_path).await
        .map_err(|e| format!("Failed to read config: {e}"))?;
    let cfg: crate::config::AppConfig = serde_json::from_str(&contents)
        .map_err(|e| format!("Failed to parse config: {e}"))?;

    match query.provider.as_str() {
        "confluence" => search_confluence(&cfg, &query).await,
        "servicenow" => search_servicenow_kb(&cfg, &query).await,
        other => Err(format!("Unknown KB provider '{}'. Use 'confluence' or 'servicenow'.", other)),
    }
}