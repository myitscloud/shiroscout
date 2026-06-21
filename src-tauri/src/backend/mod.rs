// src-tauri/src/backend/mod.rs
//
// Backend module registry — native Rust crates replacing PowerShell.
// Each module is a self-contained subsystem with zero PS dependency.

pub mod crypto;
pub mod ad_ldap;
pub mod win_wmi;
pub mod environment;