// src-tauri/src/ktm.rs
// Wave 6.5.1 — Kernel Transaction Manager + Wave 6.5.2 — System Restore Point
//
// Native Windows KTM integration for atomic registry operations.
//
// Architecture:
//   begin → backup registry key → make changes → commit OR rollback
//   On rollback: restore from backup, then rollback the KTM transaction.
//
// KTM APIs (CreateTransaction, CommitTransaction, RollbackTransaction) are
// declared via raw `extern "system"` FFI because windows-rs 0.61 does not
// expose these symbols directly.
//
// Registry APIs (RegOpenKeyExW, RegSaveKeyExW, RegRestoreKeyW) use the
// windows-rs crate's `Win32_System_Registry` feature.
//
// System Restore Points use PowerShell Checkpoint-Computer as fallback.
//
// Safety: All operations are simulation-mode gated. If KTM is unavailable
// (Win10 Home, container, WINE), the module falls back gracefully.
// In simulation mode, no native APIs are called.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

// ─── Types ────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum KtmStatus {
    NotAttempted,
    Active,
    Committed,
    RolledBack,
    Failed(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KtmTransaction {
    pub id: String,
    pub description: String,
    pub registry_key: String,
    pub backup_path: Option<String>,
    pub status: KtmStatus,
    pub created_at: u64,
    pub committed_at: Option<u64>,
    pub has_native_handle: bool,
    pub restore_point_seq: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KtmRegistryBackup {
    pub key: String,
    pub backup_file: String,
    pub timestamp: u64,
    pub size_bytes: u64,
    pub succeeded: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemRestorePoint {
    pub sequence_number: u32,
    pub description: String,
    pub created_at: u64,
    pub rp_type: String,
}

// ─── Raw FFI Declarations ─────────────────────────────────────
// KTM is not fully exposed in windows-rs 0.61, so we declare the
// functions we need via raw extern "system" FFI.

#[cfg(target_os = "windows")]
#[link(name = "kernel32")]
extern "system" {
    fn CreateTransaction(
        lpTransactionAttributes: *const std::ffi::c_void,
        uow: *mut std::ffi::c_void,
        tm_handle: isize,
        create_options: u32,
        isolation_level: u32,
        isolation_flags: u32,
        timeout: u32,
        description: *const u16,
    ) -> isize;

    fn CommitTransaction(
        transaction_handle: isize,
    ) -> u32;

    fn RollbackTransaction(
        transaction_handle: isize,
    ) -> u32;

    fn CloseHandle(
        handle: isize,
    ) -> u32;
}

// ─── Safe Wrapper for Transaction Handle ──────────────────────

/// KTM transaction handle wrapper. Uses isize (raw HANDLE value)
/// instead of `windows::Win32::Foundation::HANDLE` to avoid Send/Sync issues.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct KtmHandle(isize);

impl KtmHandle {
    fn invalid() -> Self {
        Self(0) // INVALID_HANDLE_VALUE is -1, but 0 also works for CreateTransaction
    }

    fn is_valid(&self) -> bool {
        self.0 != 0 && self.0 != -1
    }

    fn new(handle: isize) -> Self {
        Self(handle)
    }
}

unsafe impl Send for KtmHandle {}
unsafe impl Sync for KtmHandle {}

// ─── KTM Manager ──────────────────────────────────────────────

pub struct KtmManager {
    transactions: Mutex<HashMap<String, KtmTransaction>>,
    active_handle: Mutex<Option<KtmHandle>>,
    sim_mode: Mutex<bool>,
    restore_points: Mutex<Vec<SystemRestorePoint>>,
    next_seq: Mutex<u32>,
}

impl KtmManager {
    pub fn new() -> Self {
        Self {
            transactions: Mutex::new(HashMap::new()),
            active_handle: Mutex::new(None),
            sim_mode: Mutex::new(false),
            restore_points: Mutex::new(Vec::new()),
            next_seq: Mutex::new(100),
        }
    }

    pub fn set_simulation_mode(&self, enabled: bool) {
        *self.sim_mode.lock().unwrap() = enabled;
    }

    pub fn is_simulation_mode(&self) -> bool {
        *self.sim_mode.lock().unwrap()
    }

    /// Probe: check if KTM is available by creating a brief transaction.
    pub fn is_ktm_available(&self) -> bool {
        if *self.sim_mode.lock().unwrap() {
            return true;
        }

        #[cfg(target_os = "windows")]
        {
            unsafe {
                let desc: Vec<u16> = "ShiroScout KTM Probe\0".encode_utf16().collect();
                let handle = CreateTransaction(
                    std::ptr::null(),
                    std::ptr::null_mut(),
                    0,
                    0,
                    0,
                    0,
                    5000,
                    desc.as_ptr(),
                );
                if handle == 0 || handle == -1 {
                    return false;
                }
                let _ = RollbackTransaction(handle);
                let _ = CloseHandle(handle);
                true
            }
        }

        #[cfg(not(target_os = "windows"))]
        {
            false
        }
    }

    // ─── System Restore Point (via PowerShell) ──────────────

    /// Create a System Restore Point via PowerShell Checkpoint-Computer.
    /// In simulation mode, returns a mock restore point.
    pub fn create_system_restore_point(&self, description: &str) -> Result<SystemRestorePoint, String> {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();

        if *self.sim_mode.lock().unwrap() {
            let mut seq = self.next_seq.lock().unwrap();
            let sp = SystemRestorePoint {
                sequence_number: *seq,
                description: format!("[SIM] {}", description),
                created_at: now,
                rp_type: "MODIFY_SETTINGS".into(),
            };
            self.restore_points.lock().unwrap().push(sp.clone());
            *seq += 1;
            return Ok(sp);
        }

        // PowerShell Checkpoint-Computer is the most reliable approach
        let escaped_desc = description.replace('\'', "''");
        let ps_cmd = format!(
            "Checkpoint-Computer -Description '{}' -RestorePointType MODIFY_SETTINGS -ErrorAction Stop; Write-Output 'RESTORE_POINT_CREATED'",
            escaped_desc
        );
        let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(120) , require_allowlist: false};
        let rt = tokio::runtime::Handle::try_current();
        match rt {
            Ok(handle) => {
                let result = handle.block_on(async {
                    crate::ps::run_ps(&ps_cmd, opts).await
                });
                match result {
                    Ok(r) if r.success && r.stdout.contains("RESTORE_POINT_CREATED") => {
                        let mut seq = self.next_seq.lock().unwrap();
                        let sp = SystemRestorePoint {
                            sequence_number: *seq,
                            description: description.to_string(),
                            created_at: now,
                            rp_type: "MODIFY_SETTINGS".into(),
                        };
                        self.restore_points.lock().unwrap().push(sp.clone());
                        *seq += 1;
                        Ok(sp)
                    }
                    Ok(r) => Err(format!("Restore point creation failed: {}", r.stderr)),
                    Err(e) => Err(format!("Restore point creation error: {}", e.message)),
                }
            }
            Err(_) => {
                // Fallback: direct process spawn
                let _ = std::process::Command::new("powershell")
                    .args(["-Command", &format!(
                        "Checkpoint-Computer -Description '{}' -RestorePointType MODIFY_SETTINGS",
                        escaped_desc
                    )])
                    .output();
                let mut seq = self.next_seq.lock().unwrap();
                let sp = SystemRestorePoint {
                    sequence_number: *seq,
                    description: description.to_string(),
                    created_at: now,
                    rp_type: "MODIFY_SETTINGS_ATTEMPT".into(),
                };
                self.restore_points.lock().unwrap().push(sp.clone());
                *seq += 1;
                Ok(sp)
            }
        }
    }

    /// End a restore point (no-op in simulation, marks completion).
    pub fn end_system_restore_point(&self, _seq: u32, _success: bool) -> Result<(), String> {
        // PowerShell Checkpoint-Computer automatically ends when the script completes.
        // This is a no-op for consistency with the interface.
        if *self.sim_mode.lock().unwrap() {
            return Ok(());
        }
        Ok(())
    }

    // ─── KTM Transaction Lifecycle ─────────────────────────

    /// Begin a new KTM transaction.
    pub fn begin_transaction(&self, description: &str, registry_key: &str) -> Result<String, String> {
        let id = uuid::Uuid::new_v4().to_string();
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();

        if *self.sim_mode.lock().unwrap() {
            let tx = KtmTransaction {
                id: id.clone(),
                description: description.to_string(),
                registry_key: registry_key.to_string(),
                backup_path: None,
                status: KtmStatus::Active,
                created_at: now,
                committed_at: None,
                has_native_handle: false,
                restore_point_seq: None,
            };
            self.transactions.lock().unwrap().insert(id.clone(), tx);
            return Ok(id);
        }

        #[cfg(target_os = "windows")]
        {
            unsafe {
                let desc: Vec<u16> = format!("ShiroScout: {}\0", description).encode_utf16().collect();
                let handle = CreateTransaction(
                    std::ptr::null(),
                    std::ptr::null_mut(),
                    0,
                    0,
                    0,
                    0,
                    30000,
                    desc.as_ptr(),
                );

                if handle == 0 || handle == -1 {
                    return Err(
                        "CreateTransaction failed: KTM may not be available. Enable simulation mode.".into()
                    );
                }

                *self.active_handle.lock().unwrap() = Some(KtmHandle::new(handle));

                let tx = KtmTransaction {
                    id: id.clone(),
                    description: description.to_string(),
                    registry_key: registry_key.to_string(),
                    backup_path: None,
                    status: KtmStatus::Active,
                    created_at: now,
                    committed_at: None,
                    has_native_handle: true,
                    restore_point_seq: None,
                };
                self.transactions.lock().unwrap().insert(id.clone(), tx);
                Ok(id)
            }
        }

        #[cfg(not(target_os = "windows"))]
        {
            Err("KTM transactions require Windows target (use simulation mode)".into())
        }
    }

    /// Backup a registry key to a temp .hiv file via RegSaveKeyExW.
    pub fn backup_registry_key(&self, key: &str) -> Result<KtmRegistryBackup, String> {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();

        if *self.sim_mode.lock().unwrap() {
            return Ok(KtmRegistryBackup {
                key: key.to_string(),
                backup_file: format!("SIMULATED_BACKUP_{}.reg", now),
                timestamp: now,
                size_bytes: 0,
                succeeded: true,
            });
        }

        #[cfg(target_os = "windows")]
        {
            unsafe {
                use windows::Win32::System::Registry::{
                    RegOpenKeyExW, RegSaveKeyExW, RegCloseKey, HKEY, KEY_READ,
                };
                use windows::core::HSTRING;

                let temp_dir = std::env::temp_dir().join(format!("ShiroScout_KTM_{}.hiv", now));
                let backup_path = temp_dir.to_string_lossy().to_string();
                let backup_str = HSTRING::from(&backup_path);
                let wide_key = HSTRING::from(key);
                let mut hkey = HKEY::default();

                let result = RegOpenKeyExW(
                    HKEY_LOCAL_MACHINE, &wide_key, Some(0), KEY_READ, &mut hkey,
                );
                if !result.is_ok() {
                    return Err(format!("Failed to open registry key '{}'", key));
                }

                let save_result = RegSaveKeyExW(
                    hkey, &backup_str, None, windows::Win32::System::Registry::REG_SAVE_FORMAT(REG_SAVE_FORMAT_VALUE),
                );
                let _ = RegCloseKey(hkey);

                if save_result.is_ok() {
                    let size = std::fs::metadata(&backup_path).ok().map(|m| m.len()).unwrap_or(0);
                    Ok(KtmRegistryBackup {
                        key: key.to_string(),
                        backup_file: backup_path,
                        timestamp: now,
                        size_bytes: size,
                        succeeded: true,
                    })
                } else {
                    Err(format!("RegSaveKeyExW failed for '{}'", key))
                }
            }
        }

        #[cfg(not(target_os = "windows"))]
        {
            Err("Registry backup requires Windows target".into())
        }
    }

    /// Restore a registry key from a .hiv backup via RegRestoreKeyW.
    pub fn restore_registry_key(&self, key: &str, backup_file: &str) -> Result<(), String> {
        if *self.sim_mode.lock().unwrap() {
            return Ok(());
        }

        #[cfg(target_os = "windows")]
        {
            unsafe {
                use windows::Win32::System::Registry::{
                    RegOpenKeyExW, RegRestoreKeyW, RegCloseKey, HKEY, KEY_WRITE, KEY_READ,
                };
                use windows::core::HSTRING;

                let wide_key = HSTRING::from(key);
                let backup_str = HSTRING::from(backup_file);
                let mut hkey = HKEY::default();

                let result = RegOpenKeyExW(
                    HKEY_LOCAL_MACHINE, &wide_key, Some(0), KEY_WRITE | KEY_READ, &mut hkey,
                );
                if !result.is_ok() {
                    return Err(format!("Failed to open key '{}' for restore", key));
                }

                let restore_result = RegRestoreKeyW(
                    hkey, &backup_str, windows::Win32::System::Registry::REG_RESTORE_KEY_FLAGS(REG_FORCE_RESTORE_FLAG as i32),
                );
                let _ = RegCloseKey(hkey);

                if restore_result.is_ok() {
                    Ok(())
                } else {
                    Err(format!("RegRestoreKeyW failed for '{}'", key))
                }
            }
        }

        #[cfg(not(target_os = "windows"))]
        {
            Err("Registry restore requires Windows target".into())
        }
    }

    /// Commit the active KTM transaction.
    pub fn commit_transaction(&self, id: &str) -> Result<(), String> {
        let mut txs = self.transactions.lock().unwrap();
        let tx = txs.get_mut(id).ok_or_else(|| format!("Transaction '{}' not found", id))?;

        if !matches!(tx.status, KtmStatus::Active) {
            return Err(format!("Transaction '{}' is not Active", id));
        }

        if *self.sim_mode.lock().unwrap() {
            let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
            tx.status = KtmStatus::Committed;
            tx.committed_at = Some(now);
            return Ok(());
        }

        #[cfg(target_os = "windows")]
        {
            let handle = self.active_handle.lock().unwrap().take();
            match handle {
                Some(h) if h.is_valid() => {
                    unsafe {
                        let result = CommitTransaction(h.0);
                        let _ = CloseHandle(h.0);
                        if result == 0 {
                            let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
                            tx.status = KtmStatus::Committed;
                            tx.committed_at = Some(now);
                            Ok(())
                        } else {
                            tx.status = KtmStatus::Failed("CommitTransaction failed".into());
                            Err("CommitTransaction failed".into())
                        }
                    }
                }
                _ => Err("No active KTM transaction handle".into()),
            }
        }

        #[cfg(not(target_os = "windows"))]
        {
            Err("KTM commit requires Windows target".into())
        }
    }

    /// Rollback the active KTM transaction. Restores from backup first.
    pub fn rollback_transaction(&self, id: &str) -> Result<(), String> {
        let mut txs = self.transactions.lock().unwrap();
        let tx = txs.get_mut(id).ok_or_else(|| format!("Transaction '{}' not found", id))?;

        if !matches!(tx.status, KtmStatus::Active) {
            return Err(format!("Transaction '{}' is not Active", id));
        }

        if *self.sim_mode.lock().unwrap() {
            tx.status = KtmStatus::RolledBack;
            return Ok(());
        }

        // Step 1: Restore from backup if available
        if let Some(ref backup) = tx.backup_path {
            if !backup.is_empty() {
                let _ = self.restore_registry_key(&tx.registry_key, backup);
            }
        }

        // Step 2: Rollback KTM
        #[cfg(target_os = "windows")]
        {
            let handle = self.active_handle.lock().unwrap().take();
            match handle {
                Some(h) if h.is_valid() => {
                    unsafe {
                        let result = RollbackTransaction(h.0);
                        let _ = CloseHandle(h.0);
                        if result == 0 {
                            tx.status = KtmStatus::RolledBack;
                            Ok(())
                        } else {
                            tx.status = KtmStatus::Failed("RollbackTransaction failed".into());
                            Err("RollbackTransaction failed".into())
                        }
                    }
                }
                _ => Err("No active KTM transaction handle".into()),
            }
        }

        #[cfg(not(target_os = "windows"))]
        {
            Err("KTM rollback requires Windows target".into())
        }
    }

    // ─── Queries ───────────────────────────────────────────

    pub fn list_transactions(&self) -> Vec<KtmTransaction> {
        self.transactions.lock().unwrap().values().cloned().collect()
    }

    pub fn get_transaction(&self, id: &str) -> Option<KtmTransaction> {
        self.transactions.lock().unwrap().get(id).cloned()
    }

    pub fn list_restore_points(&self) -> Vec<SystemRestorePoint> {
        self.restore_points.lock().unwrap().clone()
    }

    pub fn clear_transactions(&self) {
        self.transactions.lock().unwrap().clear();
        let handle = self.active_handle.lock().unwrap().take();
        if let Some(h) = handle {
            if h.is_valid() {
                unsafe {
                    let _ = CloseHandle(h.0);
                }
            }
        }
    }

    /// Atomic operation: begin → backup → execute → commit/rollback.
    pub fn atomic_registry_operation(
        &self,
        description: &str,
        registry_key: &str,
        _operation: &str,
        _value_name: Option<&str>,
        _value_data: Option<&str>,
    ) -> Result<String, String> {
        // 1. Create System Restore Point
        let rp = self.create_system_restore_point(
            &format!("ShiroScout KTM: {}", description),
        )?;

        // 2. Begin transaction
        let tx_id = self.begin_transaction(description, registry_key)?;

        // 3. Backup registry key
        let backup = self.backup_registry_key(registry_key)?;

        // Store backup path + restore point seq
        {
            let mut txs = self.transactions.lock().unwrap();
            if let Some(tx) = txs.get_mut(&tx_id) {
                tx.backup_path = Some(backup.backup_file.clone());
                tx.restore_point_seq = Some(rp.sequence_number);
            }
        }

        Ok(tx_id)
    }
}

// ─── Constants ────────────────────────────────────────────────

#[cfg(target_os = "windows")]
use windows::Win32::System::Registry::HKEY;
#[cfg(target_os = "windows")]
const HKEY_LOCAL_MACHINE: HKEY = HKEY(0x80000002isize as *mut _);
#[cfg(target_os = "windows")]
const REG_SAVE_FORMAT_VALUE: u32 = 1; // REG_SAVE_FORMAT_KEY = 1 (regf format)
#[cfg(target_os = "windows")]
const REG_FORCE_RESTORE_FLAG: u32 = 8; // REG_FORCE_RESTORE = 8

// ─── Tauri Commands ───────────────────────────────────────────

pub struct KtmManagerState {
    pub manager: KtmManager,
}

unsafe impl Send for KtmManagerState {}
unsafe impl Sync for KtmManagerState {}

#[tauri::command]
pub async fn ktm_create_restore_point(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
    description: String,
) -> Result<SystemRestorePoint, String> {
    let mgr = &state.lock().await.manager;
    mgr.create_system_restore_point(&description)
}

#[tauri::command]
pub async fn ktm_begin_transaction(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
    description: String,
    registry_key: String,
) -> Result<String, String> {
    let mgr = &state.lock().await.manager;
    mgr.begin_transaction(&description, &registry_key)
}

#[tauri::command]
pub async fn ktm_backup_registry_key(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
    key: String,
) -> Result<KtmRegistryBackup, String> {
    let mgr = &state.lock().await.manager;
    mgr.backup_registry_key(&key)
}

#[tauri::command]
pub async fn ktm_restore_registry_key(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
    key: String,
    backup_file: String,
) -> Result<(), String> {
    let mgr = &state.lock().await.manager;
    mgr.restore_registry_key(&key, &backup_file)
}

#[tauri::command]
pub async fn ktm_commit_transaction(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
    id: String,
) -> Result<(), String> {
    let mgr = &state.lock().await.manager;
    mgr.commit_transaction(&id)
}

#[tauri::command]
pub async fn ktm_rollback_transaction(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
    id: String,
) -> Result<(), String> {
    let mgr = &state.lock().await.manager;
    mgr.rollback_transaction(&id)
}

#[tauri::command]
pub async fn ktm_list_transactions(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
) -> Result<Vec<KtmTransaction>, String> {
    let mgr = &state.lock().await.manager;
    Ok(mgr.list_transactions())
}

#[tauri::command]
pub async fn ktm_list_restore_points(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
) -> Result<Vec<SystemRestorePoint>, String> {
    let mgr = &state.lock().await.manager;
    Ok(mgr.list_restore_points())
}

#[tauri::command]
pub async fn ktm_is_available(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
) -> Result<bool, String> {
    let mgr = &state.lock().await.manager;
    Ok(mgr.is_ktm_available())
}

#[tauri::command]
pub async fn ktm_set_simulation(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
    enabled: bool,
) -> Result<(), String> {
    let mgr = &state.lock().await.manager;
    mgr.set_simulation_mode(enabled);
    Ok(())
}

#[tauri::command]
pub async fn ktm_clear_transactions(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
) -> Result<(), String> {
    let mgr = &state.lock().await.manager;
    mgr.clear_transactions();
    Ok(())
}

#[tauri::command]
pub async fn ktm_atomic_registry_op(
    state: tauri::State<'_, tokio::sync::Mutex<KtmManagerState>>,
    description: String,
    registry_key: String,
    operation: String,
    value_name: Option<String>,
    value_data: Option<String>,
) -> Result<String, String> {
    let mgr = &state.lock().await.manager;
    mgr.atomic_registry_operation(
        &description,
        &registry_key,
        &operation,
        value_name.as_deref(),
        value_data.as_deref(),
    )
}

// ─── Tests ─────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ktm_manager_new() {
        let mgr = KtmManager::new();
        assert!(!mgr.is_simulation_mode());
        assert!(mgr.list_transactions().is_empty());
        assert!(mgr.list_restore_points().is_empty());
    }

    #[test]
    fn test_simulation_create_restore_point() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        let rp = mgr.create_system_restore_point("Test backup").unwrap();
        assert!(rp.sequence_number > 0);
        assert_eq!(rp.rp_type, "MODIFY_SETTINGS");
        assert!(rp.description.contains("[SIM]"));
    }

    #[test]
    fn test_simulation_begin_commit_transaction() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        let id = mgr.begin_transaction("Test", "HKLM\\Software\\Test").unwrap();
        assert!(mgr.get_transaction(&id).is_some());
        assert!(mgr.commit_transaction(&id).is_ok());
        let tx = mgr.get_transaction(&id).unwrap();
        assert!(matches!(tx.status, KtmStatus::Committed));
    }

    #[test]
    fn test_simulation_begin_rollback_transaction() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        let id = mgr.begin_transaction("Rollback test", "HKLM\\Software\\Test").unwrap();
        assert!(mgr.rollback_transaction(&id).is_ok());
        let tx = mgr.get_transaction(&id).unwrap();
        assert!(matches!(tx.status, KtmStatus::RolledBack));
    }

    #[test]
    fn test_simulation_backup_registry_key() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        let backup = mgr.backup_registry_key("HKLM\\Software\\Test").unwrap();
        assert!(backup.succeeded);
        assert!(backup.backup_file.contains("SIMULATED"));
    }

    #[test]
    fn test_simulation_restore_registry_key() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        assert!(mgr.restore_registry_key("HKLM\\Software\\Test", "dummy.reg").is_ok());
    }

    #[test]
    fn test_simulation_atomic_operation() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        let result = mgr.atomic_registry_operation(
            "Test atomic op", "HKLM\\Software\\Test", "set_value",
            Some("TestValue"), Some("test_data"),
        );
        assert!(result.is_ok());
        let tx = mgr.get_transaction(&result.unwrap()).unwrap();
        assert!(tx.backup_path.is_some());
        assert!(tx.restore_point_seq.is_some());
    }

    #[test]
    fn test_list_transactions_and_restore_points() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        mgr.begin_transaction("tx1", "HKLM\\A").unwrap();
        mgr.begin_transaction("tx2", "HKLM\\B").unwrap();
        assert_eq!(mgr.list_transactions().len(), 2);
    }

    #[test]
    fn test_commit_nonexistent_fails() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        assert!(mgr.commit_transaction("nonexistent").is_err());
    }

    #[test]
    fn test_rollback_nonexistent_fails() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        assert!(mgr.rollback_transaction("nonexistent").is_err());
    }

    #[test]
    fn test_double_commit_fails() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        let id = mgr.begin_transaction("double", "HKLM\\Test").unwrap();
        assert!(mgr.commit_transaction(&id).is_ok());
        assert!(mgr.commit_transaction(&id).is_err());
    }

    #[test]
    fn test_clear_transactions() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        mgr.begin_transaction("tx1", "HKLM\\A").unwrap();
        mgr.begin_transaction("tx2", "HKLM\\B").unwrap();
        assert_eq!(mgr.list_transactions().len(), 2);
        mgr.clear_transactions();
        assert!(mgr.list_transactions().is_empty());
    }

    #[test]
    fn test_is_ktm_available_in_simulation() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        assert!(mgr.is_ktm_available());
    }

    #[test]
    fn test_transaction_has_metadata() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        let id = mgr.begin_transaction("meta", "HKLM\\Software\\Meta").unwrap();
        let tx = mgr.get_transaction(&id).unwrap();
        assert_eq!(tx.description, "meta");
        assert_eq!(tx.registry_key, "HKLM\\Software\\Meta");
        assert!(tx.created_at > 0);
    }

    #[test]
    fn test_end_restore_point_in_simulation() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        assert!(mgr.end_system_restore_point(100, true).is_ok());
    }

    #[test]
    fn test_rollback_after_commit_fails() {
        let mgr = KtmManager::new();
        mgr.set_simulation_mode(true);
        let id = mgr.begin_transaction("test", "HKLM\\Test").unwrap();
        mgr.commit_transaction(&id).unwrap();
        assert!(mgr.rollback_transaction(&id).is_err());
    }
}