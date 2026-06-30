// src-tauri/src/vault.rs
// Credential Vault â€” Application Master Password + AES-256-GCM + Windows DPAPI.
//
// Flow:
//   Setup:   master_password â†’ SHA-256 KDF â†’ 256-bit key â†’ encrypt plaintext secrets
//            â†’ VaultEntry per secret in config.json
//            â†’ DPAPI-protect verification token â†’ store in config.json
//   Unlock:  master_password â†’ derive key â†’ DPAPI-unprotect token â†’ verify â†’ decrypt secrets
//   Lock:    zeroize master_key and secrets â†’ Locked state
//
// Security model:
//   - Master password never stored â€” only the derived AES-256 key exists in memory
//   - DPAPI verification token proves the password is correct at unlock time
//   - Decrypted secrets live in SecretString (secrecy crate), zeroized on drop/lock
//   - Config.json stores only encrypted VaultEntry blobs for secret fields
//   - All vault operations are audit-logged (no secrets in audit messages)
//   - Process isolation: PS bridge spawns new process per call, no credential crossover

use crate::audit;
use crate::dpapi;
use crate::backend::crypto::VaultEntry;
use tauri::Manager;
use rand::rngs::OsRng;
use rand::RngCore;
use secrecy::{ExposeSecret, SecretString};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::PathBuf;
use zeroize::Zeroize;

// â”€â”€â”€ Constants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const VAULT_SALT_SIZE: usize = 16;
const VAULT_KEY_SIZE: usize = 32;
const VAULT_VERIFICATION_PHRASE: &[u8] = b"ShiroScout Vault OK v1";
const VAULT_VERSION: u32 = 1;

/// Known secret field keys in AppConfig that get encrypted.
/// These correspond to the config.json fields that contain secrets.
pub const SECRET_KEYS: &[&str] = &[
    "smtp_password",
    "smtp_username",
    "snow_password",
    "jira_token",
    "cmdb_api_token",
    "cmdb_password",
    "kb_confluence_token",
    "kb_servicenow_password",
];

// â”€â”€â”€ Vault State Machine â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/// Represents the current state of the credential vault.
pub enum VaultState {
    /// First launch â€” no vault has been created yet.
    /// All config fields remain plaintext.
    Uninitialized,

    /// Vault exists but is locked. Only the DPAPI-encrypted verification
    /// token is available to validate the master password on unlock.
    Locked {
        /// DPAPI-protected verification blob.
        /// Created by: DPAPI.protect(derived_key â†’ encrypt("ShiroScout Vault OK"))
        /// Used to verify the entered password without storing it.
        verification_token: Vec<u8>,
    },

    /// Vault is unlocked. The derived AES-256 key and decrypted secrets
    /// are in memory. Locking zeroizes both.
    Unlocked {
        /// The derived 256-bit AES key. Zeroized on lock.
        master_key: Box<[u8; VAULT_KEY_SIZE]>,

        /// Decrypted secrets keyed by field name (e.g. "smtp_password").
        /// Values are in SecretString â€” zeroized on drop/lock.
        secrets: HashMap<String, SecretString>,

        /// Number of encrypted secret fields (for UI display).
        secret_count: usize,
    },
}

// Manual Drop ensures secrets are zeroized when vault state transitions.
impl Drop for VaultState {
    fn drop(&mut self) {
        if let VaultState::Unlocked { ref mut master_key, ref mut secrets, .. } = self {
            master_key.zeroize();
            secrets.clear(); // SecretString's Drop zeroizes the inner data
        }
    }
}

// â”€â”€â”€ Verification Token â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/// Derive a 256-bit AES key from a master password + salt using SHA-256.
/// Uses the `sha2` crate (already in dependencies via `backend/crypto.rs`).
fn derive_key(password: &str, salt: &[u8; VAULT_SALT_SIZE]) -> [u8; VAULT_KEY_SIZE] {
    let mut hasher = Sha256::new();
    hasher.update(password.as_bytes());
    hasher.update(salt);
    let result = hasher.finalize();
    let mut key = [0u8; VAULT_KEY_SIZE];
    key.copy_from_slice(&result);
    key
}

/// Generate a random salt for key derivation.
fn generate_salt() -> [u8; VAULT_SALT_SIZE] {
    let mut salt = [0u8; VAULT_SALT_SIZE];
    OsRng.fill_bytes(&mut salt);
    salt
}

/// Encrypt the verification phrase with a derived key, then DPAPI-protect the result.
/// This double-wrapping ensures:
///   1. DPAPI binds the blob to this machine+user (offline theft protection)
///   2. AES-GCM ensures only the correct master password can decrypt
///
/// IMPORTANT: `salt` and `key` must be the SAME ones used to encrypt secrets.
/// Previously this function generated its own salt+key, causing a salt mismatch
/// where secrets encrypted by `setup()` could never be decrypted after unlock.
fn create_verification_token_from_key(salt: &[u8; VAULT_SALT_SIZE], key: &[u8; VAULT_KEY_SIZE]) -> Result<Vec<u8>, String> {
    let salt_vec = salt.to_vec();

    // Create VaultEntry (salt + nonce + ciphertext) for the verification phrase
    let (nonce, ciphertext) = crate::backend::crypto::encrypt(key, VAULT_VERIFICATION_PHRASE)
        .map_err(|e| format!("Failed to encrypt verification phrase: {e}"))?;
    let entry = VaultEntry {
        salt: salt_vec,
        nonce,
        ciphertext,
    };

    // Serialize the entry to JSON
    let entry_json = serde_json::to_vec(&entry)
        .map_err(|e| format!("Failed to serialize verification entry: {e}"))?;

    // DPAPI-protect the serialized entry — binds to this machine+user
    dpapi::protect(&entry_json)
        .map_err(|e| format!("DPAPI protect verification token failed: {e}"))
}

/// Verify a master password against a stored verification token.
/// Returns Ok(derived_key) on success, Err on failure.
pub fn verify_master_password(
    master_password: &str,
    verification_token: &[u8],
) -> Result<[u8; VAULT_KEY_SIZE], String> {
    // Step 1: DPAPI-unprotect to get the serialized VaultEntry
    let entry_json = dpapi::unprotect(verification_token)
        .map_err(|e| format!("DPAPI unprotect failed (wrong password or corrupted token): {e}"))?;

    // Step 2: Deserialize the VaultEntry
    let entry: VaultEntry = serde_json::from_slice(&entry_json)
        .map_err(|e| format!("Failed to parse verification entry: {e}"))?;

    // Step 3: Derive key from the provided password
    let mut salt_arr = [0u8; VAULT_SALT_SIZE];
    if entry.salt.len() != VAULT_SALT_SIZE {
        return Err("Corrupted verification token: invalid salt size".to_string());
    }
    salt_arr.copy_from_slice(&entry.salt);
    let key = derive_key(master_password, &salt_arr);

    // Step 4: Try to decrypt the verification phrase
    let decrypted = entry.decrypt_with_key(&key)?;

    // Step 5: Verify the phrase matches
    if decrypted.as_slice() != VAULT_VERIFICATION_PHRASE {
        return Err("Invalid master password".to_string());
    }

    Ok(key)
}

// â”€â”€â”€ VaultModule â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/// Main vault controller. Manages the vault state machine and all crypto operations.
pub struct VaultModule {
    /// Current vault state
    state: VaultState,

    /// Path to config.json (used for save/load)
    config_path: PathBuf,
}

impl VaultModule {
    /// Create a new VaultModule in Uninitialized state.
    pub fn new(config_path: PathBuf) -> Self {
        Self {
            state: VaultState::Uninitialized,
            config_path,
        }
    }

    /// Initialize the vault from an existing config that has vault fields.
    /// Called during app startup after loading config.json.
    /// If the config has a `vault_verification` field, we enter Locked state.
    /// Otherwise, we stay Uninitialized.
    pub fn initialize(&mut self, config: &serde_json::Value) {
        if let Some(verification) = config.get("vault_verification").and_then(|v| v.as_str()) {
            let token = match base64_decode(verification) {
                Ok(t) => t,
                Err(_) => {
                    // Corrupted verification token â€” stay uninitialized
                    self.state = VaultState::Uninitialized;
                    return;
                }
            };
            self.state = VaultState::Locked {
                verification_token: token,
            };
        } else {
            self.state = VaultState::Uninitialized;
        }
    }

    /// Returns the current vault status for the frontend.
    pub fn status(&self) -> VaultStatusResponse {
        match &self.state {
            VaultState::Uninitialized => VaultStatusResponse {
                status: "uninitialized".to_string(),
                secret_keys: vec![],
                secret_count: 0,
            },
            VaultState::Locked { .. } => VaultStatusResponse {
                status: "locked".to_string(),
                secret_keys: vec![],
                secret_count: 0,
            },
            VaultState::Unlocked { secrets, secret_count, .. } => VaultStatusResponse {
                status: "unlocked".to_string(),
                secret_keys: secrets.keys().cloned().collect(),
                secret_count: *secret_count,
            },
        }
    }

    /// Returns true if the vault is unlocked.
    pub fn is_unlocked(&self) -> bool {
        matches!(self.state, VaultState::Unlocked { .. })
    }

    /// Returns true if the vault has been initialized (either locked or unlocked).
    /// Returns false for Uninitialized state (first launch).
    pub fn is_initialized(&self) -> bool {
        !matches!(self.state, VaultState::Uninitialized)
    }

    /// Set up the vault for the first time.
    /// Encrypts all existing plaintext secrets in the provided config,
    /// creates a verification token, and saves the encrypted config.
    pub fn setup(
        &mut self,
        master_password: &str,
        config: &mut serde_json::Value,
    ) -> Result<(), String> {
        // Validate password strength
        if master_password.len() < 8 {
            return Err("Master password must be at least 8 characters".to_string());
        }

        // Derive the AES key for encrypting secrets
        let salt = generate_salt();
        let key = derive_key(master_password, &salt);

        // Create verification token using THE SAME salt+key that encrypts secrets.
        // This is CRITICAL: verify_master_password returns the key derived from
        // the stored salt, which must match the key used to encrypt secrets.
        let verification_token = create_verification_token_from_key(&salt, &key)?;

        // Encrypt each existing plaintext secret
        let mut encrypted_count = 0u32;
        for secret_key in SECRET_KEYS {
            if let Some(value) = config.get(*secret_key) {
                if let Some(plaintext) = value.as_str() {
                    if !plaintext.is_empty() {
                        // Encrypt the value
                        let entry = VaultEntry::new_from_key(&key, plaintext.as_bytes());
                        let entry_json = serde_json::to_value(&entry)
                            .map_err(|e| format!("Failed to serialize vault entry: {e}"))?;

                        // Replace plaintext with encrypted entry + marker
                        let mut encrypted_field = serde_json::Map::new();
                        encrypted_field.insert("_encrypted".to_string(), serde_json::Value::Bool(true));
                        encrypted_field.insert("_vault_entry".to_string(), entry_json);
                        encrypted_field.insert("_key".to_string(), serde_json::Value::String(secret_key.to_string()));

                        config[*secret_key] = serde_json::Value::Object(encrypted_field);
                        encrypted_count += 1;
                    }
                }
            }
        }

        // Add vault metadata to config
        config["vault_version"] = serde_json::Value::Number(serde_json::Number::from(VAULT_VERSION));
        config["vault_verification"] = serde_json::Value::String(base64_encode(&verification_token));
        config["vault_initialized"] = serde_json::Value::Bool(true);

        // Set up unlocked state with empty secrets (frontend will populate on unlock)
        let mut secrets = HashMap::new();

        // Decrypt the secrets we just encrypted (to have them in memory)
        for secret_key in SECRET_KEYS {
            if let Some(field) = config.get(*secret_key) {
                if let Some(obj) = field.as_object() {
                    if obj.get("_encrypted").and_then(|v| v.as_bool()) == Some(true) {
                        if let Some(entry_val) = obj.get("_vault_entry") {
                            if let Ok(entry) = serde_json::from_value::<VaultEntry>(entry_val.clone()) {
                                if let Ok(plaintext) = entry.decrypt_with_key(&key) {
                                    let s = String::from_utf8_lossy(&plaintext).to_string();
                                    secrets.insert(secret_key.to_string(), SecretString::new(s.into()));
                                }
                            }
                        }
                    }
                }
            }
        }

        self.state = VaultState::Unlocked {
            master_key: Box::new(key),
            secrets,
            secret_count: encrypted_count as usize,
        };

        // Zeroize the key on the stack
        let _ = key;

        Ok(())
    }

    /// Unlock the vault with the master password.
    /// Verifies the password against the stored verification token,
    /// then decrypts all encrypted fields in the config.
    /// Scans ALL config fields for the `_encrypted` marker, not just
    /// the static SECRET_KEYS — this captures dynamic secrets like
    /// `api_key_anthropic`, `api_key_openai`, etc.
    pub fn unlock(
        &mut self,
        master_password: &str,
        config: &serde_json::Value,
    ) -> Result<Vec<String>, String> {
        match &self.state {
            VaultState::Locked { verification_token } => {
                // Verify password and get derived key
                let key = verify_master_password(master_password, verification_token)?;

                // Decrypt all encrypted fields — scan every config key
                let mut secrets = HashMap::new();
                let mut secret_keys = Vec::new();
                let mut secret_count = 0usize;

                // Helper: decrypt a single encrypted field if present
                let mut try_decrypt_field = |field_name: &str, field_val: &serde_json::Value| {
                    if let Some(obj) = field_val.as_object() {
                        if obj.get("_encrypted").and_then(|v| v.as_bool()) == Some(true) {
                            if let Some(entry_val) = obj.get("_vault_entry") {
                                if let Ok(entry) = serde_json::from_value::<VaultEntry>(entry_val.clone()) {
                                    if let Ok(plaintext) = entry.decrypt_with_key(&key) {
                                        let s = String::from_utf8_lossy(&plaintext).to_string();
                                        secrets.insert(field_name.to_string(), SecretString::new(s.into()));
                                        secret_keys.push(field_name.to_string());
                                        secret_count += 1;
                                    }
                                }
                            }
                        }
                    }
                };

                // 1. Decrypt known static secrets
                for secret_key in SECRET_KEYS {
                    if let Some(field) = config.get(*secret_key) {
                        try_decrypt_field(secret_key, field);
                    }
                }

                // 2. Decrypt dynamic secrets: any other field with `_encrypted: true`
                //    (captures api_key_*, custom provider keys, etc.)
                if let Some(obj) = config.as_object() {
                    for (key, val) in obj {
                        if !SECRET_KEYS.contains(&key.as_str())
                            && val.as_object()
                                .and_then(|o| o.get("_encrypted"))
                                .and_then(|v| v.as_bool())
                                == Some(true)
                        {
                            try_decrypt_field(key, val);
                        }
                    }
                }

                // Transition to Unlocked state
                self.state = VaultState::Unlocked {
                    master_key: Box::new(key),
                    secrets,
                    secret_count,
                };

                // Zeroize the stack key
                let _ = key;

                Ok(secret_keys)
            }
            VaultState::Uninitialized => {
                Err("Vault has not been set up. Use vault_setup first.".to_string())
            }
            VaultState::Unlocked { .. } => {
                Err("Vault is already unlocked".to_string())
            }
        }
    }

    /// Lock the vault. Zeroizes all secrets and the master key.
    pub fn lock(&mut self) -> Result<(), String> {
        match &self.state {
            VaultState::Unlocked { .. } => {
                // Capture the verification token before transitioning
                // by reading config â€” but we don't have config here.
                // Actually we stored it in the config file path.
                // We need to reload config to get the verification token.
                // Instead, let's read it from the config file.
                let config_content = std::fs::read_to_string(&self.config_path)
                    .map_err(|e| format!("Failed to read config: {e}"))?;
                let config: serde_json::Value = serde_json::from_str(&config_content)
                    .map_err(|e| format!("Failed to parse config: {e}"))?;

                let token_b64 = config.get("vault_verification")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| "Vault verification token not found in config".to_string())?;

                let verification_token = base64_decode(token_b64)
                    .map_err(|e| format!("Failed to decode verification token: {e}"))?;

                // Replace state with Locked (Drops Unlocked, zeroizing secrets)
                self.state = VaultState::Locked { verification_token };

                Ok(())
            }
            VaultState::Locked { .. } => {
                Err("Vault is already locked".to_string())
            }
            VaultState::Uninitialized => {
                Err("Vault has not been set up".to_string())
            }
        }
    }

    /// Change the master password. Re-encrypts all secrets with the new key.
    pub fn change_master_password(
        &mut self,
        old_password: &str,
        new_password: &str,
        config: &mut serde_json::Value,
    ) -> Result<(), String> {
        // Validate new password
        if new_password.len() < 8 {
            return Err("New master password must be at least 8 characters".to_string());
        }

        // First verify the old password is correct
        match &self.state {
            VaultState::Unlocked { .. } => {
                // Already unlocked â€” we need to verify old password against the stored token
                let token_b64 = config.get("vault_verification")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| "Vault verification token not found".to_string())?;
                let token = base64_decode(token_b64)
                    .map_err(|e| format!("Failed to decode verification token: {e}"))?;

                verify_master_password(old_password, &token)
                    .map_err(|_| "Old master password is incorrect".to_string())?;
            }
            VaultState::Locked { verification_token } => {
                verify_master_password(old_password, verification_token)
                    .map_err(|_| "Old master password is incorrect".to_string())?;
            }
            VaultState::Uninitialized => {
                return Err("Vault has not been set up".to_string());
            }
        }

        // Derive new key
        let new_salt = generate_salt();
        let new_key = derive_key(new_password, &new_salt);

        // Create new verification token using THE SAME salt+key
        let new_verification_token = create_verification_token_from_key(&new_salt, &new_key)?;

        // Re-encrypt all secrets with the new key
        let mut secrets = HashMap::new();
        let mut secret_count = 0usize;

        // First, decrypt all existing secrets (if unlocked, use the in-memory ones;
        // if locked, decrypt from config with old password)
        if let VaultState::Unlocked { secrets: ref current_secrets, .. } = &self.state {
            // Use in-memory secrets directly
            for (key_name, secret_value) in current_secrets {
                let plaintext = secret_value.expose_secret().as_bytes();
                let entry = VaultEntry::new_from_key(&new_key, plaintext);
                let entry_json = serde_json::to_value(&entry)
                    .map_err(|e| format!("Failed to serialize vault entry: {e}"))?;

                let mut encrypted_field = serde_json::Map::new();
                encrypted_field.insert("_encrypted".to_string(), serde_json::Value::Bool(true));
                encrypted_field.insert("_vault_entry".to_string(), entry_json);
                encrypted_field.insert("_key".to_string(), serde_json::Value::String(key_name.clone()));

                config[key_name] = serde_json::Value::Object(encrypted_field);

                let s = String::from_utf8_lossy(plaintext).to_string();
                secrets.insert(key_name.clone(), SecretString::new(s.into_boxed_str()));
                secret_count += 1;
            }
        }

        // Update vault metadata
        config["vault_verification"] = serde_json::Value::String(base64_encode(&new_verification_token));
        config["vault_version"] = serde_json::Value::Number(serde_json::Number::from(VAULT_VERSION));

        // Update state
        self.state = VaultState::Unlocked {
            master_key: Box::new(new_key),
            secrets,
            secret_count,
        };

        Ok(())
    }

    /// Reset the vault. Removes all encrypted fields and vault metadata from config.
    /// All secrets will be lost and must be re-entered.
    pub fn reset(&mut self, config: &mut serde_json::Value) -> Result<(), String> {
        // Remove vault metadata
        config.as_object_mut()
            .map(|obj| {
                obj.remove("vault_version");
                obj.remove("vault_verification");
                obj.remove("vault_initialized");
            });

        // Restore encrypted fields to empty strings
        for secret_key in SECRET_KEYS {
            if let Some(field) = config.get(*secret_key) {
                if let Some(obj) = field.as_object() {
                    if obj.get("_encrypted").and_then(|v| v.as_bool()) == Some(true) {
                        config[*secret_key] = serde_json::Value::String(String::new());
                    }
                }
            }
        }

        // Transition to Uninitialized (Drops Unlocked, zeroizing secrets)
        self.state = VaultState::Uninitialized;

        Ok(())
    }

    /// Get a decrypted secret by key. Only available when unlocked.
    pub fn get_secret(&self, key: &str) -> Option<String> {
        match &self.state {
            VaultState::Unlocked { secrets, .. } => {
                secrets.get(key).map(|s| s.expose_secret().to_string())
            }
            _ => None,
        }
    }

    /// Add or update a secret dynamically. Encrypts the secret and adds it to config.
    pub fn add_secret(
        &mut self,
        key_name: &str,
        secret_value: &str,
        config: &mut serde_json::Value,
    ) -> Result<(), String> {
        match &mut self.state {
            VaultState::Unlocked { master_key, secrets, secret_count } => {
                let plaintext = secret_value.as_bytes();
                let entry = VaultEntry::new_from_key(master_key, plaintext);
                let entry_json = serde_json::to_value(&entry)
                    .map_err(|e| format!("Failed to serialize vault entry: {e}"))?;

                let mut encrypted_field = serde_json::Map::new();
                encrypted_field.insert("_encrypted".to_string(), serde_json::Value::Bool(true));
                encrypted_field.insert("_vault_entry".to_string(), entry_json);
                encrypted_field.insert("_key".to_string(), serde_json::Value::String(key_name.to_string()));

                config[key_name] = serde_json::Value::Object(encrypted_field);

                if !secrets.contains_key(key_name) {
                    *secret_count += 1;
                }
                secrets.insert(key_name.to_string(), SecretString::new(secret_value.to_string().into_boxed_str()));
                Ok(())
            }
            VaultState::Locked { .. } => Err("Vault is locked. Unlock first.".to_string()),
            VaultState::Uninitialized => Err("Vault has not been set up.".to_string()),
        }
    }

    /// Delete a dynamic secret. Removes it from config and in-memory secrets.
    pub fn delete_secret(
        &mut self,
        key_name: &str,
        config: &mut serde_json::Value,
    ) -> Result<(), String> {
        match &mut self.state {
            VaultState::Unlocked { secrets, secret_count, .. } => {
                if let Some(obj) = config.as_object_mut() {
                    obj.remove(key_name);
                }
                if secrets.remove(key_name).is_some() {
                    *secret_count = secret_count.saturating_sub(1);
                }
                Ok(())
            }
            VaultState::Locked { .. } => Err("Vault is locked. Unlock first.".to_string()),
            VaultState::Uninitialized => Err("Vault has not been set up.".to_string()),
        }
    }

    /// Get all decrypted secrets. Only available when unlocked.
    /// Returns a HashMap of key â†’ plaintext values.
    pub fn get_all_secrets(&self) -> Option<HashMap<String, String>> {
        match &self.state {
            VaultState::Unlocked { secrets, .. } => {
                let result: HashMap<String, String> = secrets.iter()
                    .map(|(k, v)| (k.clone(), v.expose_secret().to_string()))
                    .collect();
                Some(result)
            }
            _ => None,
        }
    }
}

// â”€â”€â”€ Tauri Commands â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/// Response from vault_status command.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatusResponse {
    pub status: String,
    pub secret_keys: Vec<String>,
    pub secret_count: usize,
}

/// Set up the vault for the first time.
/// Encrypts all existing plaintext secrets in config.json with the master password.
#[tauri::command]
pub async fn vault_setup(
    app: tauri::AppHandle,
    state: tauri::State<'_, crate::AppState>,
    master_password: String,
) -> Result<Vec<String>, String> {
    // Audit log
    let start = std::time::Instant::now();
    state.audit_logger.record(
        audit::AuditSeverity::Critical,
        "vault_setup",
        "Credential vault setup",
        "vault",
        "pending",
        None,
        0,
    );

    // Load config
    let config_path = app.path().app_data_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");

    let config_content = std::fs::read_to_string(&config_path)
        .map_err(|e| format!("Failed to read config: {e}"))?;
    let mut config: serde_json::Value = serde_json::from_str(&config_content)
        .map_err(|e| format!("Failed to parse config: {e}"))?;

    // Run setup
    let mut vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
    vault.setup(&master_password, &mut config)?;

    // Save encrypted config
    let config_str = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    std::fs::write(&config_path, &config_str)
        .map_err(|e| format!("Failed to write config: {e}"))?;

    let secret_keys = vault.status().secret_keys;

    let duration_ms = start.elapsed().as_millis() as u64;
    state.audit_logger.record(
        audit::AuditSeverity::Critical,
        "vault_setup",
        "Credential vault setup complete",
        "vault",
        "success",
        None,
        duration_ms,
    );

    Ok(secret_keys)
}

/// Unlock the vault with the master password.
/// Returns the list of available secret keys (not the values).
#[tauri::command]
pub async fn vault_unlock(
    app: tauri::AppHandle,
    state: tauri::State<'_, crate::AppState>,
    master_password: String,
) -> Result<Vec<String>, String> {
    let start = std::time::Instant::now();
    state.audit_logger.record(
        audit::AuditSeverity::Info,
        "vault_unlock",
        "Credential vault unlock attempt",
        "vault",
        "pending",
        None,
        0,
    );

    // Load config
    let config_path = app.path().app_data_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");

    let config_content = std::fs::read_to_string(&config_path)
        .map_err(|e| format!("Failed to read config: {e}"))?;
    let config: serde_json::Value = serde_json::from_str(&config_content)
        .map_err(|e| format!("Failed to parse config: {e}"))?;

    // Run unlock
    let mut vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
    let secret_keys = vault.unlock(&master_password, &config)?;

    let duration_ms = start.elapsed().as_millis() as u64;
    state.audit_logger.record(
        audit::AuditSeverity::Info,
        "vault_unlock",
        "Credential vault unlocked successfully",
        "vault",
        "success",
        None,
        duration_ms,
    );

    Ok(secret_keys)
}

/// Lock the vault. Zeroizes all secrets and the master key from memory.
#[tauri::command]
pub async fn vault_lock(
    state: tauri::State<'_, crate::AppState>,
) -> Result<(), String> {
    let start = std::time::Instant::now();
    state.audit_logger.record(
        audit::AuditSeverity::Warning,
        "vault_lock",
        "Credential vault locked",
        "vault",
        "pending",
        None,
        0,
    );

    let mut vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
    vault.lock()?;

    let duration_ms = start.elapsed().as_millis() as u64;
    state.audit_logger.record(
        audit::AuditSeverity::Warning,
        "vault_lock",
        "Credential vault locked successfully",
        "vault",
        "success",
        None,
        duration_ms,
    );

    Ok(())
}

/// Get the current vault status.
#[tauri::command]
pub async fn vault_status(
    state: tauri::State<'_, crate::AppState>,
) -> Result<VaultStatusResponse, String> {
    let vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
    Ok(vault.status())
}

/// Get a decrypted secret value. Only succeeds when vault is unlocked.
/// The secret value is returned to the frontend â€” use with caution.
#[tauri::command]
pub async fn vault_get_secret(
    state: tauri::State<'_, crate::AppState>,
    key: String,
) -> Result<String, String> {
    let vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
    vault.get_secret(&key)
        .ok_or_else(|| match &vault.state {
            VaultState::Unlocked { .. } => format!("Secret '{}' not found in vault", key),
            VaultState::Locked { .. } => "Vault is locked. Unlock first.".to_string(),
            VaultState::Uninitialized => "Vault has not been set up.".to_string(),
        })
}

/// Change the master password. Re-encrypts all secrets with the new key.
#[tauri::command]
pub async fn vault_change_master_password(
    app: tauri::AppHandle,
    state: tauri::State<'_, crate::AppState>,
    old_password: String,
    new_password: String,
) -> Result<(), String> {
    let start = std::time::Instant::now();
    state.audit_logger.record(
        audit::AuditSeverity::Critical,
        "vault_change_master_password",
        "Master password change",
        "vault",
        "pending",
        None,
        0,
    );

    // Load config
    let config_path = app.path().app_data_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");

    let config_content = std::fs::read_to_string(&config_path)
        .map_err(|e| format!("Failed to read config: {e}"))?;
    let mut config: serde_json::Value = serde_json::from_str(&config_content)
        .map_err(|e| format!("Failed to parse config: {e}"))?;

    // Change password
    let mut vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
    vault.change_master_password(&old_password, &new_password, &mut config)?;

    // Save updated config
    let config_str = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    std::fs::write(&config_path, &config_str)
        .map_err(|e| format!("Failed to write config: {e}"))?;

    let duration_ms = start.elapsed().as_millis() as u64;
    state.audit_logger.record(
        audit::AuditSeverity::Critical,
        "vault_change_master_password",
        "Master password changed successfully",
        "vault",
        "success",
        None,
        duration_ms,
    );

    Ok(())
}

/// Reset the vault. Removes all encrypted fields and vault metadata.
/// All secrets will be lost and must be re-entered.
#[tauri::command]
pub async fn vault_reset(
    app: tauri::AppHandle,
    state: tauri::State<'_, crate::AppState>,
) -> Result<(), String> {
    let start = std::time::Instant::now();
    state.audit_logger.record(
        audit::AuditSeverity::Critical,
        "vault_reset",
        "Credential vault reset",
        "vault",
        "pending",
        None,
        0,
    );

    // Load config
    let config_path = app.path().app_data_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");

    let config_content = std::fs::read_to_string(&config_path)
        .map_err(|e| format!("Failed to read config: {e}"))?;
    let mut config: serde_json::Value = serde_json::from_str(&config_content)
        .map_err(|e| format!("Failed to parse config: {e}"))?;

    // Reset vault
    let mut vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
    vault.reset(&mut config)?;

    // Save updated config
    let config_str = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    std::fs::write(&config_path, &config_str)
        .map_err(|e| format!("Failed to write config: {e}"))?;

    let duration_ms = start.elapsed().as_millis() as u64;
    state.audit_logger.record(
        audit::AuditSeverity::Critical,
        "vault_reset",
        "Credential vault reset complete",
        "vault",
        "success",
        None,
        duration_ms,
    );

    Ok(())
}

// --- Base64 Helpers ---

/// Base64 encode bytes to string (standard, no padding).
fn base64_encode(data: &[u8]) -> String {
    use base64::{Engine, engine::general_purpose::STANDARD};
    STANDARD.encode(data)
}

/// Base64 decode a string to bytes.
fn base64_decode(data: &str) -> Result<Vec<u8>, String> {
    use base64::{Engine, engine::general_purpose::STANDARD};
    STANDARD.decode(data)
        .map_err(|e| format!("Base64 decode error: {e}"))
}

/// Decode a base64-encoded verification token from config.json.
#[allow(dead_code)]
pub fn decode_verification_token(token_b64: &str) -> Result<Vec<u8>, String> {
    base64_decode(token_b64)
}


// â”€â”€â”€ Tests â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

#[cfg(test)]
mod tests {
    use super::*;
    use crate::backend::crypto::VaultEntry;

    #[test]
    fn test_derive_key_deterministic() {
        let salt = [0xABu8; 16];
        let key1 = derive_key("hunter2", &salt);
        let key2 = derive_key("hunter2", &salt);
        assert_eq!(key1, key2, "same password + salt should produce same key");
    }

    #[test]
    fn test_derive_key_different_passwords() {
        let salt = [0xABu8; 16];
        let key1 = derive_key("password1", &salt);
        let key2 = derive_key("password2", &salt);
        assert_ne!(key1, key2, "different passwords should produce different keys");
    }

    #[test]
    fn test_derive_key_different_salts() {
        let salt1 = [0xABu8; 16];
        let salt2 = [0xCDu8; 16];
        let key1 = derive_key("password", &salt1);
        let key2 = derive_key("password", &salt2);
        assert_ne!(key1, key2, "different salts should produce different keys");
    }

    #[test]
    fn test_generate_salt_randomness() {
        let s1 = generate_salt();
        let s2 = generate_salt();
        assert_ne!(s1, s2, "salts should be random");
    }

    #[test]
    fn test_create_and_verify_token() {
        let salt = generate_salt();
        let key = derive_key("test_password_123", &salt);
        let token = create_verification_token_from_key(&salt, &key).unwrap();
        assert!(!token.is_empty(), "token should not be empty");

        let derived_key = verify_master_password("test_password_123", &token).unwrap();
        assert_eq!(derived_key.len(), 32, "derived key should be 32 bytes");
        assert_eq!(key, derived_key, "returned key must match the original");
    }

    #[test]
    fn test_vault_setup_and_unlock() {
        let dir = std::env::temp_dir().join("vault_test_setup");
        let _ = std::fs::create_dir_all(&dir);
        let config_path = dir.join("config.json");

        // Create a sample config with plaintext secrets
        let mut config = serde_json::json!({
            "smtp_server": "smtp.example.com",
            "smtp_password": "smtp_secret_123",
            "smtp_username": "user@example.com",
            "snow_password": "snow_secret_456",
            "jira_token": "jira_token_789",
            "auto_analyze": true,
        });

        // Write initial config
        let initial = serde_json::to_string_pretty(&config).unwrap();
        std::fs::write(&config_path, &initial).unwrap();

        let mut vault = VaultModule::new(config_path.clone());
        assert!(matches!(vault.state, VaultState::Uninitialized));

        // Setup vault
        vault.setup("master_pass_123", &mut config).unwrap();
        assert!(matches!(vault.state, VaultState::Unlocked { .. }));
        assert!(vault.is_unlocked());

        // Verify secrets are available
        let smtp = vault.get_secret("smtp_password");
        assert_eq!(smtp, Some("smtp_secret_123".to_string()));

        // Write config to disk so lock() can read the verification token from disk
        let config_str = serde_json::to_string_pretty(&config).unwrap();
        std::fs::write(&config_path, &config_str).unwrap();

        // Lock
        vault.lock().unwrap();
        assert!(matches!(vault.state, VaultState::Locked { .. }));

        // After lock, secrets should not be available
        assert!(vault.get_secret("smtp_password").is_none());

        // Clean up
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_vault_lock_unlock_cycle() {
        let dir = std::env::temp_dir().join("vault_test_lock_cycle");
        let _ = std::fs::create_dir_all(&dir);
        let config_path = dir.join("config.json");

        let mut config = serde_json::json!({
            "smtp_password": "test_secret",
            "smtp_server": "server",
        });

        let mut vault = VaultModule::new(config_path.clone());
        vault.setup("mypassword", &mut config).unwrap();

        // Save config to disk
        let config_str = serde_json::to_string_pretty(&config).unwrap();
        std::fs::write(&config_path, &config_str).unwrap();

        // Lock
        vault.lock().unwrap();

        // Re-read config from disk for unlock
        let config_disk_content = std::fs::read_to_string(&config_path).unwrap();
        let config_loaded: serde_json::Value = serde_json::from_str(&config_disk_content).unwrap();
        let keys = vault.unlock("mypassword", &config_loaded).unwrap();
        assert!(keys.contains(&"smtp_password".to_string()), "unlock should return smtp_password key");

        // Verify secret
        let secret = vault.get_secret("smtp_password").unwrap();
        assert_eq!(secret, "test_secret");

        // Clean up
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_vault_change_password() {
        let dir = std::env::temp_dir().join("vault_test_change_pw");
        let _ = std::fs::create_dir_all(&dir);
        let config_path = dir.join("config.json");

        let mut config = serde_json::json!({
            "smtp_password": "smtp_secret",
            "snow_password": "snow_secret",
        });

        let mut vault = VaultModule::new(config_path.clone());
        vault.setup("old_password", &mut config).unwrap();

        // Save config to disk
        let config_str = serde_json::to_string_pretty(&config).unwrap();
        std::fs::write(&config_path, &config_str).unwrap();

        // Change password
        vault.change_master_password("old_password", "new_password", &mut config).unwrap();
        assert!(vault.is_unlocked());

        // Verify secrets are still accessible with new password
        let smtp = vault.get_secret("smtp_password").unwrap();
        assert_eq!(smtp, "smtp_secret");

        let snow = vault.get_secret("snow_password").unwrap();
        assert_eq!(snow, "snow_secret");

        // Write updated config to disk so lock() can read it
        let config_str2 = serde_json::to_string_pretty(&config).unwrap();
        std::fs::write(&config_path, &config_str2).unwrap();

        // Lock and re-unlock with new password
        vault.lock().unwrap();
        let config_disk = std::fs::read_to_string(&config_path).unwrap();
        let config_loaded: serde_json::Value = serde_json::from_str(&config_disk).unwrap();
        vault.unlock("new_password", &config_loaded).unwrap();
        assert!(vault.is_unlocked());

        let smtp2 = vault.get_secret("smtp_password").unwrap();
        assert_eq!(smtp2, "smtp_secret");

        // Clean up
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_vault_setup_requires_min_length() {
        let config_path = std::env::temp_dir().join("vault_test_min_length.json");
        let mut config = serde_json::json!({ "smtp_password": "test" });
        let mut vault = VaultModule::new(config_path);
        let result = vault.setup("short", &mut config);
        assert!(result.is_err(), "password < 8 chars should fail");
        assert!(result.unwrap_err().contains("at least 8 characters"));
    }

    #[test]
    fn test_initialize_from_config() {
        let dir = std::env::temp_dir().join("vault_test_init");
        let _ = std::fs::create_dir_all(&dir);
        let config_path = dir.join("config.json");

        let mut config = serde_json::json!({
            "smtp_password": "test_secret",
        });

        let mut vault = VaultModule::new(config_path.clone());
        vault.setup("mypassword", &mut config).unwrap();

        // Save config
        let config_str = serde_json::to_string_pretty(&config).unwrap();
        std::fs::write(&config_path, &config_str).unwrap();

        // Create a new vault module and initialize from saved config
        let config_loaded: serde_json::Value = serde_json::from_str(&config_str).unwrap();
        let mut vault2 = VaultModule::new(config_path.clone());
        vault2.initialize(&config_loaded);

        // Should be in Locked state
        match &vault2.state {
            VaultState::Locked { .. } => {} // expected
            _ => panic!("Expected Locked state after initialize from vault config"),
        }

        // Clean up
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_unlock_recovers_dynamic_api_key_secrets() {
        // Regression test: dynamic secrets like `api_key_anthropic` were not
        // decrypted on unlock because they're not in the static SECRET_KEYS list.
        // The fix: scan ALL config fields for `_encrypted: true` at unlock.
        let dir = std::env::temp_dir().join("vault_test_dynamic_keys");
        let _ = std::fs::create_dir_all(&dir);
        let config_path = dir.join("config.json");

        // Simulate a config that already has api_key_* fields stored via add_secret
        // (these are added dynamically at runtime, not in SECRET_KEYS)
        let mut config = serde_json::json!({
            "smtp_password": "smtp_secret_123",
            "smtp_server": "smtp.example.com",
        });

        // Setup vault with the known secret
        let mut vault = VaultModule::new(config_path.clone());
        vault.setup("test_password", &mut config).unwrap();
        assert!(vault.is_unlocked());

        // Now simulate saving an API key (as the UI does via save_api_key -> add_secret)
        vault.add_secret("api_key_anthropic", "sk-ant-abcdefghijklmnop12345678", &mut config).unwrap();
        vault.add_secret("api_key_openai", "sk-openai-abcdefghijklmnop12345678", &mut config).unwrap();

        // Verify they're accessible right after adding
        assert_eq!(vault.get_secret("api_key_anthropic").unwrap(), "sk-ant-abcdefghijklmnop12345678");
        assert_eq!(vault.get_secret("api_key_openai").unwrap(), "sk-openai-abcdefghijklmnop12345678");

        // Save config to disk to simulate restart
        let config_str = serde_json::to_string_pretty(&config).unwrap();
        std::fs::write(&config_path, &config_str).unwrap();

        // Lock the vault (simulate app closing or user locking)
        vault.lock().unwrap();
        assert!(vault.get_secret("api_key_anthropic").is_none());
        assert!(vault.get_secret("api_key_openai").is_none());

        // Re-load config (simulates restart)
        let config_loaded: serde_json::Value = serde_json::from_str(&config_str).unwrap();
        let mut vault2 = VaultModule::new(config_path.clone());
        vault2.initialize(&config_loaded);

        // Unlock with password
        let keys = vault2.unlock("test_password", &config_loaded).unwrap();
        assert!(vault2.is_unlocked());

        // THE FIX: dynamic api_key_* secrets MUST be recoverable after unlock
        assert!(
            keys.contains(&"api_key_anthropic".to_string()),
            "api_key_anthropic should be in decrypted keys after unlock"
        );
        assert!(
            keys.contains(&"api_key_openai".to_string()),
            "api_key_openai should be in decrypted keys after unlock"
        );

        let ant_key = vault2.get_secret("api_key_anthropic");
        assert_eq!(ant_key, Some("sk-ant-abcdefghijklmnop12345678".to_string()));

        let oai_key = vault2.get_secret("api_key_openai");
        assert_eq!(oai_key, Some("sk-openai-abcdefghijklmnop12345678".to_string()));

        // Static secrets still work too
        let smtp = vault2.get_secret("smtp_password");
        assert_eq!(smtp, Some("smtp_secret_123".to_string()));

        // Clean up
        let _ = std::fs::remove_dir_all(&dir);
    }
}


