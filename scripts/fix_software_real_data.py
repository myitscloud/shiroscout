"""Remove mock data fallback from software.tsx — always load real data."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\software\software.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# 1. Change initial state from SOFTWARE (mock) to empty array
c = c.replace(
    'const [apps, setApps] = useState<SoftwareEntry[]>(SOFTWARE);',
    'const [apps, setApps] = useState<SoftwareEntry[]>([]);'
)
print("[state]  empty initial state")

# 2. Add addLog import reference and improve error handling in load()
old_catch = '      } catch {\n        /* keep mock */'
new_catch = '      } catch {\n        addLog("log-err", "[SW] Failed to load installed software. Is the Rust backend rebuilt?");'
c = c.replace(old_catch, new_catch)
print("[catch]  error logging")

# 3. Show "No software loaded" when backend returns empty
old_empty = "            {filtered.length === 0 ? ("
new_empty = "            {loading ? (\n              <tr><td colSpan={7} style={{ padding: \"24px\", textAlign: \"center\", color: ss.textMuted, fontSize: 12 }}>Loading installed software\u2026</td></tr>\n            ) : filtered.length === 0 ? ("
if old_empty in c:
    c = c.replace(old_empty, new_empty)
    print("[ui]     loading state")
else:
    # Try alternate pattern
    if 'filtered.length === 0' in c:
        c = c.replace(
            '{filtered.length === 0 ? (',
            '{loading ? (\n              <tr><td colSpan={7} style={{ padding: "24px", textAlign: "center", color: ss.textMuted, fontSize: 12 }}>Loading installed software\u2026</td></tr>\n            ) : filtered.length === 0 ? ('
        )
        print("[ui-alt] loading state")

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("\nDone. Software page now shows real data or loading state.")