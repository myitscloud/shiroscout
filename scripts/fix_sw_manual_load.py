"""Replace useEffect auto-load with manual loadSoftware callback + button."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\software\software.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# 1. Replace useEffect with useCallback
old_effect = '''  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const sw = await getInstalledSoftware();
        setApps(
          sw.map((a) => ({
            name: a.name,
            version: a.version ?? "—",
            publisher: a.publisher ?? "—",
            installed: a.install_date ?? "—",
            size: a.size_mb ? `${a.size_mb} MB` : "—",
            type: a.is64bit ? "x64" : "x86", uninstallString: a.uninstall_string, quietUninstallString: a.quiet_uninstall_string,
            location: "",
          }))
        );
      } catch (err) {
        console.error("[SW] load failed:", err);
        addLog("log-err", `[SW] Failed to load: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);'''

new_effect = '''  const loadSoftware = useCallback(async () => {
    setLoading(true);
    try {
      const sw = await getInstalledSoftware();
      setApps(
        sw.map((a) => ({
          name: a.name,
          version: a.version ?? "—",
          publisher: a.publisher ?? "—",
          installed: a.install_date ?? "—",
          size: a.size_mb ? `${a.size_mb} MB` : "—",
          type: a.is64bit ? "x64" : "x86", uninstallString: a.uninstall_string, quietUninstallString: a.quiet_uninstall_string,
          location: "",
        }))
      );
      addLog("log-ok", `[SW] Loaded ${sw.length} installed programs`);
    } catch (err) {
      console.error("[SW] load failed:", err);
      addLog("log-err", `[SW] Failed to load: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);'''

if old_effect in c:
    c = c.replace(old_effect, new_effect)
    print("[fix] useEffect → useCallback loadSoftware")
else:
    print("[WARN] useEffect pattern not found — file may have changed")

# 2. Add "Load Software List" button next to Refresh
# Find the closing </button> after the word "Refresh"
if 'Refresh' in c:
    idx = c.find('Refresh')
    close_btn = c.find('</button>', idx)
    if close_btn != -1:
        insert = close_btn + len('</button>')
        btn_html = '''
        <button
          onClick={loadSoftware}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "6px 12px",
            borderRadius: 6,
            background: ss.accentBlueBg,
            border: `1px solid ${ss.accentBlueBorder}`,
            color: ss.accentBlue,
            fontSize: 11,
            cursor: "pointer",
            fontFamily: ss.fontUI,
            marginLeft: 8,
          }}
        >
          <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          Load Software List
        </button>'''
        c = c[:insert] + btn_html + c[insert:]
        print("[ui] Load Software List button added")

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("Done. Restart dev server and click Load Software List.")