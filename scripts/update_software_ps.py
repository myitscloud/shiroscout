"""Update get_installed_software with the cleaner PS command provided by the user."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src-tauri\src\system.rs"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# New PS command — cleaner approach using dual-hive scan
new_ps_cmd = r'''let cmd = r#"
$64Path = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
$32Path = 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
$Apps = Get-ItemProperty -Path $64Path -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and $_.SystemComponent -ne 1 } | Select-Object DisplayName, DisplayVersion, Publisher, UninstallString, QuietUninstallString, @{Name='Is64Bit';Expression={$true}}
$Apps += Get-ItemProperty -Path $32Path -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and $_.SystemComponent -ne 1 } | Select-Object DisplayName, DisplayVersion, Publisher, UninstallString, QuietUninstallString, @{Name='Is64Bit';Expression={$false}}
$Apps | Sort-Object DisplayName | ConvertTo-Json -Compress
"#;'''

# Find the old PS script block (the entire `let cmd = r#" ... "#;` block)
old_start = c.find('pub async fn get_installed_software()')
old_end = c.find('let opts = PsOptions { target: None, timeout_secs: Some(30) };', old_start)

if old_start != -1 and old_end != -1:
    # Extract the portion before the old cmd block and after
    prefix = c[:old_start]
    suffix = c[old_end:]

    # Find the actual cmd block start
    cmd_marker = 'let cmd = r#"'
    cmd_start = c.find(cmd_marker, old_start)
    cmd_end = c.find('"#;', cmd_start) + 3

    if cmd_start != -1:
        c = c[:cmd_start] + new_ps_cmd + c[cmd_end:]
        print("[replace] PS script")

# Also update the struct to include the new fields
old_struct = '''pub struct InstalledSoftware {
    pub name: String,
    pub publisher: String,
    pub version: String,
    pub install_date: String,
    pub size_mb: f64,
}'''

new_struct = '''pub struct InstalledSoftware {
    pub name: String,
    pub publisher: String,
    pub version: String,
    pub install_date: String,
    pub size_mb: f64,
    #[serde(default)]
    pub uninstall_string: String,
    #[serde(default)]
    pub quiet_uninstall_string: String,
    #[serde(default)]
    pub is64bit: bool,
}'''

if old_struct in c:
    c = c.replace(old_struct, new_struct)
    print("[struct] updated")

# Update the serde deserialization to handle new field names
old_parse = '''#[derive(serde::Deserialize)]
    struct RawSoftware {
        name: String,
        publisher: String,
        version: String,
        install_date: String,
        size_mb: f64,
    }'''

new_parse = '''#[derive(serde::Deserialize)]
    struct RawSoftware {
        DisplayName: String,
        #[serde(default)]
        Publisher: String,
        #[serde(default)]
        DisplayVersion: String,
        #[serde(default)]
        install_date: String,
        #[serde(rename = "size_mb", default)]
        size_mb: f64,
        #[serde(default)]
        UninstallString: String,
        #[serde(default)]
        QuietUninstallString: String,
        #[serde(default)]
        Is64Bit: bool,
    }'''

# The old PS script doesn't have a RawSoftware struct. Let me update the mapping instead.
# Find the mapping code
old_map = '''sw.map((a) => ({
          name: a.name,
          version: a.version ?? "—",
          publisher: a.publisher ?? "—",
          installed: a.install_date ?? "—",
          size: a.size_mb ? `${a.size_mb} MB` : "—",
          type: "x64" as const,
          location: "",
        }))'''

# Actually the mapping is in the frontend TSX, not in Rust. Let me fix the Rust side parsing.
# Find where items are built from raw data
old_items = 'let mut items: Vec<InstalledSoftware> = serde_json::from_str(&json_str)'

new_items = '''let raw_items: Vec<serde_json::Value> = serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse software JSON: {e}"))?;
    let mut items: Vec<InstalledSoftware> = raw_items.iter().map(|v| InstalledSoftware {
        name: v.get("DisplayName").and_then(|n| n.as_str()).unwrap_or("").to_string(),
        publisher: v.get("Publisher").and_then(|p| p.as_str()).unwrap_or("Unknown").to_string(),
        version: v.get("DisplayVersion").and_then(|v| v.as_str()).unwrap_or("N/A").to_string(),
        install_date: v.get("InstallDate").and_then(|d| d.as_str()).unwrap_or("Unknown").to_string(),
        size_mb: v.get("size_mb").and_then(|s| s.as_f64()).unwrap_or(0.0),
        uninstall_string: v.get("UninstallString").and_then(|u| u.as_str()).unwrap_or("").to_string(),
        quiet_uninstall_string: v.get("QuietUninstallString").and_then(|q| q.as_str()).unwrap_or("").to_string(),
        is64bit: v.get("Is64Bit").and_then(|b| b.as_bool()).unwrap_or(false),
    }).collect();'''

if old_items in c:
    c = c.replace(old_items, new_items)
    print("[mapping] updated")

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("\nDone. Build with: cargo build")