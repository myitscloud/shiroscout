"""Add console.error to software.tsx catch block for debugging."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\software\software.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# Replace catch block with debug logging
old_catch = '      } catch {\n        addLog("log-err", "[SW] Failed to load installed software. Is the Rust backend rebuilt?");'
new_catch = '      } catch (err) {\n        console.error("[SW] load failed:", err);\n        addLog("log-err", `[SW] Failed to load: ${err instanceof Error ? err.message : String(err)}`);'
c = c.replace(old_catch, new_catch)
print("[catch] added console.error and error detail logging")

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("Done. Refresh the app and check browser DevTools console (F12) for the error.")