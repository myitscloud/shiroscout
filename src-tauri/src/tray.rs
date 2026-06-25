// src-tauri/src/tray.rs
//
// System tray + minimize-to-tray support.
// Right-click menu with quick actions, left-click restores window.
// Minimize-to-tray on close instead of exiting.
//
// Tray emits "notification" events that the frontend listens for
// via @tauri-apps/api/event listen() — displayed as toast messages.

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
    let network_info = MenuItemBuilder::with_id("network_info", "Network Info").build(app)?;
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
        .item(&network_info)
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

            // ── Quick Actions ──────────────────────────────────

            // Clear DNS Cache: runs Clear-DnsClientCache via PS
            "clear_dns" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let opts = crate::PsOptions {
                        target: None,
                        timeout_secs: Some(10),
                    };
                    match crate::ps::run_ps("Clear-DnsClientCache -EA Stop", opts).await {
                        Ok(_) => {
                            let _ = app.emit("notification", "DNS cache flushed successfully");
                        }
                        Err(e) => {
                            let _ = app.emit("notification", &format!("DNS flush failed: {}", e.message));
                        }
                    }
                });
            }

            // Clear Temp Files: triggers cleanup via PS
            "clear_temp" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let opts = crate::PsOptions {
                        target: None,
                        timeout_secs: Some(30),
                    };
                    let cmd = r#"
                        $ErrorActionPreference = 'Stop'
                        $paths = @(
                            "$env:TEMP\*",
                            "$env:WINDIR\Temp\*",
                            "$env:WINDIR\Prefetch\*"
                        )
                        foreach ($p in $paths) {
                            if (Test-Path $p) { Remove-Item $p -Recurse -Force -EA SilentlyContinue }
                        }
                        Write-Output "Temp cleanup complete"
                    "#;
                    match crate::ps::run_ps(cmd, opts).await {
                        Ok(_) => {
                            let _ = app.emit("notification", "Temp file cleanup triggered from tray");
                        }
                        Err(e) => {
                            let _ = app.emit("notification", &format!("Temp cleanup failed: {}", e.message));
                        }
                    }
                });
            }

            // Restart Print Spooler: stops, waits, starts
            "restart_spooler" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let opts = crate::PsOptions {
                        target: None,
                        timeout_secs: Some(20),
                    };
                    let cmd = r#"
                        $ErrorActionPreference = 'Stop'
                        Restart-Service -Name Spooler -Force
                        Write-Output "Print Spooler restarted"
                    "#;
                    match crate::ps::run_ps(cmd, opts).await {
                        Ok(_) => {
                            let _ = app.emit("notification", "Print Spooler restart triggered from tray");
                        }
                        Err(e) => {
                            let _ = app.emit("notification", &format!("Spooler restart failed: {}", e.message));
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

            // ── Network Info: shows system info as tray notifications ──
            "network_info" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let opts = crate::PsOptions {
                        target: None,
                        timeout_secs: Some(10),
                    };
                    let cmd = r#"
                        $ErrorActionPreference = 'Stop'
                        $os = Get-CimInstance Win32_OperatingSystem
                        $cs = Get-CimInstance Win32_ComputerSystem
                        $net = Get-CimInstance Win32_NetworkAdapterConfiguration |
                            Where-Object { $_.IPEnabled -eq $true -and $_.DefaultIPGateway -ne $null } |
                            Select-Object -First 1
                        $dns = if ($net.DNSServerSearchOrder) { $net.DNSServerSearchOrder -join ', ' } else { 'N/A' }
                        $disk = Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' |
                            Select-Object DeviceID, @{N='SizeGB';E={[math]::Round($_.Size/1GB,1)}}, @{N='FreeGB';E={[math]::Round($_.FreeSpace/1GB,1)}}
                        $diskStr = ($disk | ForEach-Object { "$($_.DeviceID): $($_.FreeGB)/$($_.SizeGB) GB" }) -join ' | '
                        $line1 = "PC: $($cs.Name)  |  OS: $($os.Caption)"
                        $line2 = "IP: $(if($net.IPAddress){$net.IPAddress[0]}else{'N/A'})  |  DNS: $dns"
                        $line3 = "Gateway: $(if($net.DefaultIPGateway){$net.DefaultIPGateway[0]}else{'N/A'})  |  MAC: $(if($net.MacAddress){$net.MacAddress}else{'N/A'})"
                        $line4 = "RAM: $([math]::Round($cs.TotalPhysicalMemory/1GB,1)) GB  |  Disks: $diskStr"
                        "$line1`n$line2`n$line3`n$line4"
                    "#;
                    match crate::ps::run_ps(cmd, opts).await {
                        Ok(r) if r.success => {
                            let _ = app.emit("notification", &format!("{}", r.stdout.trim()));
                        }
                        _ => {
                            let _ = app.emit("notification", "Network Info: <unavailable>");
                        }
                    }
                });
            }

            // ── About this PC: emits PC hardware summary ─────────
            "about_pc" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let opts = crate::PsOptions {
                        target: None,
                        timeout_secs: Some(10),
                    };
                    let cmd = r#"
                        $ErrorActionPreference = 'Stop'
                        $os = Get-CimInstance Win32_OperatingSystem
                        $cs = Get-CimInstance Win32_ComputerSystem
                        $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
                        $ram = [math]::Round($cs.TotalPhysicalMemory / 1GB, 1)
                        $disk = Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Select-Object DeviceID, @{N='SizeGB';E={[math]::Round($_.Size/1GB,1)}}, @{N='FreeGB';E={[math]::Round($_.FreeSpace/1GB,1)}}
                        $diskStr = ($disk | ForEach-Object { "$($_.DeviceID) $($_.FreeGB)/$($_.SizeGB) GB" }) -join '; '
                        "PC: $($cs.Name) | OS: $($os.Caption) $($os.Version) | CPU: $(if($cpu){$cpu.Name}else{'N/A'}) | RAM: ${ram}GB | Disks: $diskStr"
                    "#;
                    match crate::ps::run_ps(cmd, opts).await {
                        Ok(r) if r.success => {
                            let _ = app.emit("notification", &format!("About this PC: {}", r.stdout.trim()));
                        }
                        _ => {
                            let _ = app.emit("notification", "About this PC: <unavailable>");
                        }
                    }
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