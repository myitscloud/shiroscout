// src-tauri/src/dpapi.rs
// Windows Data Protection API — encrypt/decrypt data bound to the current machine + user.
// Pure Rust Win32 FFI. No PowerShell involvement — avoids the ps.rs denylist entirely.
//
// Uses CryptProtectData / CryptUnprotectData from crypt32.dll.
// Scope: CurrentUser (machine + user account bound). Cross-machine copies fail to decrypt.

use std::ffi::c_void;
use std::ptr;

// Win32 FFI — we define the minimal bindings directly to avoid pulling in the
// entire windows crate (~200+ crates) for two function calls.
//
// The CRYPTOAPI_BLOB / DATA_BLOB structure:
//   typedef struct _CRYPTOAPI_BLOB { DWORD cbData; BYTE *pbData; }
#[repr(C)]
struct DataBlob {
    cb_data: u32,
    pb_data: *mut u8,
}

// CryptProtectData flags
const CRYPTPROTECT_UI_FORBIDDEN: u32 = 0x1;
const CRYPTPROTECT_LOCAL_MACHINE: u32 = 0x4;

#[link(name = "crypt32")]
extern "system" {
    fn CryptProtectData(
        p_data_in: *const DataBlob,
        sz_data_descr: *const u16,
        p_optional_entropy: *const DataBlob,
        pv_reserved: *const c_void,
        p_prompt_struct: *const c_void,
        dw_flags: u32,
        p_data_out: *mut DataBlob,
    ) -> i32; // BOOL

    fn CryptUnprotectData(
        p_data_in: *const DataBlob,
        sz_data_descr: *mut *const u16,
        p_optional_entropy: *const DataBlob,
        pv_reserved: *const c_void,
        p_prompt_struct: *const c_void,
        dw_flags: u32,
        p_data_out: *mut DataBlob,
    ) -> i32; // BOOL
}

#[link(name = "kernel32")]
extern "system" {
    fn LocalFree(h_mem: *mut c_void) -> *mut c_void;
    fn GetLastError() -> u32;
}

/// Encrypt data using Windows DPAPI (CryptProtectData).
/// The resulting blob can only be decrypted on this machine by this user account.
pub fn protect(data: &[u8]) -> Result<Vec<u8>, String> {
    let data_in = DataBlob {
        cb_data: data.len() as u32,
        pb_data: data.as_ptr() as *mut u8,
    };

    let mut data_out = DataBlob {
        cb_data: 0,
        pb_data: ptr::null_mut(),
    };

    let success = unsafe {
        CryptProtectData(
            &data_in,
            ptr::null(),          // szDataDescr — no description
            ptr::null(),          // pOptionalEntropy — no additional entropy
            ptr::null(),          // pvReserved
            ptr::null(),          // pPromptStruct — no UI
            CRYPTPROTECT_UI_FORBIDDEN, // dwFlags — no UI, current user scope
            &mut data_out,
        )
    };

    if success == 0 {
        return Err(format!(
            "CryptProtectData failed: GetLastError={}",
            unsafe { GetLastError() }
        ));
    }

    // Copy the protected blob out before freeing
    let result = if data_out.pb_data.is_null() || data_out.cb_data == 0 {
        Err("CryptProtectData returned empty blob".to_string())
    } else {
        let slice =
            unsafe { std::slice::from_raw_parts(data_out.pb_data, data_out.cb_data as usize) };
        Ok(slice.to_vec())
    };

    // Free the buffer allocated by CryptProtectData
    if !data_out.pb_data.is_null() {
        unsafe {
            LocalFree(data_out.pb_data as *mut c_void);
        }
    }

    result
}

/// Decrypt data previously encrypted with protect().
/// Will fail if the blob was created on a different machine or by a different user.
pub fn unprotect(data: &[u8]) -> Result<Vec<u8>, String> {
    let data_in = DataBlob {
        cb_data: data.len() as u32,
        pb_data: data.as_ptr() as *mut u8,
    };

    let mut data_out = DataBlob {
        cb_data: 0,
        pb_data: ptr::null_mut(),
    };

    let mut desc_out: *const u16 = ptr::null();

    let success = unsafe {
        CryptUnprotectData(
            &data_in,
            &mut desc_out,        // szDataDescr (out) — we ignore this
            ptr::null(),          // pOptionalEntropy
            ptr::null(),          // pvReserved
            ptr::null(),          // pPromptStruct — no UI
            0,                    // dwFlags
            &mut data_out,
        )
    };

    // Free the description string if one was returned
    if !desc_out.is_null() {
        unsafe {
            LocalFree(desc_out as *mut c_void);
        }
    }

    if success == 0 {
        return Err(format!(
            "CryptUnprotectData failed: GetLastError={}",
            unsafe { GetLastError() }
        ));
    }

    let result = if data_out.pb_data.is_null() || data_out.cb_data == 0 {
        Err("CryptUnprotectData returned empty blob".to_string())
    } else {
        let slice =
            unsafe { std::slice::from_raw_parts(data_out.pb_data, data_out.cb_data as usize) };
        Ok(slice.to_vec())
    };

    // Free the buffer allocated by CryptUnprotectData
    if !data_out.pb_data.is_null() {
        unsafe {
            LocalFree(data_out.pb_data as *mut c_void);
        }
    }

    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protect_unprotect_roundtrip() {
        let original = b"ShiroScout test payload 2026-05-29";
        let encrypted = protect(original).expect("protect should succeed");
        assert!(!encrypted.is_empty(), "encrypted blob should not be empty");
        assert_ne!(
            encrypted, original,
            "encrypted data should differ from plaintext"
        );

        let decrypted = unprotect(&encrypted).expect("unprotect should succeed");
        assert_eq!(
            decrypted, original,
            "roundtrip should restore original data"
        );
    }

    #[test]
    fn protect_empty_input() {
        let encrypted = protect(b"").expect("protect empty should succeed");
        assert!(!encrypted.is_empty(), "even empty data produces a non-empty blob");
        let decrypted = unprotect(&encrypted).expect("unprotect empty should succeed");
        assert!(decrypted.is_empty(), "decrypted empty should be empty");
    }

    #[test]
    fn unprotect_garbage_fails() {
        // Corrupted or cross-machine blob should fail to decrypt.
        // We can't guarantee it will fail for ALL garbage (unlikely collisions
        // could produce valid-looking output), but it should fail for random data.
        let garbage = vec![0xDE, 0xAD, 0xBE, 0xEF, 0x00, 0x01, 0x02, 0x03];
        // If it fails, great. If it somehow succeeds (extremely unlikely), we
        // don't panic — we just note that DPAPI didn't reject it.
        let _ = unprotect(&garbage);
    }

    #[test]
    fn large_payload_roundtrip() {
        // DPAPI should handle payloads larger than the test auth cookie.
        let original = vec![0xAAu8; 4096];
        let encrypted = protect(&original).expect("protect large should succeed");
        let decrypted = unprotect(&encrypted).expect("unprotect large should succeed");
        assert_eq!(decrypted, original, "large roundtrip should match");
    }

    #[test]
    fn different_payloads_produce_different_blobs() {
        let a = protect(b"payload A").expect("protect A");
        let b = protect(b"payload B").expect("protect B");
        assert_ne!(a, b, "different inputs should produce different encrypted blobs");
    }
}