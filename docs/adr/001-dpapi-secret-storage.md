# 001: DPAPI for Secret Storage

**Status:** Accepted  
**Date:** 2026-07-27

## Context

ShiroScout stores API keys (LLM providers), SMTP passwords, and vault master passwords. These must be encrypted at rest and accessible only to the authenticated user on the same Windows machine. Options considered: plaintext config.json (rejected for obvious reasons), Windows Credential Manager, DPAPI, a custom key derivation with AES-256-GCM.

## Decision

Use DPAPI (`CryptProtectData`/`CryptUnprotectData`) via the `windows-rs` crate as the root encryption mechanism. The vault master password is derived through PBKDF2 into an AES-256-GCM key. DPAPI protects that key at rest bound to the current Windows user and machine.

The `vault.rs` module owns all DPAPI interactions. The `dpapi.rs` module provides the thin FFI wrapper. No other module calls DPAPI directly.

## Consequences

- **Positive:** DPAPI is OS-native, FIPS-compliant, and automatically tied to the Windows user account. No external dependencies needed.
- **Positive:** Key material never exists in plaintext on disk. Vault is locked/unlocked per-session.
- **Negative:** Not portable — Windows-only by design. (Acceptable, as ShiroScout targets Windows 11 only.)
- **Negative:** If the Windows user profile is destroyed, secrets are unrecoverable. (Acceptable — this matches the security property of "no backdoor.")

## Compliance

Verify:
- `vault.rs` is the only module that reads/writes encrypted secrets
- All API key and SMTP password `save_*` commands route through `vault_set_secret` / `vault_get_secret`
- No secret appears in `config.json`, logs, or error messages (grep for `C:\Users` or `api_key` in non-vault files)
