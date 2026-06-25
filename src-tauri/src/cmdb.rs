// src-tauri/src/cmdb.rs
// CMDB Sync Engine — Snipe-IT & ServiceNow asset discoveries synchronizer.
// Matches by Serial Number or Hostname to prevent duplicate assets in corporate CMDBs.

use crate::config::AppConfig;
use crate::dashboard_native::DashboardData;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::Manager;

// ─── Data Contracts ─────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct CmdbSyncResult {
    pub success: bool,
    pub cmdb_type: String,
    pub action: String, // "created" | "updated" | "tested"
    pub asset_id: String,
    pub message: String,
}

// ─── Connections Testing ────────────────────────────────────────

pub async fn test_snipeit_connection(url: &str, api_token: &str) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

    let clean_url = url.trim_end_matches('/');
    let target_endpoint = format!("{}/api/v1/hardware?limit=1", clean_url);

    let resp = client
        .get(&target_endpoint)
        .header("Authorization", format!("Bearer {}", api_token))
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("Network request failed: {e}"))?;

    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();

    if status.is_success() {
        Ok("Snipe-IT connection verified successfully".to_string())
    } else {
        Err(format!("Snipe-IT test failed (Status {}): {}", status, text))
    }
}

// ─── Sync Device Operations ──────────────────────────────────────

pub async fn sync_device_to_cmdb(
    app: &tauri::AppHandle,
    data: DashboardData,
) -> Result<CmdbSyncResult, String> {
    // 1. Load application config
    let config_path = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");

    let cfg_str = std::fs::read_to_string(&config_path)
        .map_err(|e| format!("Failed to read config: {e}"))?;
    let config: AppConfig = serde_json::from_str(&cfg_str)
        .map_err(|e| format!("Failed to parse config: {e}"))?;

    let cmdb_type = config.cmdb_type.clone().unwrap_or_else(|| "none".to_string());
    if cmdb_type == "none" {
        return Err("CMDB integration is disabled or set to none".to_string());
    }

    let cmdb_url = config
        .cmdb_url
        .clone()
        .ok_or_else(|| "CMDB Base URL is not configured".to_string())?;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

    // Get Serial & Hostname
    let serial = if !data.machine_serial.is_empty() && data.machine_serial != "—" {
        data.machine_serial.clone()
    } else if !data.mb_serial.is_empty() && data.mb_serial != "—" {
        data.mb_serial.clone()
    } else {
        return Err("Cannot sync workstation: unique Serial Number is not available".to_string());
    };

    let hostname = data.hostname.clone();

    // ─── SNIPE-IT SYNC ───────────────────────────────────────────
    if cmdb_type == "snipeit" {
        // Fetch decrypted API token from vault in a separate scope to drop the lock before awaiting
        let token = {
            let state = app.state::<crate::AppState>();
            let vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
            vault.get_secret("cmdb_api_token")
                .ok_or_else(|| "Snipe-IT API Token is missing from the secure Credential Vault. Please unlock or configure it.".to_string())?
        };

        let clean_url = cmdb_url.trim_end_matches('/');

        // A. Search if asset already exists by Serial Number
        let search_endpoint = format!("{}/api/v1/hardware?serial={}", clean_url, serial);
        let search_resp = client
            .get(&search_endpoint)
            .header("Authorization", format!("Bearer {}", token))
            .header("Accept", "application/json")
            .send()
            .await
            .map_err(|e| format!("Snipe-IT search failed: {e}"))?;

        if !search_resp.status().is_success() {
            return Err(format!("Snipe-IT search returned status {}", search_resp.status()));
        }

        let search_val: serde_json::Value = search_resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse Snipe-IT search response: {e}"))?;

        let rows = search_val.get("rows").and_then(|r| r.as_array());
        let total = search_val.get("total").and_then(|t| t.as_u64()).unwrap_or(0);

        if total > 0 && rows.is_some() && !rows.unwrap().is_empty() {
            // Update existing asset
            let existing_asset = &rows.unwrap()[0];
            let asset_id = existing_asset
                .get("id")
                .and_then(|id| id.as_u64())
                .ok_or_else(|| "Failed to read Snipe-IT asset ID".to_string())?;

            let update_endpoint = format!("{}/api/v1/hardware/{}", clean_url, asset_id);
            let payload = serde_json::json!({
                "name": hostname,
                "serial": serial,
            });

            let patch_resp = client
                .patch(&update_endpoint)
                .header("Authorization", format!("Bearer {}", token))
                .header("Accept", "application/json")
                .json(&payload)
                .send()
                .await
                .map_err(|e| format!("Snipe-IT update request failed: {e}"))?;

            if patch_resp.status().is_success() {
                Ok(CmdbSyncResult {
                    success: true,
                    cmdb_type: "snipeit".to_string(),
                    action: "updated".to_string(),
                    asset_id: asset_id.to_string(),
                    message: format!("Successfully updated asset ID {} in Snipe-IT", asset_id),
                })
            } else {
                let err_text = patch_resp.text().await.unwrap_or_default();
                Err(format!("Snipe-IT update failed: {}", err_text))
            }
        } else {
            // Create new asset in Snipe-IT
            let create_endpoint = format!("{}/api/v1/hardware", clean_url);
            let model_id_parsed = config
                .cmdb_model_id
                .clone()
                .and_then(|m| m.parse::<u32>().ok())
                .unwrap_or(1);
            let status_id_parsed = config
                .cmdb_status_id
                .clone()
                .and_then(|s| s.parse::<u32>().ok())
                .unwrap_or(1);

            let payload = serde_json::json!({
                "asset_tag": serial, // Unique asset tag matching Serial Number
                "status_id": status_id_parsed,
                "model_id": model_id_parsed,
                "name": hostname,
                "serial": serial,
            });

            let post_resp = client
                .post(&create_endpoint)
                .header("Authorization", format!("Bearer {}", token))
                .header("Accept", "application/json")
                .json(&payload)
                .send()
                .await
                .map_err(|e| format!("Snipe-IT create request failed: {e}"))?;

            if post_resp.status().is_success() {
                let create_val: serde_json::Value = post_resp
                    .json()
                    .await
                    .map_err(|e| format!("Failed to parse create response: {e}"))?;

                let asset_id = create_val
                    .get("payload")
                    .and_then(|p| p.get("id"))
                    .and_then(|id| id.as_u64())
                    .map(|id| id.to_string())
                    .unwrap_or_else(|| "created".to_string());

                Ok(CmdbSyncResult {
                    success: true,
                    cmdb_type: "snipeit".to_string(),
                    action: "created".to_string(),
                    asset_id,
                    message: "Successfully registered new asset in Snipe-IT".to_string(),
                })
            } else {
                let err_text = post_resp.text().await.unwrap_or_default();
                Err(format!("Snipe-IT creation failed: {}", err_text))
            }
        }

    // ─── SERVICENOW SYNC ─────────────────────────────────────────
    } else if cmdb_type == "servicenow" {
        // Fetch decrypted password from vault in a separate scope to drop the lock before awaiting
        let password = {
            let state = app.state::<crate::AppState>();
            let vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
            vault.get_secret("cmdb_password")
                .ok_or_else(|| "ServiceNow Password is missing from the secure Credential Vault. Please unlock or configure it.".to_string())?
        };

        let instance = cmdb_url.trim_end_matches('/');
        let username = config
            .cmdb_username
            .clone()
            .ok_or_else(|| "ServiceNow Username is not configured".to_string())?;

        // A. Search if computer already exists in ServiceNow CMDB
        let search_endpoint = format!(
            "https://{}/api/now/table/cmdb_ci_computer?sysparm_query=serial_number={}&sysparm_limit=1",
            instance, serial
        );

        let search_resp = client
            .get(&search_endpoint)
            .basic_auth(&username, Some(&password))
            .header("Accept", "application/json")
            .send()
            .await
            .map_err(|e| format!("ServiceNow search failed: {e}"))?;

        if !search_resp.status().is_success() {
            return Err(format!("ServiceNow returned status {}", search_resp.status()));
        }

        let search_val: serde_json::Value = search_resp
            .json()
            .await
            .map_err(|e| format!("Failed to parse ServiceNow response: {e}"))?;

        let results = search_val.get("result").and_then(|r| r.as_array());

        if results.is_some() && !results.unwrap().is_empty() {
            // Update existing record
            let existing = &results.unwrap()[0];
            let sys_id = existing
                .get("sys_id")
                .and_then(|id| id.as_str())
                .ok_or_else(|| "Failed to read ServiceNow sys_id".to_string())?;

            let update_endpoint = format!("https://{}/api/now/table/cmdb_ci_computer/{}", instance, sys_id);
            let payload = serde_json::json!({
                "name": hostname,
                "cpu_type": data.cpu_model,
                "ram": data.ram_total_raw,
                "ip_address": data.ip_address,
                "os": data.os_caption,
                "os_version": data.os_version,
            });

            let put_resp = client
                .put(&update_endpoint)
                .basic_auth(&username, Some(&password))
                .header("Accept", "application/json")
                .json(&payload)
                .send()
                .await
                .map_err(|e| format!("ServiceNow update failed: {e}"))?;

            if put_resp.status().is_success() {
                Ok(CmdbSyncResult {
                    success: true,
                    cmdb_type: "servicenow".to_string(),
                    action: "updated".to_string(),
                    asset_id: sys_id.to_string(),
                    message: format!("Successfully updated sys_id {} in ServiceNow", sys_id),
                })
            } else {
                let err_text = put_resp.text().await.unwrap_or_default();
                Err(format!("ServiceNow update failed: {}", err_text))
            }
        } else {
            // Create new record
            let create_endpoint = format!("https://{}/api/now/table/cmdb_ci_computer", instance);
            let payload = serde_json::json!({
                "name": hostname,
                "serial_number": serial,
                "cpu_type": data.cpu_model,
                "ram": data.ram_total_raw,
                "ip_address": data.ip_address,
                "os": data.os_caption,
                "os_version": data.os_version,
            });

            let post_resp = client
                .post(&create_endpoint)
                .basic_auth(&username, Some(&password))
                .header("Accept", "application/json")
                .json(&payload)
                .send()
                .await
                .map_err(|e| format!("ServiceNow create failed: {e}"))?;

            if post_resp.status().is_success() {
                let create_val: serde_json::Value = post_resp
                    .json()
                    .await
                    .map_err(|e| format!("Failed to parse create response: {e}"))?;

                let sys_id = create_val
                    .get("result")
                    .and_then(|r| r.get("sys_id"))
                    .and_then(|id| id.as_str())
                    .unwrap_or("created");

                Ok(CmdbSyncResult {
                    success: true,
                    cmdb_type: "servicenow".to_string(),
                    action: "created".to_string(),
                    asset_id: sys_id.to_string(),
                    message: "Successfully registered new asset in ServiceNow".to_string(),
                })
            } else {
                let err_text = post_resp.text().await.unwrap_or_default();
                    Err(format!("ServiceNow creation failed: {}", err_text))
            }
        }
    } else {
        Err(format!("Unknown CMDB integration type '{}'", cmdb_type))
    }
}
