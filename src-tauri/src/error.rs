// src-tauri/src/error.rs
use crate::ps::PsError;
use serde::Serialize;
use std::fmt;

#[derive(Debug, Serialize)]
pub enum ShiroError {
    PowerShellTimeout,
    PowerShellExecution(String),
    PowerShellNotFound,
    HostnameValidation(String),
    NetworkError(String),
    ConfigError(String),
    KeyringError(String),
    IoError(std::io::Error),
}

impl fmt::Display for ShiroError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ShiroError::PowerShellTimeout => write!(f, "PowerShell command timed out. The operation took too long to complete."),
            ShiroError::PowerShellExecution(msg) => write!(f, "PowerShell error: {}", msg),
            ShiroError::PowerShellNotFound => write!(f, "PowerShell was not found on this system."),
            ShiroError::HostnameValidation(host) => write!(f, "Invalid hostname: '{}'. Hostnames may only contain letters, numbers, hyphens, dots, and underscores.", host),
            ShiroError::NetworkError(msg) => write!(f, "Network error: {}", msg),
            ShiroError::ConfigError(msg) => write!(f, "Configuration error: {}", msg),
            ShiroError::KeyringError(msg) => write!(f, "Credential storage error: {}", msg),
            ShiroError::IoError(e) => write!(f, "System error: {}", e),
        }
    }
}

impl std::error::Error for ShiroError {}

impl From<std::io::Error> for ShiroError {
    fn from(e: std::io::Error) -> Self {
        ShiroError::IoError(e)
    }
}

pub type ShiroResult<T> = Result<T, ShiroError>;

impl From<String> for ShiroError {
    fn from(msg: String) -> Self {
        ShiroError::PowerShellExecution(msg)
    }
}

impl From<PsError> for ShiroError {
    fn from(e: PsError) -> Self {
        ShiroError::PowerShellExecution(e.message)
    }
}
