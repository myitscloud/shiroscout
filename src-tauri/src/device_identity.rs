// src-tauri/src/device_identity.rs
// Device Identity — persistent Ed25519 keypair bound to this machine.
//
// Generates a unique device keypair on first run, stores the private key
// encrypted with DPAPI (machine + user bound). On subsequent runs the key
// is loaded from DPAPI-protected storage and used for mTLS identity.
//
// Architecture:
//   - Private key: PKCS#8 v2 encoded, stored encrypted via DPAPI
//   - Public key: hex-encoded, exposed via Tauri command
//   - X.509 self-signed certificate: generated from Ed25519 keypair, stored alongside
//   - Storage path: %APPDATA%/ShiroScout/device-key.enc

use ring::signature::{Ed25519KeyPair, KeyPair};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;

/// Self-signed X.509 certificate data (raw DER bytes).
pub struct SelfSignedCert {
    pub cert_der: Vec<u8>,
    pub cert_pem: String,
}

/// Device identity state, managed as Tauri state.
/// Ed25519KeyPair does not implement Clone, so we store the PKCS#8 bytes
/// and reconstruct the keypair on each operation.
pub struct DeviceIdentity {
    private_key_pkcs8: Mutex<Option<Vec<u8>>>,
    public_key_hex: Mutex<String>,
    device_id: Mutex<String>,
    cert_pem: Mutex<Option<String>>,
}

/// Serializable device identity stored via DPAPI.
#[derive(Serialize, Deserialize)]
struct DeviceIdentityStore {
    device_id: String,
    /// PKCS#8 v2 encoded Ed25519 private key bytes
    private_key_pkcs8: Vec<u8>,
}

impl DeviceIdentity {
    /// Create or load device identity. Generates a fresh keypair on first run.
    pub fn new(app_handle: &tauri::AppHandle) -> Self {
        let path = device_key_path(app_handle);
        let (pkcs8_bytes, public_key_hex, device_id) = match load_device_key(&path) {
            Ok((pkcs8, pub_hex, did)) => {
                eprintln!("[device_identity] Loaded existing device key: {}", did);
                (pkcs8, pub_hex, did)
            }
            Err(e) => {
                eprintln!("[device_identity] No existing key found ({}), generating...", e);
                let (pkcs8, pub_hex, did) = generate_and_store(&path);
                (pkcs8, pub_hex, did)
            }
        };
        // Generate X.509 certificate from the loaded/generated keypair
        let cert_val = generate_self_signed_cert(&pkcs8_bytes, &hex_decode(&public_key_hex));

        Self {
            private_key_pkcs8: Mutex::new(Some(pkcs8_bytes)),
            public_key_hex: Mutex::new(public_key_hex),
            device_id: Mutex::new(device_id),
            cert_pem: Mutex::new(cert_val.map(|c| c.cert_pem)),
        }
    }

    /// Reconstruct an Ed25519KeyPair from stored PKCS#8 bytes for a single operation.
    fn with_keypair<F, T>(&self, f: F) -> Result<T, String>
    where
        F: FnOnce(&Ed25519KeyPair) -> Result<T, String>,
    {
        let guard = self.private_key_pkcs8.lock().map_err(|e| e.to_string())?;
        let bytes = guard.as_ref().ok_or("Device keypair not available")?;
        let keypair = Ed25519KeyPair::from_pkcs8(bytes)
            .map_err(|e| format!("Failed to reconstruct device keypair: {e}"))?;
        f(&keypair)
    }

    /// Return the hex-encoded Ed25519 public key.
    pub fn public_key_hex(&self) -> String {
        self.public_key_hex.lock().map(|k| k.clone()).unwrap_or_default()
    }

    /// Return the device ID (UUID v4).
    pub fn device_id(&self) -> String {
        self.device_id.lock().map(|d| d.clone()).unwrap_or_default()
    }

    /// Return the raw PKCS#8 private key bytes for use with rustls/etc.
    pub fn private_key_pkcs8(&self) -> Vec<u8> {
        self.private_key_pkcs8.lock()
            .ok()
            .and_then(|g| g.clone())
            .unwrap_or_default()
    }

    /// Sign an arbitrary byte payload with the device Ed25519 key.
    /// Returns the hex-encoded signature.
    pub fn sign_data(&self, data: &[u8]) -> Result<String, String> {
        self.with_keypair(|keypair| {
            let signature = keypair.sign(data);
            Ok(crate::agent_orchestrator::hex_encode(signature.as_ref()))
        })
    }

    /// Return the cached X.509 certificate in PEM format, or generate it on demand.
    pub fn cert_pem(&self) -> Option<String> {
        let cert_guard = self.cert_pem.lock().ok()?;
        if let Some(pem) = cert_guard.as_ref() {
            return Some(pem.clone());
        }
        // Not cached — generate from keypair
        let pkcs8_guard = self.private_key_pkcs8.lock().ok()?;
        let pkcs8_bytes = pkcs8_guard.as_ref()?;
        let pub_key_hex = self.public_key_hex.lock().ok()?;

        // Decode public key bytes from hex
        let pub_key_bytes = (0..pub_key_hex.len())
            .step_by(2)
            .filter_map(|i| u8::from_str_radix(&pub_key_hex[i..i + 2], 16).ok())
            .collect::<Vec<_>>();

        let cert = generate_self_signed_cert(pkcs8_bytes, &pub_key_bytes)?;
        drop(cert_guard);
        if let Ok(mut guard) = self.cert_pem.lock() {
            *guard = Some(cert.cert_pem.clone());
        }
        Some(cert.cert_pem)
    }
}

/// Generate a self-signed X.509 certificate from an Ed25519 keypair.
/// Returns the certificate in both DER and PEM formats.
pub fn generate_self_signed_cert(pkcs8_bytes: &[u8], _pub_key_bytes: &[u8]) -> Option<SelfSignedCert> {
    use rcgen::{CertificateParams, KeyPair, DistinguishedName, DnType, IsCa, BasicConstraints};
    use rcgen::Ia5String;

    // Parse the Ed25519 keypair into rcgen's format
    let pkcs8_pem = pem::encode(&pem::Pem::new("PRIVATE KEY", pkcs8_bytes.to_vec()));
    let key_pair = KeyPair::from_pem(&pkcs8_pem).ok()?;

    // Build certificate parameters
    let mut params = CertificateParams::default();
    params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);

    // Set subject to device identity fingerprint
    let computer_name = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "SHIROSCOUT-DEVICE".to_string());
    
    let mut dn = DistinguishedName::new();
    dn.push(DnType::CommonName, &computer_name);
    dn.push(DnType::OrganizationName, "ShiroScout");
    dn.push(DnType::OrganizationalUnitName, "Device Identity");
    params.distinguished_name = dn;

    // Convert to Ia5String for SAN
    let san_name: Ia5String = computer_name.as_str().try_into().ok()?;
    params.subject_alt_names = vec![
        rcgen::SanType::DnsName(san_name),
    ];

    let cert = params.self_signed(&key_pair).ok()?;
    let cert_der = cert.der().to_vec();
    let cert_pem = cert.pem();

    Some(SelfSignedCert { cert_der, cert_pem })
}

/// Get the path where the encrypted device key is stored.
fn device_key_path(app_handle: &tauri::AppHandle) -> PathBuf {
    let mut path = app_handle.path().app_data_dir().unwrap_or_else(|_| PathBuf::from("."));
    path.push("device-key.enc");
    path
}

/// Generate a fresh Ed25519 keypair and store it encrypted via DPAPI.
/// Returns (pkcs8_bytes, public_key_hex, device_id).
fn generate_and_store(path: &PathBuf) -> (Vec<u8>, String, String) {
    let rng = ring::rand::SystemRandom::new();
    let key_bytes = Ed25519KeyPair::generate_pkcs8(&rng)
        .expect("Device Ed25519 keypair generation failed");
    let keypair = Ed25519KeyPair::from_pkcs8(key_bytes.as_ref())
        .expect("Device Ed25519 keypair deserialization failed");
    let public_key_hex = hex_encode(keypair.public_key().as_ref());
    let device_id = uuid::Uuid::new_v4().to_string();

    let store = DeviceIdentityStore {
        device_id: device_id.clone(),
        private_key_pkcs8: key_bytes.as_ref().to_vec(),
    };
    let json = serde_json::to_vec(&store).expect("Device identity serialization failed");
    let encrypted = crate::dpapi::protect(&json)
        .expect("DPAPI encryption of device key failed");

    // Ensure parent directory exists
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(path, &encrypted)
        .unwrap_or_else(|e| panic!("Failed to write device key: {e}"));

    (key_bytes.as_ref().to_vec(), public_key_hex, device_id)
}

/// Load an existing device key from DPAPI-encrypted storage.
/// Returns (pkcs8_bytes, public_key_hex, device_id) on success.
fn load_device_key(path: &PathBuf) -> Result<(Vec<u8>, String, String), String> {
    if !path.exists() {
        return Err("Device key file does not exist".to_string());
    }
    let encrypted = std::fs::read(path).map_err(|e| format!("Failed to read device key: {e}"))?;
    let decrypted = crate::dpapi::unprotect(&encrypted)
        .map_err(|e| format!("DPAPI decryption failed: {e}"))?;
    let store: DeviceIdentityStore = serde_json::from_slice(&decrypted)
        .map_err(|e| format!("Device identity deserialization failed: {e}"))?;
    let keypair = Ed25519KeyPair::from_pkcs8(&store.private_key_pkcs8)
        .map_err(|e| format!("Ed25519 keypair deserialization failed: {e}"))?;
    let public_key_hex = hex_encode(keypair.public_key().as_ref());
    Ok((store.private_key_pkcs8, public_key_hex, store.device_id))
}

/// Hex-encode bytes (mirrors the helper in agent_orchestrator.rs).
fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

/// Decode a hex string to bytes.
fn hex_decode(hex: &str) -> Vec<u8> {
    (0..hex.len())
        .step_by(2)
        .filter_map(|i| u8::from_str_radix(&hex[i..i + 2], 16).ok())
        .collect()
}

// ─── Tauri Commands ─────────────────────────────────────────────────────────

#[tauri::command]
pub fn device_get_identity(
    state: tauri::State<'_, DeviceIdentity>,
) -> Result<serde_json::Value, String> {
    Ok(serde_json::json!({
        "deviceId": state.device_id(),
        "publicKey": state.public_key_hex(),
    }))
}

#[tauri::command]
pub fn device_get_public_key(
    state: tauri::State<'_, DeviceIdentity>,
) -> Result<String, String> {
    Ok(state.public_key_hex())
}

/// Sign an arbitrary string payload with the device Ed25519 key.
/// Returns hex-encoded signature. Used by the broker for mTLS command attestation.
#[tauri::command]
pub fn device_sign_data(
    state: tauri::State<'_, DeviceIdentity>,
    data: String,
) -> Result<String, String> {
    state.sign_data(data.as_bytes())
}