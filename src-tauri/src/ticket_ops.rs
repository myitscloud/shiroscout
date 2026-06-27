// src-tauri/src/ticket_ops.rs
// Bidirectional ticket operations — ServiceNow + Jira + Custom Webhooks.
// Follows the existing test_servicenow_connection / send_to_jira pattern (reqwest, Result<T, String>).

use std::collections::HashMap;
use serde::{Deserialize, Serialize};
use reqwest::Client;

const TIMEOUT_SECS: u64 = 30;

// ─── Structs ────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TicketSearchResult {
    pub id: String,
    pub number: String,
    pub short_description: String,
    pub state: String,
    pub priority: String,
    pub created: String,
    pub updated: String,
    pub assigned_to: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TicketStatus {
    pub id: String,
    pub number: String,
    pub state: String,
    pub priority: String,
    pub created: String,
    pub updated: String,
    pub resolution: Option<String>,
    pub assignee: Option<String>,
    pub description: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CustomWebhook {
    pub id: String,
    pub name: String,
    pub url: String,
    pub method: String, // "GET", "POST", "PUT"
    pub headers: HashMap<String, String>,
    pub auth_type: String, // "none", "basic", "bearer"
    pub auth_username: Option<String>,
    pub auth_password: Option<String>,
    pub auth_token: Option<String>,
    pub template_id: Option<String>,
    pub enabled: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomWebhookTestResult {
    pub success: bool,
    pub status_code: u16,
    pub body: String,
    pub error: Option<String>,
}

// ─── HTTP Client Helper ─────────────────────────────────────────

fn build_client() -> Result<Client, String> {
    Client::builder()
        .timeout(std::time::Duration::from_secs(TIMEOUT_SECS))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))
}

// ─── ServiceNow Helpers ─────────────────────────────────────────

fn snow_base(instance: &str) -> String {
    format!("https://{}/api/now", instance.trim_end_matches('/'))
}

// ─── Jira Helpers ───────────────────────────────────────────────

fn jira_base(url: &str) -> String {
    url.trim_end_matches('/').to_string()
}

// ─── Webhook URL Validation ─────────────────────────────────────

/// Validate a webhook URL for security using string parsing (no `url` crate dependency).
/// Checks:
/// - Scheme must be https:// only
/// - No injection characters
/// - No IP address literals (SSRF prevention)
/// - Must be a valid FQDN hostname
/// - No localhost or single-label hostnames
fn validate_webhook_url(raw_url: &str) -> Result<(), String> {
    // Check for injection characters
    let injection_chars = ['\'', '"', ';', '`', '$', '(', ')', '{', '}', '[', ']', '|', '&', '<', '>', '#', '\n', '\r'];
    if let Some(pos) = raw_url.find(&injection_chars[..]) {
        let bad_char = raw_url[pos..].chars().next().unwrap_or('?');
        return Err(format!("Webhook URL contains forbidden character '{}' at position {}", bad_char, pos));
    }

    // Extract scheme
    let url_trimmed = raw_url.trim();
    if !url_trimmed.starts_with("https://") {
        return Err("Webhook URL must use https:// scheme".to_string());
    }

    // Extract host from https://host/path
    let after_scheme = &url_trimmed["https://".len()..];
    let host = after_scheme.split(&['/', ':', '?'][..]).next()
        .ok_or_else(|| "Webhook URL has no host".to_string())?;

    if host.is_empty() {
        return Err("Webhook URL has no host".to_string());
    }

    // Reject IP address literals (SSRF prevention)
    // Simple check: if host consists only of digits and dots, it's an IPv4 literal
    if host.chars().filter(|&c| c != '.').all(|c| c.is_ascii_digit()) && host.contains('.') {
        return Err("Webhook URL must use a domain name, not an IP address".to_string());
    }

    // Reject localhost variants
    let host_lower = host.to_lowercase();
    if host_lower == "localhost" || host_lower == "127.0.0.1" || host_lower == "::1" || host_lower == "0.0.0.0" {
        return Err("Webhook URL must not point to localhost".to_string());
    }

    // Validate FQDN: at least two labels, each 1-63 chars
    let labels: Vec<&str> = host.split('.').collect();
    if labels.len() < 2 {
        return Err("Webhook URL hostname must be a fully qualified domain name (e.g., hooks.example.com)".to_string());
    }
    for label in &labels {
        if label.is_empty() || label.len() > 63 {
            return Err(format!("Invalid hostname label '{}': must be 1-63 characters", label));
        }
        if !label.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
            return Err(format!("Invalid hostname label '{}': only alphanumeric and hyphens allowed", label));
        }
        if label.starts_with('-') || label.ends_with('-') {
            return Err(format!("Invalid hostname label '{}': cannot start or end with hyphen", label));
        }
    }

    Ok(())
}

// ─── Tauri Commands ─────────────────────────────────────────────

/// Search tickets across ServiceNow or Jira.
#[tauri::command]
pub async fn search_tickets(
    provider: String,
    query: String,
    instance: Option<String>,
    username: Option<String>,
    password: Option<String>,
    jira_url: Option<String>,
    jira_email: Option<String>,
    jira_token: Option<String>,
    limit: Option<u32>,
) -> Result<Vec<TicketSearchResult>, String> {
    let max_results = limit.unwrap_or(20).min(100);

    match provider.as_str() {
        "servicenow" => {
            let inst = instance.ok_or_else(|| "ServiceNow instance required".to_string())?;
            let user = username.ok_or_else(|| "ServiceNow username required".to_string())?;
            let pw = password.ok_or_else(|| "ServiceNow password required".to_string())?;
            let url = format!(
                "{}/table/incident?sysparm_query=short_descriptionLIKE{}^ORnumberLIKE{}&sysparm_limit={}&sysparm_fields=sys_id,number,short_description,state,priority,sys_created_on,sys_updated_on,assigned_to",
                snow_base(&inst),
                urlencoding(&query),
                urlencoding(&query),
                max_results
            );

            let client = build_client()?;
            let resp = client.get(&url)
                .basic_auth(user, Some(pw))
                .send()
                .await
                .map_err(|e| format!("ServiceNow search failed: {e}"))?;

            if !resp.status().is_success() {
                return Err(format!("ServiceNow returned HTTP {}", resp.status()));
            }

            let json: serde_json::Value = resp.json().await
                .map_err(|e| format!("Failed to parse response: {e}"))?;

            let results = json["result"].as_array()
                .ok_or_else(|| "Unexpected response format".to_string())?;

            let tickets = results.iter().map(|r| {
                TicketSearchResult {
                    id: r["sys_id"].as_str().unwrap_or("").to_string(),
                    number: r["number"].as_str().unwrap_or("").to_string(),
                    short_description: r["short_description"].as_str().unwrap_or("").to_string(),
                    state: r["state"].as_str().unwrap_or("").to_string(),
                    priority: r["priority"].as_str().unwrap_or("").to_string(),
                    created: r["sys_created_on"].as_str().unwrap_or("").to_string(),
                    updated: r["sys_updated_on"].as_str().unwrap_or("").to_string(),
                    assigned_to: r["assigned_to"].as_str().map(|s| s.to_string()),
                }
            }).collect();

            Ok(tickets)
        }
        "jira" => {
            let url = jira_url.ok_or_else(|| "Jira URL required".to_string())?;
            let email = jira_email.ok_or_else(|| "Jira email required".to_string())?;
            let token = jira_token.ok_or_else(|| "Jira token required".to_string())?;

            let jql = format!("text ~ \"{}\" ORDER BY created DESC", query);
            let search_url = format!(
                "{}/rest/api/2/search?jql={}&maxResults={}",
                jira_base(&url),
                urlencoding(&jql),
                max_results
            );

            let client = build_client()?;
            let resp = client.get(&search_url)
                .basic_auth(email, Some(token))
                .send()
                .await
                .map_err(|e| format!("Jira search failed: {e}"))?;

            if !resp.status().is_success() {
                return Err(format!("Jira returned HTTP {}", resp.status()));
            }

            let json: serde_json::Value = resp.json().await
                .map_err(|e| format!("Failed to parse response: {e}"))?;

            let issues = json["issues"].as_array()
                .ok_or_else(|| "Unexpected response format".to_string())?;

            let tickets = issues.iter().map(|r| {
                let fields = &r["fields"];
                TicketSearchResult {
                    id: r["id"].as_str().unwrap_or("").to_string(),
                    number: r["key"].as_str().unwrap_or("").to_string(),
                    short_description: fields["summary"].as_str().unwrap_or("").to_string(),
                    state: fields["status"]["name"].as_str().unwrap_or("").to_string(),
                    priority: fields["priority"]["name"].as_str().unwrap_or("").to_string(),
                    created: fields["created"].as_str().unwrap_or("").to_string(),
                    updated: fields["updated"].as_str().unwrap_or("").to_string(),
                    assigned_to: fields["assignee"]["displayName"].as_str().map(|s| s.to_string()),
                }
            }).collect();

            Ok(tickets)
        }
        _ => Err(format!("Unknown provider: {provider}. Must be 'servicenow' or 'jira'")),
    }
}

/// Get detailed status of a specific ticket.
#[tauri::command]
pub async fn get_ticket_status(
    provider: String,
    ticket_id: String,
    instance: Option<String>,
    username: Option<String>,
    password: Option<String>,
    jira_url: Option<String>,
    jira_email: Option<String>,
    jira_token: Option<String>,
) -> Result<TicketStatus, String> {
    match provider.as_str() {
        "servicenow" => {
            let inst = instance.ok_or_else(|| "ServiceNow instance required".to_string())?;
            let user = username.ok_or_else(|| "ServiceNow username required".to_string())?;
            let pw = password.ok_or_else(|| "ServiceNow password required".to_string())?;

            let url = format!(
                "{}/table/incident/{}?sysparm_fields=sys_id,number,short_description,state,priority,sys_created_on,sys_updated_on,close_notes,assigned_to,description",
                snow_base(&inst), ticket_id
            );

            let client = build_client()?;
            let resp = client.get(&url)
                .basic_auth(user, Some(pw))
                .send()
                .await
                .map_err(|e| format!("Failed to get ticket status: {e}"))?;

            if !resp.status().is_success() {
                return Err(format!("ServiceNow returned HTTP {}", resp.status()));
            }

            let json: serde_json::Value = resp.json().await
                .map_err(|e| format!("Failed to parse response: {e}"))?;
            let r = &json["result"];

            Ok(TicketStatus {
                id: r["sys_id"].as_str().unwrap_or("").to_string(),
                number: r["number"].as_str().unwrap_or("").to_string(),
                state: r["state"].as_str().unwrap_or("").to_string(),
                priority: r["priority"].as_str().unwrap_or("").to_string(),
                created: r["sys_created_on"].as_str().unwrap_or("").to_string(),
                updated: r["sys_updated_on"].as_str().unwrap_or("").to_string(),
                resolution: r["close_notes"].as_str().map(|s| s.to_string()),
                assignee: r["assigned_to"].as_str().map(|s| s.to_string()),
                description: r["description"].as_str().unwrap_or("").to_string(),
            })
        }
        "jira" => {
            let url = jira_url.ok_or_else(|| "Jira URL required".to_string())?;
            let email = jira_email.ok_or_else(|| "Jira email required".to_string())?;
            let token = jira_token.ok_or_else(|| "Jira token required".to_string())?;

            let issue_url = format!("{}/rest/api/2/issue/{}", jira_base(&url), ticket_id);

            let client = build_client()?;
            let resp = client.get(&issue_url)
                .basic_auth(email, Some(token))
                .send()
                .await
                .map_err(|e| format!("Failed to get Jira issue: {e}"))?;

            if !resp.status().is_success() {
                return Err(format!("Jira returned HTTP {}", resp.status()));
            }

            let json: serde_json::Value = resp.json().await
                .map_err(|e| format!("Failed to parse response: {e}"))?;
            let fields = &json["fields"];

            Ok(TicketStatus {
                id: json["id"].as_str().unwrap_or("").to_string(),
                number: json["key"].as_str().unwrap_or("").to_string(),
                state: fields["status"]["name"].as_str().unwrap_or("").to_string(),
                priority: fields["priority"]["name"].as_str().unwrap_or("").to_string(),
                created: fields["created"].as_str().unwrap_or("").to_string(),
                updated: fields["updated"].as_str().unwrap_or("").to_string(),
                resolution: fields["resolution"]["description"].as_str().map(|s| s.to_string()),
                assignee: fields["assignee"]["displayName"].as_str().map(|s| s.to_string()),
                description: fields["description"].as_str().unwrap_or("").to_string(),
            })
        }
        _ => Err(format!("Unknown provider: {provider}")),
    }
}

/// Update a ticket's fields.
#[tauri::command]
pub async fn update_ticket(
    provider: String,
    ticket_id: String,
    fields: HashMap<String, String>,
    instance: Option<String>,
    username: Option<String>,
    password: Option<String>,
    jira_url: Option<String>,
    jira_email: Option<String>,
    jira_token: Option<String>,
) -> Result<String, String> {
    match provider.as_str() {
        "servicenow" => {
            let inst = instance.ok_or_else(|| "ServiceNow instance required".to_string())?;
            let user = username.ok_or_else(|| "ServiceNow username required".to_string())?;
            let pw = password.ok_or_else(|| "ServiceNow password required".to_string())?;

            let url = format!("{}/table/incident/{}", snow_base(&inst), ticket_id);

            let client = build_client()?;
            let resp = client.patch(&url)
                .basic_auth(user, Some(pw))
                .json(&fields)
                .send()
                .await
                .map_err(|e| format!("Failed to update ticket: {e}"))?;

            let status = resp.status();
            if status.is_success() {
                Ok(format!("Ticket {ticket_id} updated"))
            } else {
                let body = resp.text().await.unwrap_or_default();
                Err(format!("ServiceNow returned HTTP {}: {body}", status))
            }
        }
        "jira" => {
            let url = jira_url.ok_or_else(|| "Jira URL required".to_string())?;
            let email = jira_email.ok_or_else(|| "Jira email required".to_string())?;
            let token = jira_token.ok_or_else(|| "Jira token required".to_string())?;

            let issue_url = format!("{}/rest/api/2/issue/{}", jira_base(&url), ticket_id);

            let mut jira_fields = serde_json::Map::new();
            for (k, v) in &fields {
                jira_fields.insert(k.clone(), serde_json::Value::String(v.clone()));
            }

            let client = build_client()?;
            let resp = client.put(&issue_url)
                .basic_auth(email, Some(token))
                .json(&serde_json::json!({ "fields": jira_fields }))
                .send()
                .await
                .map_err(|e| format!("Failed to update Jira issue: {e}"))?;

            let status = resp.status();
            if status.is_success() || status.as_u16() == 204 {
                Ok(format!("Issue {ticket_id} updated"))
            } else {
                let body = resp.text().await.unwrap_or_default();
                Err(format!("Jira returned HTTP {}: {body}", status))
            }
        }
        _ => Err(format!("Unknown provider: {provider}")),
    }
}

/// Close/resolve a ticket.
#[tauri::command]
pub async fn close_ticket(
    provider: String,
    ticket_id: String,
    resolution: Option<String>,
    instance: Option<String>,
    username: Option<String>,
    password: Option<String>,
    jira_url: Option<String>,
    jira_email: Option<String>,
    jira_token: Option<String>,
) -> Result<String, String> {
    let resolution_text = resolution.unwrap_or_else(|| "Resolved by ShiroScout".to_string());

    match provider.as_str() {
        "servicenow" => {
            let inst = instance.ok_or_else(|| "ServiceNow instance required".to_string())?;
            let user = username.ok_or_else(|| "ServiceNow username required".to_string())?;
            let pw = password.ok_or_else(|| "ServiceNow password required".to_string())?;

            let url = format!("{}/table/incident/{}", snow_base(&inst), ticket_id);
            let mut body = HashMap::new();
            body.insert("state".to_string(), "6".to_string()); // 6 = Resolved in SNOW
            body.insert("close_notes".to_string(), resolution_text);

            let client = build_client()?;
            let resp = client.patch(&url)
                .basic_auth(user, Some(pw))
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Failed to close ticket: {e}"))?;

            let status = resp.status();
            if status.is_success() {
                Ok(format!("Ticket {ticket_id} closed/resolved"))
            } else {
                let body = resp.text().await.unwrap_or_default();
                Err(format!("ServiceNow returned HTTP {}: {body}", status))
            }
        }
        "jira" => {
            let url = jira_url.ok_or_else(|| "Jira URL required".to_string())?;
            let email = jira_email.ok_or_else(|| "Jira email required".to_string())?;
            let token = jira_token.ok_or_else(|| "Jira token required".to_string())?;

            let issue_url = format!("{}/rest/api/2/issue/{}", jira_base(&url), ticket_id);

            let _transition = serde_json::json!({
                "update": {
                    "comment": [{
                        "add": {
                            "body": resolution_text
                        }
                    }]
                },
                "fields": {
                    "resolution": { "name": "Done" }
                }
            });

            // First get available transitions to find the right one
            let client = build_client()?;
            let trans_url = format!("{issue_url}/transitions");
            let trans_resp = client.get(&trans_url)
                .basic_auth(&email, Some(&token))
                .send()
                .await
                .map_err(|e| format!("Failed to get Jira transitions: {e}"))?;

            let trans_json: serde_json::Value = trans_resp.json().await
                .map_err(|e| format!("Failed to parse transitions: {e}"))?;

            // Find the "Done" or "Closed" transition ID
            let transition_id = trans_json["transitions"].as_array()
                .and_then(|arr| arr.iter().find(|t| {
                    let name = t["name"].as_str().unwrap_or("").to_lowercase();
                    name == "done" || name == "closed" || name == "close"
                }))
                .and_then(|t| t["id"].as_str())
                .unwrap_or("");

            let payload = if !transition_id.is_empty() {
                serde_json::json!({
                    "transition": { "id": transition_id }
                })
            } else {
                return Err("No close transition found for this Jira workflow".to_string());
            };

            let resp = client.post(&trans_url)
                .basic_auth(email, Some(token))
                .json(&payload)
                .send()
                .await
                .map_err(|e| format!("Failed to close Jira issue: {e}"))?;

            let status = resp.status();
            if status.is_success() || status.as_u16() == 204 {
                Ok(format!("Issue {ticket_id} closed"))
            } else {
                let body = resp.text().await.unwrap_or_default();
                Err(format!("Jira returned HTTP {}: {body}", status))
            }
        }
        _ => Err(format!("Unknown provider: {provider}")),
    }
}

/// Send a payload to a custom webhook.
#[tauri::command]
pub async fn send_webhook(
    webhook: CustomWebhook,
    payload: String,
) -> Result<String, String> {
    if !webhook.enabled {
        return Err("Webhook is disabled".to_string());
    }

    // Validate webhook URL before sending
    validate_webhook_url(&webhook.url)?;

    let client = build_client()?;
    let mut request = match webhook.method.to_uppercase().as_str() {
        "GET" => client.get(&webhook.url),
        "PUT" => client.put(&webhook.url).header("Content-Type", "application/json").body(payload.clone()),
        "POST" | _ => client.post(&webhook.url).header("Content-Type", "application/json").body(payload.clone()),
    };

    // Add custom headers
    for (key, value) in &webhook.headers {
        request = request.header(key.as_str(), value.as_str());
    }

    // Add authentication
    match webhook.auth_type.as_str() {
        "basic" => {
            let u = webhook.auth_username.as_deref().unwrap_or("");
            let p = webhook.auth_password.as_deref().unwrap_or("");
            request = request.basic_auth(u, Some(p));
        }
        "bearer" => {
            if let Some(token) = webhook.auth_token.as_deref() {
                request = request.bearer_auth(token);
            }
        }
        _ => {} // "none" — no auth
    }

    let resp = request.send().await
        .map_err(|e| format!("Webhook request failed: {e}"))?;

    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();

    Ok(format!("Webhook returned HTTP {status}: {body}"))
}

/// Test a custom webhook configuration by sending a sample payload.
#[tauri::command]
pub async fn test_webhook(
    webhook: CustomWebhook,
) -> Result<CustomWebhookTestResult, String> {
    // Validate webhook URL before testing
    if let Err(e) = validate_webhook_url(&webhook.url) {
        return Ok(CustomWebhookTestResult {
            success: false,
            status_code: 0,
            body: String::new(),
            error: Some(e),
        });
    }

    let sample_payload = serde_json::json!({
        "test": true,
        "timestamp": chrono::Utc::now().to_rfc3339(),
        "message": "ShiroScout webhook test"
    }).to_string();

    let client = build_client()?;
    let mut request = match webhook.method.to_uppercase().as_str() {
        "GET" => client.get(&webhook.url),
        "PUT" => client.put(&webhook.url).header("Content-Type", "application/json").body(sample_payload.clone()),
        "POST" | _ => client.post(&webhook.url).header("Content-Type", "application/json").body(sample_payload.clone()),
    };

    for (key, value) in &webhook.headers {
        request = request.header(key.as_str(), value.as_str());
    }

    match webhook.auth_type.as_str() {
        "basic" => {
            let u = webhook.auth_username.as_deref().unwrap_or("");
            let p = webhook.auth_password.as_deref().unwrap_or("");
            request = request.basic_auth(u, Some(p));
        }
        "bearer" => {
            if let Some(token) = webhook.auth_token.as_deref() {
                request = request.bearer_auth(token);
            }
        }
        _ => {}
    }

    match request.send().await {
        Ok(resp) => {
            let status = resp.status().as_u16();
            let body_text = resp.text().await.unwrap_or_default();
            Ok(CustomWebhookTestResult {
                success: status < 500,
                status_code: status,
                body: body_text.chars().take(500).collect(),
                error: None,
            })
        }
        Err(e) => Ok(CustomWebhookTestResult {
            success: false,
            status_code: 0,
            body: String::new(),
            error: Some(format!("{e}")),
        })
    }
}

// ─── Helpers ────────────────────────────────────────────────────

fn urlencoding(input: &str) -> String {
    let mut result = String::with_capacity(input.len());
    for byte in input.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_urlencoding_spaces() {
        assert_eq!(urlencoding("hello world"), "hello%20world");
    }

    #[test]
    fn test_urlencoding_special() {
        assert_eq!(urlencoding("a&b=c"), "a%26b%3Dc");
    }

    #[test]
    fn test_urlencoding_normal() {
        assert_eq!(urlencoding("abc123"), "abc123");
    }

    #[test]
    fn test_urlencoding_empty() {
        assert_eq!(urlencoding(""), "");
    }

    #[test]
    fn test_custom_webhook_serialize() {
        let wh = CustomWebhook {
            id: "test-1".into(),
            name: "Test Webhook".into(),
            url: "https://hooks.example.com".into(),
            method: "POST".into(),
            headers: {
                let mut h = HashMap::new();
                h.insert("X-Custom".into(), "value".into());
                h
            },
            auth_type: "bearer".into(),
            auth_username: None,
            auth_password: None,
            auth_token: Some("token123".into()),
            template_id: Some("smtp-default".into()),
            enabled: true,
        };

        let json = serde_json::to_string(&wh).unwrap();
        assert!(json.contains("\"id\":\"test-1\""));
        assert!(json.contains("\"authType\":\"bearer\""));
        assert!(json.contains("\"enabled\":true"));

        // Roundtrip
        let parsed: CustomWebhook = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.id, "test-1");
        assert_eq!(parsed.auth_token, Some("token123".into()));
    }
}