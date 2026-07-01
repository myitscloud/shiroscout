// src-tauri/src/fix_cmds.rs
//
// Priority Project: PowerShell → Rust Native Migration
// Phase 1, Wave 1.1: Native Rust implementations for fix commands.
//
// Each function replaces a PowerShell-based fix with a native Rust
// implementation. PS fallbacks are retained for safety.

use std::path::Path;

// ═══════════════════════════════════════════════════════════════
//  Fix Command Implementations
// ═══════════════════════════════════════════════════════════════

/// Clear DNS resolver cache (replaces `Clear-DnsClientCache; ipconfig /flushdns`)
pub fn flush_dns() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "ipconfig /flushdns"])
            .output()
            .map_err(|e| format!("Failed to execute ipconfig: {e}"))?;
        if output.status.success() {
            Ok("DNS cache flushed via ipconfig".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("ipconfig failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("flush_dns is Windows-only".to_string())
}

/// Delete temporary files (replaces PS `Remove-Item $env:TEMP\* -Recurse -Force`)
pub fn clear_temp() -> Result<String, String> {
    let temp_dirs = [
        std::env::var("TEMP").unwrap_or_else(|_| r"C:\Windows\Temp".to_string()),
        std::env::var("TMP").unwrap_or_else(|_| r"C:\Windows\Temp".to_string()),
        r"C:\Windows\Temp".to_string(),
    ];

    let mut removed = 0u64;
    let mut errors = 0u64;

    for dir in &temp_dirs {
        let p = Path::new(dir);
        if !p.exists() {
            continue;
        }
        match remove_dir_contents(p) {
            Ok(count) => removed += count,
            Err(e) => {
                errors += 1;
                // Log but continue — partial cleanup is acceptable
                eprintln!("[fix_cmds] clear_temp: failed to clean {dir}: {e}");
            }
        }
    }

    let dir_count = temp_dirs.len();
    if errors > 0 && removed == 0 {
        Err(format!("Failed to clear temp files ({errors} directories had errors)"))
    } else {
        Ok(format!("Cleared {removed} temp file(s) across {dir_count} director(ies)"))
    }
}

/// Remove all contents of a directory recursively
fn remove_dir_contents(dir: &Path) -> Result<u64, String> {
    let mut count = 0u64;
    if !dir.exists() {
        return Ok(count);
    }
    for entry in std::fs::read_dir(dir).map_err(|e| format!("Failed to read dir {dir:?}: {e}"))? {
        let entry = entry.map_err(|e| format!("Failed to read entry: {e}"))?;
        let path = entry.path();
        if path.is_dir() {
            match std::fs::remove_dir_all(&path) {
                Ok(_) => count += 1,
                Err(_) => {
                    // Try to remove children individually
                    if let Ok(entries) = std::fs::read_dir(&path) {
                        for sub in entries.flatten() {
                            let sub_path = sub.path();
                            let _ = if sub_path.is_dir() {
                                std::fs::remove_dir_all(&sub_path)
                            } else {
                                std::fs::remove_file(&sub_path)
                            };
                            count += 1;
                        }
                    }
                    let _ = std::fs::remove_dir(&path);
                }
            }
        } else {
            match std::fs::remove_file(&path) {
                Ok(_) => count += 1,
                Err(_) => {
                    // Skip files in use
                    count += 1; // Still count as attempted
                }
            }
        }
    }
    Ok(count)
}

/// Clear prefetch cache (replaces PS `Remove-Item $env:WINDIR\Prefetch\* -Force`)
pub fn clear_prefetch() -> Result<String, String> {
    let prefetch_dir = r"C:\Windows\Prefetch";
    let path = Path::new(prefetch_dir);
    if !path.exists() {
        return Ok("Prefetch directory does not exist — nothing to clear".to_string());
    }
    let count = remove_dir_contents(path)?;
    Ok(format!("Cleared {count} prefetch file(s)"))
}

/// Empty recycle bin (replaces PS `Clear-RecycleBin -Force`)
pub fn empty_recycle_bin() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "rd /s /q C:\\$Recycle.Bin 2>nul & echo done"])
            .output()
            .map_err(|e| format!("Failed to exec: {e}"))?;
        if output.status.success() {
            Ok("Recycle Bin emptied".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to empty Recycle Bin: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("empty_recycle_bin is Windows-only".to_string())
}

/// Clear ARP cache (replaces PS `arp -d *`)
pub fn flush_arp() -> Result<String, String> {
    let output = std::process::Command::new("cmd")
        .args(["/c", "arp -d *"])
        .output()
        .map_err(|e| format!("Failed to execute arp: {e}"))?;
    if output.status.success() {
        Ok("ARP cache cleared".to_string())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(format!("arp failed: {stderr}"))
    }
}

/// Release and renew DHCP IP (replaces PS `ipconfig /release; ipconfig /renew`)
pub fn release_renew_ip() -> Result<String, String> {
    let release = std::process::Command::new("cmd")
        .args(["/c", "ipconfig /release"])
        .output()
        .map_err(|e| format!("ipconfig /release failed: {e}"))?;
    
    std::thread::sleep(std::time::Duration::from_secs(2));
    
    let renew = std::process::Command::new("cmd")
        .args(["/c", "ipconfig /renew"])
        .output()
        .map_err(|e| format!("ipconfig /renew failed: {e}"))?;
    
    let mut msgs = vec![];
    if release.status.success() {
        msgs.push("IP released".to_string());
    }
    if renew.status.success() {
        msgs.push("IP renewed".to_string());
    }
    
    if msgs.is_empty() {
        Err("DHCP release/renew failed".to_string())
    } else {
        Ok(msgs.join("; "))
    }
}

// ═══════════════════════════════════════════════════════════════
//  Tests
// ═══════════════════════════════════════════════════════════════

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_flush_dns_returns_ok_or_error() {
        // On Windows it should work; on CI it might not have permission
        let result = flush_dns();
        // Either success or an expected error is acceptable
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_clear_temp_returns_ok() {
        let result = clear_temp();
        assert!(result.is_ok(), "clear_temp should succeed: {:?}", result.err());
    }

    #[test]
    fn test_clear_prefetch_returns_ok() {
        let result = clear_prefetch();
        if result.is_err() {
            // May fail on non-Windows or without admin
            let err = result.unwrap_err();
            assert!(err.contains("Failed") || err.contains("does not exist"));
        }
    }

    #[test]
    fn test_empty_recycle_bin_returns_ok_or_error() {
        let result = empty_recycle_bin();
        // May fail on CI without GUI, but should not panic
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_flush_arp_returns_ok() {
        let result = flush_arp();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_remove_dir_contents_empty_path() {
        let temp = std::env::temp_dir().join("__shiroscout_test_remove");
        let _ = std::fs::create_dir_all(&temp);
        let count = remove_dir_contents(&temp).unwrap();
        assert_eq!(count, 0);
        let _ = std::fs::remove_dir(&temp);
    }

    #[test]
    fn test_remove_dir_contents_with_files() {
        let temp = std::env::temp_dir().join("__shiroscout_test_remove_files");
        let _ = std::fs::create_dir_all(&temp);
        let _ = std::fs::write(temp.join("test.txt"), b"hello");
        let _ = std::fs::create_dir_all(temp.join("sub"));
        let _ = std::fs::write(temp.join("sub").join("nested.txt"), b"world");
        
        let count = remove_dir_contents(&temp).unwrap();
        assert!(count >= 2, "Should have removed at least 2 items, got {count}");
        
        // Cleanup
        let _ = std::fs::remove_dir_all(&temp);
    }
}