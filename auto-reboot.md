To eliminate the need for users to call you back or manually schedule follow-ups, your app needs a state persistence and auto-resume mechanism. By saving the app’s execution state before the reboot and leveraging native Windows startup configurations, your Tauri app can wake up after the restart, verify if the fix worked, and report back to the AI or the technician automatically.
Here is exactly how you can implement this architecture using Rust and the Windows Registry.

🔄 The Auto-Resume Architecture
To make your playbooks resilient across system restarts, implement a three-step lifecycle:
[1. Save State] ──────────> [2. Set RunOnce] ──────────> [3. Reboot & Resume]
Write active Playbook ID    Register Tauri app path     App opens, reads state,
& current step to JSON      in Windows Registry         runs Verification phase

Step 1: Persist the Playbook State (Rust / JSON)
Before calling a reboot command, the Rust backend must write the current playbook state to a persistent file in a safe local directory, such as ProgramData (which survives user logouts and reboots).
json
// Path: C:\ProgramData\YourApp\active_playbook.json
{
  "playbook_id": "NET_002",
  "last_completed_step": 3,
  "status": "pending_reboot_verification",
  "timestamp": "2026-06-24T21:04:00Z"
}

Use code with caution.
Step 2: Register the App for Post-Reboot Launch
Windows provides a built-in registry key called RunOnce. Any executable path placed in this key will launch automatically exactly once when the next user logs in, and Windows will immediately delete the registry entry so it doesn't loop. [1, 2]
You can use your Rust backend to write your Tauri executable path to this registry hive before triggering the reboot:
Path for Current User Only: HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce
Path for All Users (Requires Admin): HKLM:\Software\Microsoft\Windows\CurrentVersion\RunOnce [1]
Step 3: Parse State on App Launch
When your Tauri app boots up, the Rust main() function should immediately check for the existence of active_playbook.json.
If the file doesn't exist: Boot normally into the standard user interface.
If the file exists: Read the JSON, bypass the home screen, jump directly into the "Resuming Playbook" layout, and execute the verification scripts to see if the issue is resolved.

💻 Implementation: Rust Code for State & Reboot
Here is a clean, safe implementation of the Rust commands needed to register the app for auto-startup and trigger a graceful reboot.
rust
use std::fs;
use std::path::Path;
use std::process::Command;
use winreg::enums::*;
use winreg::RegKey;

#[derive(serde::Serialize, serde::Deserialize)]
struct PlaybookState {
    playbook_id: String,
    last_completed_step: u32,
    status: String,
}

// 1. Write the state file to ProgramData
fn save_playbook_state(state: &PlaybookState) -> Result<(), std::io::Error> {
    let dir = Path::new("C:\\ProgramData\\YourAIApp");
    if !dir.exists() {
        fs::create_dir_all(dir)?;
    }
    let json = serde_json::to_string(state)?;
    fs::write(dir.join("active_playbook.json"), json)?;
    Ok(())
}

// 2. Register Tauri App in Windows RunOnce Registry
fn register_for_restart() -> Result<(), std::io::Error> {
    // Get the path of the currently running Tauri executable
    let current_exe = std::env::current_exe()?;
    
    let hkcu = RegKey::predefined(HKEY_CURRENT_USER);
    let run_once_key = hkcu.open_subkey_with_flags(
        "Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce",
        KEY_WRITE,
    )?;

    // Set the registry value (Windows automatically deletes this after launching it once)
    run_once_key.set_value("YourAIDesktopSupport", &current_exe.to_str().unwrap())?;
    Ok(())
}

// 3. Execute the System Reboot
#[tauri::command]
pub fn execute_reboot_playbook(playbook_id: String, current_step: u32) -> Result<(), String> {
    let state = PlaybookState {
        playbook_id,
        last_completed_step: current_step,
        status: "pending_reboot_verification".to_string(),
    };

    // Save state and set registry before dropping power
    save_playbook_state(&state).map_err(|e| e.to_string())?;
    register_for_restart().map_err(|e| e.to_string())?;

    // Call native shutdown command gracefully (gives user 10 seconds to close apps)
    Command::new("shutdown")
        .args(&["/r", "/t", "10", "/c", "AI Desktop Support is restarting the PC to finish repairs."])
        .spawn()
        .map_err(|e| e.to_string())?;

    Ok(())
}

Use code with caution.

🛡️ Addressing the "Login Gap"
The only limitation of the RunOnce method is that it executes after the user logs back into Windows. If the computer sits at the Windows login screen, your app isn't running yet. [1]
If you are developing this for corporate/enterprise environments where computers need to be repaired completely unattended (even if no user logs in), you have two choices:
Stick to RunOnce: It works perfectly for 90% of scenarios because the user or remote technician is actively waiting for the machine to return, logs in, and the app seamlessly finishes the task. [1]
Windows Service Wrapper: If you truly need unattended, zero-user-interaction execution post-boot, you will eventually want to bundle a lightweight Windows Service companion app in Rust alongside your Tauri GUI app. The service boots before login, runs the PowerShell script, fixes the issue, and caches the result for the GUI app to display later. [1, 2]


