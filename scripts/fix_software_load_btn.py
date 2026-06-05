"""Replace auto-load useEffect with a manual Load Software List button."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\software\software.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# 1. Replace the useEffect auto-load with a callback and a button
# Find and remove the useEffect block
old_use_effect = """  useEffect(() => {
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
      } catch {
        addLog("log-err", "[SW] Failed to load installed software. Is the Rust backend rebuilt?");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);"""

new_load_func = """  const loadSoftware = useCallback(async () => {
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
  }, [addLog]);"""

if old_use_effect in c:
    c = c.replace(old_use_effect, new_load_func)
    print("[fix] useEffect replaced with useCallback loadSoftware")

# 2. Find the "Refresh" button in the page header and add a "Load Software List" button next to it
# The header has a "Refresh" button. Add a load button.
old_refresh = 'Refresh'
new_refresh_btn = """Refresh
        </button>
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
          }}
        >
          <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          Load Software List"""

# Actually the refresh button is inline. Let me find the exact pattern.
# The refresh button is right after the page header text. Let me find it by the "Refresh" text.
if 'Refresh' in c:
    # Find the closing </button> after Refresh and insert the new button after it
    refresh_idx = c.find('Refresh</button>')
    if refresh_idx != -1:
        # Find the end of that button
        insert_point = c.find('</button>', refresh_idx) + len('</button>')
        load_btn_html = """\n        <button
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
        </button>"""
        c = c[:insert_point] + load_btn_html + c[insert_point:]
        print("[ui] added Load Software List button")

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("\nDone. Restart dev server (cache clear) and click Load Software List.")