// src-tauri/src/tray.rs
//
// System tray + minimize-to-tray support.
// Right-click menu with quick actions, left-click restores window.
// Minimize-to-tray on close instead of exiting.
//
// Phase 11, Wave 11.6.5: All tray operations converted to native Rust.
// Uses std::process::Command + sysinfo (no PowerShell).

use sysinfo::{Disks, System};
use tauri::{
    AppHandle, Emitter, Manager, Runtime,
    menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    WindowEvent,
};

const APP_NAME: &str = "ShiroScout";
const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

/// Build and register the system tray with full menu.
pub fn build_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    // ── Main menu items ──────────────────────────────────────
    let show = MenuItemBuilder::with_id("show", "Show ShiroScout").build(app)?;

    let sep0 = tauri::menu::PredefinedMenuItem::separator(app)?;

    // ── Quick Actions submenu ────────────────────────────────
    let clear_dns = MenuItemBuilder::with_id("clear_dns", "Clear DNS Cache").build(app)?;
    let clear_temp = MenuItemBuilder::with_id("clear_temp", "Clear Temp Files").build(app)?;
    let restart_spooler = MenuItemBuilder::with_id("restart_spooler", "Restart Print Spooler").build(app)?;
    let health_scan = MenuItemBuilder::with_id("health_scan", "Run Health Scan").build(app)?;
    let open_settings = MenuItemBuilder::with_id("open_settings", "Open Settings").build(app)?;

    let quick_actions = SubmenuBuilder::new(app, "Quick Actions")
        .item(&clear_dns)
        .item(&clear_temp)
        .item(&restart_spooler)
        .item(&health_scan)
        .item(&open_settings)
        .build()?;

    let sep1 = tauri::menu::PredefinedMenuItem::separator(app)?;

    // ── Information section ──────────────────────────────────
    let about_pc = MenuItemBuilder::with_id("about_pc", "About this PC").build(app)?;

    let sep2 = tauri::menu::PredefinedMenuItem::separator(app)?;

    let about = MenuItemBuilder::with_id("about", "About ShiroScout").build(app)?;

    let sep3 = tauri::menu::PredefinedMenuItem::separator(app)?;

    let quit = MenuItemBuilder::with_id("quit", "Quit").build(app)?;

    // ── Build top-level menu ─────────────────────────────────
    let menu = MenuBuilder::new(app)
        .item(&show)
        .item(&sep0)
        .item(&quick_actions)
        .item(&sep1)
        .item(&about_pc)
        .item(&sep2)
        .item(&about)
        .item(&sep3)
        .item(&quit)
        .build()?;

    // ── Set tray icon from app's default window icon ────────
    let mut tray_builder = TrayIconBuilder::new()
        .icon_as_template(false)
        .tooltip(APP_NAME)
        .menu(&menu);

    // Attach the default window icon if available
    if let Some(icon) = app.default_window_icon().cloned() {
        tray_builder = tray_builder.icon(icon);
    }

    tray_builder
        .on_menu_event(move |app, event| match event.id.as_ref() {
            // ── Show / restore window ──────────────────────────
            "show" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }

            // ── Quick Actions (native Rust, no PowerShell) ────

            // Clear DNS Cache: runs ipconfig /flushdns natively
            "clear_dns" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let output = std::process::Command::new("cmd")
                        .args(["/c", "ipconfig /flushdns"])
                        .output();
                    match output {
                        Ok(o) if o.status.success() => {
                            let _ = app.emit("notification", "DNS cache flushed successfully");
                        }
                        Ok(o) => {
                            let stderr = String::from_utf8_lossy(&o.stderr);
                            let _ = app.emit("notification", &format!("DNS flush failed: {}", stderr.trim()));
                        }
                        Err(e) => {
                            let _ = app.emit("notification", &format!("DNS flush failed: {e}"));
                        }
                    }
                });
            }

            // Clear Temp Files: uses native fix_cmds::clear_temp
            "clear_temp" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    match crate::fix_cmds::clear_temp() {
                        Ok(msg) => {
                            let _ = app.emit("notification", &format!("Temp cleanup: {msg}"));
                        }
                        Err(e) => {
                            let _ = app.emit("notification", &format!("Temp cleanup failed: {e}"));
                        }
                    }
                });
            }

            // Restart Print Spooler: native sc commands
            "restart_spooler" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let stop = std::process::Command::new("cmd")
                        .args(["/c", "net stop Spooler /y"])
                        .output();
                    match stop {
                        Ok(o) if o.status.success() => {
                            // Brief pause to let service stop
                            std::thread::sleep(std::time::Duration::from_millis(2000));
                            let start = std::process::Command::new("cmd")
                                .args(["/c", "net start Spooler"])
                                .output();
                            match start {
                                Ok(s) if s.status.success() => {
                                    let _ = app.emit("notification", "Print Spooler restarted successfully");
                                }
                                Ok(s) => {
                                    let stderr = String::from_utf8_lossy(&s.stderr);
                                    let _ = app.emit("notification", &format!("Spooler start failed: {}", stderr.trim()));
                                }
                                Err(e) => {
                                    let _ = app.emit("notification", &format!("Spooler start failed: {e}"));
                                }
                            }
                        }
                        Ok(o) => {
                            let stderr = String::from_utf8_lossy(&o.stderr);
                            let _ = app.emit("notification", &format!("Spooler stop failed: {}", stderr.trim()));
                        }
                        Err(e) => {
                            let _ = app.emit("notification", &format!("Spooler stop failed: {e}"));
                        }
                    }
                });
            }

            // Run Health Scan: navigates to Desktop Health page
            "health_scan" => {
                let _ = app.emit("ss:navigate", "/fix/desktop-health");
                let _ = app.emit("notification", "Health scan triggered from tray");
            }

            // Open Settings: navigates to Settings page
            "open_settings" => {
                let _ = app.emit("ss:navigate", "/settings");
                let _ = app.emit("notification", "Opening settings");
            }

            // ── About this PC: native sysinfo (no PowerShell) ────
            "about_pc" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    // Use sysinfo to gather PC info natively
                    let mut sys = System::new_all();

                    let computer_name = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "Unknown".to_string());

                    // OS info
                    let os_name = std::env::consts::OS;
                    let os_version = sysinfo::System::os_version().unwrap_or_else(|| "Unknown".to_string());
                    let kernel_version = sysinfo::System::kernel_version().unwrap_or_else(|| "Unknown".to_string());

                    // CPU info
                    let cpu_count = sys.cpus().len();
                    let cpu_name = sys.cpus().first()
                        .map(|c| c.brand().to_string())
                        .unwrap_or_else(|| "Unknown".to_string());

                    // RAM
                    let total_ram_gb = sys.total_memory() as f64 / 1024.0 / 1024.0 / 1024.0;

                    // Disk info via sysinfo
                    let disks = Disks::new_with_refreshed_list();
                    let disk_strs: Vec<String> = disks.iter().map(|d| {
                        let mount = d.mount_point().to_string_lossy();
                        let total_gb = d.total_space() as f64 / 1024.0 / 1024.0 / 1024.0;
                        let free_gb = d.available_space() as f64 / 1024.0 / 1024.0 / 1024.0;
                        format!("{mount} {free_gb:.1}/{total_gb:.1} GB")
                    }).collect();
                    let disk_info = if disk_strs.is_empty() {
                        "N/A".to_string()
                    } else {
                        disk_strs.join("; ")
                    };

                    let summary = format!(
                        "PC: {computer_name} | OS: {os_version} (kernel {kernel_version}) | CPU: {cpu_name} ({cpu_count} cores) | RAM: {total_ram_gb:.1} GB | Disks: {disk_info}"
                    );
                    let _ = app.emit("notification", &format!("About this PC: {summary}"));
                });
            }

            // ── About ShiroScout ─────────────────────────────────
            "about" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
                let _ = app.emit("notification", &format!("ShiroScout v{} — Modern Desktop Technician Tool", APP_VERSION));
            }

            // ── Quit ───────────────────────────────────────────
            "quit" => {
                app.exit(0);
            }

            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            // Left-click restores the window
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        })
        .build(app)?;

    Ok(())
}

/// Handle window close to minimize-to-tray instead of closing.
pub fn handle_window_event(window: &tauri::Window, event: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = event {
        let _ = window.hide();
        api.prevent_close();
    }
}