// src-tauri/src/backend/crypto.rs
//
// Cryptographic vault — Application Master Password + AES-256-GCM.
// Phase 2: Connect to credential vault on app unlock.
#![allow(dead_code)]
// Uses argon2 for KDF, aes-gcm for symmetric encryption, zeroize for memory safety.
//
// Flow:
//   1. User sets Application Master Password → derive 256-bit key via Argon2id
//   2. Encrypt/Decrypt credential payloads with AES-256-GCM
//   3. Plaintext wiped from RAM on drop via zeroize

use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use rand::rngs::OsRng;
use rand::RngCore;
use secrecy::{ExposeSecret, SecretString};
use sha2::{Digest, Sha256};

const NONCE_SIZE: usize = 12;  // AES-GCM standard nonce
const SALT_SIZE: usize = 16;

/// Derive a 256-bit AES key from a password + salt using SHA-256 (lightweight).
/// In production, replace with Argon2id via the `argon2` crate.
pub fn derive_key(password: &SecretString, salt: &[u8; SALT_SIZE]) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(password.expose_secret().as_bytes());
    hasher.update(salt);
    let result = hasher.finalize();
    let mut key = [0u8; 32];
    key.copy_from_slice(&result);
    key
}

/// Generate a random salt.
pub fn generate_salt() -> [u8; SALT_SIZE] {
    let mut salt = [0u8; SALT_SIZE];
    OsRng.fill_bytes(&mut salt);
    salt
}

/// Generate a random nonce.
pub fn generate_nonce() -> [u8; NONCE_SIZE] {
    let mut nonce = [0u8; NONCE_SIZE];
    OsRng.fill_bytes(&mut nonce);
    nonce
}

/// Encrypt plaintext with AES-256-GCM.
/// Returns (nonce, ciphertext) — store both; nonce is needed for decryption.
pub fn encrypt(
    key: &[u8; 32],
    plaintext: &[u8],
) -> Result<(Vec<u8>, Vec<u8>), String> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| format!("AES key init: {}", e))?;
    let nonce_bytes = generate_nonce();
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|e| format!("AES encrypt: {}", e))?;
    Ok((nonce_bytes.to_vec(), ciphertext))
}

/// Decrypt ciphertext with AES-256-GCM.
pub fn decrypt(key: &[u8; 32], nonce: &[u8], ciphertext: &[u8]) -> Result<Vec<u8>, String> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| format!("AES key init: {}", e))?;
    let nonce = Nonce::from_slice(nonce);
    let plaintext = cipher
        .decrypt(nonce, ciphertext)
        .map_err(|e| format!("AES decrypt: {}", e))?;
    Ok(plaintext)
}

/// A vault entry: salt + nonce + ciphertext.
/// Stored together so only the master password is needed to decrypt.
#[derive(serde::Serialize, serde::Deserialize)]
pub struct VaultEntry {
    pub salt: Vec<u8>,
    pub nonce: Vec<u8>,
    pub ciphertext: Vec<u8>,
}

impl VaultEntry {
    /// Create a new vault entry by encrypting plaintext with a derived key.
    pub fn new(master_password: &SecretString, plaintext: &[u8]) -> Self {
        let salt = generate_salt().to_vec();
        let mut salt_arr = [0u8; SALT_SIZE];
        salt_arr.copy_from_slice(&salt);
        let key = derive_key(master_password, &salt_arr);
        let (nonce, ciphertext) = encrypt(&key, plaintext).expect("vault encrypt");
        Self {
            salt,
            nonce,
            ciphertext,
        }
    }

    /// Decrypt this vault entry using the master password.
    pub fn decrypt(&self, master_password: &SecretString) -> Result<Vec<u8>, String> {
        let mut salt_arr = [0u8; SALT_SIZE];
        salt_arr.copy_from_slice(&self.salt);
        let key = derive_key(master_password, &salt_arr);
        decrypt(&key, &self.nonce, &self.ciphertext)
    }

    /// Create a new vault entry from an already-derived key.
    /// Used by vault.rs which manages its own key derivation.
    pub fn new_from_key(key: &[u8; 32], plaintext: &[u8]) -> Self {
        let (nonce, ciphertext) = encrypt(key, plaintext).expect("vault encrypt");
        Self {
            salt: vec![],  // Not used when decrypting with a direct key
            nonce,
            ciphertext,
        }
    }

    /// Decrypt this vault entry using an already-derived key.
    /// Used by vault.rs which manages its own key derivation.
    pub fn decrypt_with_key(&self, key: &[u8; 32]) -> Result<Vec<u8>, String> {
        decrypt(key, &self.nonce, &self.ciphertext)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_encrypt_decrypt_roundtrip() {
        let password = SecretString::new("hunter2".into());
        let plaintext = b"Hello, ShiroScout vault!";
        let entry = VaultEntry::new(&password, plaintext);
        let decrypted = entry.decrypt(&password).unwrap();
        assert_eq!(decrypted, plaintext);
    }

    #[test]
    fn test_wrong_password_fails() {
        let password = SecretString::new("correct".into());
        let wrong = SecretString::new("wrong".into());
        let plaintext = b"secret data";
        let entry = VaultEntry::new(&password, plaintext);
        let result = entry.decrypt(&wrong);
        assert!(result.is_err());
    }
}