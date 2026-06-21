// src-tauri/src/tray.rs
//
// System tray + minimize-to-tray support.
// Minimize-to-tray on close, right-click menu with quick actions.

use tauri::{
    AppHandle, Emitter, Manager, Runtime,
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    WindowEvent,
};

const APP_NAME: &str = "ShiroScout";

/// Build and register the system tray with a simple menu.
pub fn build_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let show = MenuItemBuilder::with_id("show", "Show ShiroScout").build(app)?;
    let sep = tauri::menu::PredefinedMenuItem::separator(app)?;
    let flush_dns = MenuItemBuilder::with_id("flush_dns", "Flush DNS").build(app)?;
    let sep2 = tauri::menu::PredefinedMenuItem::separator(app)?;
    let quit = MenuItemBuilder::with_id("quit", "Quit").build(app)?;

    let menu = MenuBuilder::new(app)
        .item(&show)
        .item(&sep)
        .item(&flush_dns)
        .item(&sep2)
        .item(&quit)
        .build()?;

    let _tray = TrayIconBuilder::new()
        .icon_as_template(false)
        .tooltip(APP_NAME)
        .menu(&menu)
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "show" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            "flush_dns" => {
                let app_clone = app.clone();
                tauri::async_runtime::spawn(async move {
                    let opts = crate::PsOptions { target: None, timeout_secs: Some(10) };
                    let _ = crate::ps::run_ps("Clear-DnsClientCache -EA Stop", opts).await;
                    let _ = app_clone.emit("notification", "DNS cache flushed");
                });
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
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