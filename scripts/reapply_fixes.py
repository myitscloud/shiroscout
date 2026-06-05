"""Re-apply the clear_prefetch fix to system.rs after git checkout restored it."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src-tauri\src\system.rs"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# Re-apply clear_prefetch fix
c = c.replace(
    '"clear_prefetch" => "Remove-Item $env:WINDIR\\\\Prefetch\\\\* -Force -ErrorAction SilentlyContinue",',
    '"clear_prefetch" => "Remove-Item $env:WINDIR\\\\Prefetch\\\\* -Recurse -Force -Confirm:`$false -ErrorAction SilentlyContinue",'
)
print("[fix] clear_prefetch -Confirm:$false")

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("Done.")