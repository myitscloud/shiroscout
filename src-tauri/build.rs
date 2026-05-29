fn main() {
    // Embed the UAC manifest (requireAdministrator) into the executable.
    // This triggers a single UAC elevation prompt when the user launches
    // ShiroScout — after that, every PowerShell command runs elevated.
    if std::env::var("CARGO_CFG_TARGET_OS").unwrap_or_default() == "windows" {
        let mut res = winresource::WindowsResource::new();
        res.set_manifest_file("ShiroScout.exe.manifest");
        res.set_icon("icons/icon.ico");
        if let Err(e) = res.compile() {
            eprintln!("Warning: Failed to embed Windows resource: {e}");
        }
    }
    tauri_build::build()
}