"""Fix software.tsx mapping to match new Rust struct field names."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\software\software.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# Fix 1: Update the type mapping from installer_type to is64bit
current = '            type: a.installer_type || "x64" as any, uninstallString: a.uninstall_string, quietUninstallString: a.quiet_uninstall_string, installerType: a.installer_type,'
replacement = '            type: a.is64bit ? "x64" : "x86", uninstallString: a.uninstall_string, quietUninstallString: a.quiet_uninstall_string,'
if current in c:
    c = c.replace(current, replacement)
    print("[fix] type mapping: installer_type → is64bit")

# Fix 2: Add is64bit to the SoftwareEntry interface
old_iface = '  type: "x64" | "x86" | "MSI" | "MSIX";'
new_iface = '  is64bit?: boolean; type: "x64" | "x86" | "MSI" | "MSIX";'
if old_iface in c:
    c = c.replace(old_iface, new_iface)
    print("[fix] interface: added is64bit")

# Fix 3: Update tauri-commands.ts InstalledSoftware interface too
path2 = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\lib\tauri-commands.ts"
with open(path2, "r", encoding="utf-8") as f:
    d = f.read()

old_ts_iface = 'export interface InstalledSoftware { name: string; publisher: string; version: string; install_date: string; size_mb: number; uninstall_string: string; quiet_uninstall_string: string; installer_type: string; }'
new_ts_iface = 'export interface InstalledSoftware { name: string; publisher: string; version: string; install_date: string; size_mb: number; uninstall_string: string; quiet_uninstall_string: string; is64bit: boolean; }'
if old_ts_iface in d:
    d = d.replace(old_ts_iface, new_ts_iface)
    print("[fix] tauri-commands.ts: installer_type → is64bit")
    with open(path2, "w", encoding="utf-8", newline="\n") as f:
        f.write(d)

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("\nDone. Restart npm run tauri dev to test.")