// src-tauri/src/mtls.rs
// mTLS Device Identity Transport — rustls server & client config builders.
//
// Wave 6.3.2 — Provides TLS configuration factories that bind the device
// Ed25519 identity to X.509 certificates for mutual TLS authentication.
//
// Architecture:
//   - Device X.509 self-signed cert (generated from Ed25519 keypair in device_identity)
//   - ServerConfig: requires client certificates, verifies against known peer certs
//   - ClientConfig: presents the device cert for authentication
//   - Certificate verification using Ed25519 (via ring/rustls)
//   - Self-signed mode uses WebPkiClientVerifier with .allow_unauthenticated()

use crate::device_identity::DeviceIdentity;
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use rustls::server::WebPkiClientVerifier;
use rustls::{ClientConfig, RootCertStore, ServerConfig};
use std::sync::Arc;

/// Build a rustls ServerConfig for mTLS.
/// - Presents the device certificate to connecting clients.
/// - If `client_ca_certs` is non-empty, requires client certs verified against the CA store.
/// - If `client_ca_certs` is empty, accepts any client cert (self-signed mode).
pub fn build_server_config(
    device_cert_der: CertificateDer<'static>,
    device_key_der: PrivateKeyDer<'static>,
    client_ca_certs: Vec<CertificateDer<'static>>,
) -> Result<ServerConfig, String> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());

    let verifier = if client_ca_certs.is_empty() {
        // Self-signed mode — accept any client certificate.
        // rustls 0.23 requires at least one trust anchor in the store,
        // so we use the device certificate itself as a trust anchor.
        let mut root_store = RootCertStore::empty();
        root_store
            .add(device_cert_der.clone())
            .map_err(|e| format!("Failed to add device cert as trust anchor: {e}"))?;
        WebPkiClientVerifier::builder(Arc::new(root_store))
            .allow_unauthenticated()
            .build()
            .map_err(|e| format!("Self-signed verifier builder error: {e}"))?
    } else {
        // Verified mode — build root CA store and verify against it
        let mut root_store = RootCertStore::empty();
        for cert in client_ca_certs {
            root_store
                .add(cert)
                .map_err(|e| format!("Failed to add client CA cert: {e}"))?;
        }
        WebPkiClientVerifier::builder(Arc::new(root_store))
            .build()
            .map_err(|e| format!("Client verifier builder error: {e}"))?
    };

    let config = ServerConfig::builder_with_provider(provider)
        .with_protocol_versions(&[&rustls::version::TLS13])
        .map_err(|e| format!("TLS 1.3 protocol error: {e}"))?
        .with_client_cert_verifier(verifier)
        .with_single_cert(vec![device_cert_der], device_key_der)
        .map_err(|e| format!("Server cert config error: {e}"))?;

    Ok(config)
}

/// Build a rustls ClientConfig for mTLS.
/// - Presents the device certificate to authenticate with the remote server.
/// - Verifies the server certificate against the provided root CA store.
pub fn build_client_config(
    device_cert_der: CertificateDer<'static>,
    device_key_der: PrivateKeyDer<'static>,
    server_ca_certs: Vec<CertificateDer<'static>>,
) -> Result<ClientConfig, String> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());

    let mut root_store = RootCertStore::empty();
    for cert in server_ca_certs {
        root_store
            .add(cert)
            .map_err(|e| format!("Failed to add server CA cert: {e}"))?;
    }

    let config = ClientConfig::builder_with_provider(provider)
        .with_protocol_versions(&[&rustls::version::TLS13])
        .map_err(|e| format!("TLS 1.3 protocol error: {e}"))?
        .with_root_certificates(root_store)
        .with_client_auth_cert(vec![device_cert_der], device_key_der)
        .map_err(|e| format!("Client cert config error: {e}"))?;

    Ok(config)
}

/// Build a TLS acceptor for use with tokio-rustls.
pub fn build_tls_acceptor(config: ServerConfig) -> tokio_rustls::TlsAcceptor {
    tokio_rustls::TlsAcceptor::from(Arc::new(config))
}

/// Build a TLS connector for use with tokio-rustls.
pub fn build_tls_connector(config: ClientConfig) -> tokio_rustls::TlsConnector {
    tokio_rustls::TlsConnector::from(Arc::new(config))
}

/// Convert a PEM-encoded certificate string to CertificateDer.
pub fn pem_to_cert_der(pem_str: &str) -> Result<CertificateDer<'static>, String> {
    let parsed = pem::parse(pem_str).map_err(|e| format!("PEM parse error: {e}"))?;
    Ok(CertificateDer::from(parsed.contents().to_vec()))
}

/// Convert a PEM-encoded private key string to PrivateKeyDer.
pub fn pem_to_key_der(pem_str: &str) -> Result<PrivateKeyDer<'static>, String> {
    let parsed = pem::parse(pem_str).map_err(|e| format!("PEM parse error: {e}"))?;
    match parsed.tag() {
        "PRIVATE KEY" | "EC PRIVATE KEY" => Ok(PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(
            parsed.contents().to_vec(),
        ))),
        tag => Err(format!(
            "Unsupported private key tag: '{tag}' — expected 'PRIVATE KEY' or 'EC PRIVATE KEY'"
        )),
    }
}

/// Convert a CertificateDer to PEM string.
pub fn cert_der_to_pem(cert: &CertificateDer<'_>) -> String {
    let bytes = cert.to_vec();
    pem::encode(&pem::Pem::new("CERTIFICATE", bytes))
}

// ─── Tauri Commands ───────────────────────────────────────────────────────

/// Export the device certificate in PEM format for sharing with peers.
#[tauri::command]
pub fn mtls_export_device_cert(
    device_identity: tauri::State<'_, DeviceIdentity>,
) -> Result<String, String> {
    let cert_pem = device_identity
        .cert_pem()
        .ok_or_else(|| "Device certificate not yet generated".to_string())?;
    Ok(cert_pem)
}

/// Export the device public key in hex format (Ed25519).
#[tauri::command]
pub fn mtls_export_device_pubkey(
    device_identity: tauri::State<'_, DeviceIdentity>,
) -> Result<String, String> {
    Ok(device_identity.public_key_hex())
}

// ─── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use ring::signature::{Ed25519KeyPair, KeyPair};

    fn create_test_cert_and_key() -> (
        CertificateDer<'static>,
        PrivateKeyDer<'static>,
    ) {
        let rng = ring::rand::SystemRandom::new();
        let key_bytes = Ed25519KeyPair::generate_pkcs8(&rng).unwrap();
        let keypair = Ed25519KeyPair::from_pkcs8(key_bytes.as_ref()).unwrap();
        let pub_key_bytes = keypair.public_key().as_ref().to_vec();

        let cert = crate::device_identity::generate_self_signed_cert(
            key_bytes.as_ref(),
            &pub_key_bytes,
        )
        .unwrap();

        let cert_der = CertificateDer::from(cert.cert_der.clone());
        let key_der = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(
            key_bytes.as_ref().to_vec(),
        ));

        (cert_der, key_der)
    }

    #[test]
    fn test_server_config_self_signed() {
        // Install the ring-based crypto provider for rustls at binary entry point
        // to avoid the "Could not automatically determine the process-level CryptoProvider" error.
        let _ = rustls::crypto::CryptoProvider::install_default(
            rustls::crypto::ring::default_provider()
        );
        let (cert_der, key_der) = create_test_cert_and_key();
        let config = build_server_config(cert_der, key_der, vec![]);
        assert!(config.is_ok(), "Server config should build without CA certs — got error: {:?}", config.err());
    }

    #[test]
    fn test_client_config_self_signed() {
        let (cert_der, key_der) = create_test_cert_and_key();
        let config = build_client_config(cert_der.clone(), key_der, vec![cert_der.clone()]);
        assert!(config.is_ok(), "Client config should build with server CA cert");
    }

    #[test]
    fn test_pem_roundtrip() {
        let (cert_der, _key_der) = create_test_cert_and_key();
        let pem_str = cert_der_to_pem(&cert_der);
        assert!(pem_str.contains("BEGIN CERTIFICATE"));
        assert!(pem_str.contains("END CERTIFICATE"));

        let roundtrip = pem_to_cert_der(&pem_str).unwrap();
        assert_eq!(roundtrip.len(), cert_der.len());
    }

    #[test]
    fn test_pem_to_key_der_valid() {
        let rng = ring::rand::SystemRandom::new();
        let key_bytes = Ed25519KeyPair::generate_pkcs8(&rng).unwrap();
        let pem_str = pem::encode(&pem::Pem::new("PRIVATE KEY", key_bytes.as_ref().to_vec()));
        let result = pem_to_key_der(&pem_str);
        assert!(result.is_ok(), "Should parse valid PKCS#8 PEM key");
    }
}