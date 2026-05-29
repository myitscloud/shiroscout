import { useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { runPs, getInstalledSoftware } from "@/lib/tauri-commands";

interface SoftwareEntry {
  installed: string;
  location: string;
  name: string;
  publisher: string;
  size: string;
  type: "x64" | "x86" | "MSI" | "MSIX";
  version: string;
}

const SOFTWARE: SoftwareEntry[] = [
  {
    name: "Google Chrome",
    version: "124.0.6367.207",
    publisher: "Google LLC",
    installed: "2024-03-12",
    size: "312 MB",
    type: "x64",
    location: "C:\\Program Files\\Google\\Chrome",
  },
  {
    name: "Microsoft 365 Apps",
    version: "16.0.17328.20142",
    publisher: "Microsoft Corporation",
    installed: "2023-11-01",
    size: "4.2 GB",
    type: "x64",
    location: "C:\\Program Files\\Microsoft Office",
  },
  {
    name: "Microsoft Teams",
    version: "24073.2601.2769",
    publisher: "Microsoft Corporation",
    installed: "2024-04-18",
    size: "580 MB",
    type: "x64",
    location: "C:\\Users\\jsmith\\AppData\\Local\\Microsoft\\Teams",
  },
  {
    name: "Microsoft Visual C++ 2022",
    version: "14.38.33130.0",
    publisher: "Microsoft Corporation",
    installed: "2023-08-14",
    size: "24 MB",
    type: "x64",
    location: "C:\\Program Files\\Microsoft Visual C++",
  },
  {
    name: "Visual Studio Code",
    version: "1.89.1",
    publisher: "Microsoft Corporation",
    installed: "2024-05-01",
    size: "380 MB",
    type: "x64",
    location: "C:\\Users\\jsmith\\AppData\\Local\\Programs\\Microsoft VS Code",
  },
  {
    name: "7-Zip 23.01",
    version: "23.01",
    publisher: "Igor Pavlov",
    installed: "2024-01-08",
    size: "5 MB",
    type: "x64",
    location: "C:\\Program Files\\7-Zip",
  },
  {
    name: "Adobe Acrobat DC",
    version: "24.002.20687",
    publisher: "Adobe Inc.",
    installed: "2024-04-02",
    size: "890 MB",
    type: "x64",
    location: "C:\\Program Files\\Adobe\\Acrobat DC",
  },
  {
    name: "Zoom",
    version: "6.0.11.35001",
    publisher: "Zoom Video Comm.",
    installed: "2024-04-18",
    size: "220 MB",
    type: "x64",
    location: "C:\\Users\\jsmith\\AppData\\Roaming\\Zoom",
  },
  {
    name: "VLC media player",
    version: "3.0.21",
    publisher: "VideoLAN",
    installed: "2023-12-15",
    size: "98 MB",
    type: "x64",
    location: "C:\\Program Files\\VideoLAN\\VLC",
  },
  {
    name: "Notepad++",
    version: "8.6.5",
    publisher: "Notepad++ Team",
    installed: "2024-02-10",
    size: "12 MB",
    type: "x64",
    location: "C:\\Program Files\\Notepad++",
  },
  {
    name: "Python 3.12.3",
    version: "3.12.3150.0",
    publisher: "Python Software Found.",
    installed: "2024-03-20",
    size: "45 MB",
    type: "x64",
    location: "C:\\Program Files\\Python312",
  },
  {
    name: "Git",
    version: "2.44.0",
    publisher: "The Git Development",
    installed: "2024-01-22",
    size: "310 MB",
    type: "x64",
    location: "C:\\Program Files\\Git",
  },
  {
    name: "Node.js",
    version: "20.12.2",
    publisher: "Node.js Foundation",
    installed: "2024-04-10",
    size: "78 MB",
    type: "x64",
    location: "C:\\Program Files\\nodejs",
  },
  {
    name: "WinSCP",
    version: "6.3.3.14365",
    publisher: "Martin Prikryl",
    installed: "2024-02-28",
    size: "42 MB",
    type: "x86",
    location: "C:\\Program Files (x86)\\WinSCP",
  },
  {
    name: "PuTTY",
    version: "0.81",
    publisher: "Simon Tatham",
    installed: "2024-01-05",
    size: "4 MB",
    type: "x86",
    location: "C:\\Program Files (x86)\\PuTTY",
  },
  {
    name: "Slack",
    version: "4.38.125",
    publisher: "Slack Technologies",
    installed: "2024-03-30",
    size: "490 MB",
    type: "MSIX",
    location: "C:\\Users\\jsmith\\AppData\\Local\\slack",
  },
  {
    name: "Spotify",
    version: "1.2.30.1135",
    publisher: "Spotify AB",
    installed: "2024-04-05",
    size: "220 MB",
    type: "MSIX",
    location: "C:\\Users\\jsmith\\AppData\\Roaming\\Spotify",
  },
  {
    name: "PowerShell 7.4.2",
    version: "7.4.2.0",
    publisher: "Microsoft Corporation",
    installed: "2024-04-16",
    size: "175 MB",
    type: "MSI",
    location: "C:\\Program Files\\PowerShell\\7",
  },
  {
    name: "Malwarebytes",
    version: "4.6.8.311",
    publisher: "Malwarebytes Inc.",
    installed: "2024-02-14",
    size: "350 MB",
    type: "x64",
    location: "C:\\Program Files\\Malwarebytes",
  },
  {
    name: "OneDrive",
    version: "24.080.0421.0003",
    publisher: "Microsoft Corporation",
    installed: "2024-04-21",
    size: "145 MB",
    type: "x64",
    location: "C:\\Users\\jsmith\\AppData\\Local\\Microsoft\\OneDrive",
  },
];

type SortKey = "name" | "publisher" | "installed" | "size";
type SortDir = "asc" | "desc";

const LOAD_SW_PS = `
$paths = @(
  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\Wow6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)
Get-ItemProperty $paths -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -and $_.DisplayName.Trim() } |
  Select-Object DisplayName,DisplayVersion,Publisher,InstallDate,@{n='SizeMB';e={[math]::Round($_.EstimatedSize/1024)}} |
  Sort-Object DisplayName |
  ConvertTo-Json -Compress
`.trim();

export default function Software() {
  const { addLog } = useEnvironment();
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [uninstalling, setUninstalling] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [apps, setApps] = useState<SoftwareEntry[]>(SOFTWARE);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const r = await runPs(LOAD_SW_PS, undefined, 30);
        if (!(r.success && r.stdout)) {
          return;
        }
        const raw = JSON.parse(r.stdout.trim());
        const arr: Array<{
          DisplayName: string;
          DisplayVersion: string | null;
          Publisher: string | null;
          InstallDate: string | null;
          SizeMB: number | null;
        }> = Array.isArray(raw) ? raw : [raw];
        setApps(
          arr.map((a) => ({
            name: a.DisplayName,
            version: a.DisplayVersion ?? "—",
            publisher: a.Publisher ?? "—",
            installed: a.InstallDate
              ? `${a.InstallDate.slice(0, 4)}-${a.InstallDate.slice(4, 6)}-${a.InstallDate.slice(6, 8)}`
              : "—",
            size: a.SizeMB ? `${a.SizeMB} MB` : "—",
            type: "x64" as const,
            location: "",
          }))
        );
      } catch {
        /* keep mock */
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const list = apps
      .filter((s) => !removed.has(s.name))
      .filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.publisher.toLowerCase().includes(q) ||
          s.version.toLowerCase().includes(q)
      );

    list.sort((a, b) => {
      const av = a[sortKey],
        bv = b[sortKey];
      const cmp = av.localeCompare(bv);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [search, sortKey, sortDir, removed]);

  async function handleUninstall(app: SoftwareEntry) {
    setUninstalling(app.name);
    addLog("log-warn", `[SW] Uninstalling: ${app.name} ${app.version}…`);
    try {
      const result = await runPs(
        `Get-Package -Name "${app.name}" -ErrorAction Stop | Uninstall-Package -Force -ErrorAction Stop`,
        undefined,
        120
      );
      if (!result.success) {
        throw new Error(result.stderr?.split("\n")[0] || "Uninstall failed");
      }
      setRemoved((prev) => new Set([...prev, app.name]));
      addLog("log-ok", `[OK] ${app.name} uninstalled successfully`);
    } catch (err) {
      addLog(
        "log-err",
        `[ERR] Uninstall failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setUninstalling(null);
    }
  }

  function TypeBadge({ type }: { type: SoftwareEntry["type"] }) {
    const colorMap = {
      x64: ss.accentBlue,
      x86: ss.badgePurple,
      MSI: ss.badgeWarn,
      MSIX: ss.ledGreen,
    };
    return (
      <span
        style={{
          fontSize: 9,
          padding: "1px 5px",
          borderRadius: 8,
          fontFamily: ss.fontMono,
          fontWeight: 600,
          background: ss.bgRaised,
          color: colorMap[type],
          border: `1px solid ${ss.border}`,
        }}
      >
        {type}
      </span>
    );
  }

  function SortHeader({
    label,
    k,
    width,
  }: {
    label: string;
    k: SortKey;
    width?: number;
  }) {
    const active = sortKey === k;
    return (
      <th
        onClick={() => toggleSort(k)}
        style={{
          padding: "7px 10px",
          textAlign: "left",
          fontSize: 10,
          fontWeight: 600,
          color: active ? ss.accentBlue : ss.textMuted,
          textTransform: "uppercase",
          letterSpacing: ".06em",
          borderBottom: `1px solid ${ss.border}`,
          cursor: "pointer",
          userSelect: "none",
          background: ss.bgRaised,
          whiteSpace: "nowrap",
          width,
        }}
      >
        {label} {active ? (sortDir === "asc" ? "↑" : "↓") : ""}
      </th>
    );
  }

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            <svg
              fill="none"
              height="18"
              stroke={ss.accentBlue}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="18"
            >
              <rect height="7" rx="1" width="7" x="3" y="3" />
              <rect height="7" rx="1" width="7" x="14" y="3" />
              <rect height="7" rx="1" width="7" x="3" y="14" />
              <path d="M17.5 14.5l3 3-3 3M14 17.5h3" />
            </svg>
            Installed Software
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            {loading
              ? "Loading installed software…"
              : `${filtered.length} applications installed · click column headers to sort`}
          </div>
        </div>

        {/* Search */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "0 10px",
            height: 32,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke={ss.textMuted}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="12"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <input
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, publisher, version…"
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontUI,
              fontSize: 11,
              color: ss.textPrimary,
              width: 220,
            }}
            value={search}
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              style={{
                background: "none",
                border: "none",
                color: ss.textMuted,
                cursor: "pointer",
                fontSize: 14,
              }}
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <SortHeader k="name" label="Name" />
              <th
                style={{
                  padding: "7px 10px",
                  textAlign: "left",
                  fontSize: 10,
                  fontWeight: 600,
                  color: ss.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: ".06em",
                  borderBottom: `1px solid ${ss.border}`,
                  background: ss.bgRaised,
                }}
              >
                Version
              </th>
              <SortHeader k="publisher" label="Publisher" />
              <SortHeader k="installed" label="Installed" />
              <SortHeader k="size" label="Size" />
              <th
                style={{
                  padding: "7px 10px",
                  textAlign: "left",
                  fontSize: 10,
                  fontWeight: 600,
                  color: ss.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: ".06em",
                  borderBottom: `1px solid ${ss.border}`,
                  background: ss.bgRaised,
                }}
              >
                Type
              </th>
              <th
                style={{
                  padding: "7px 10px",
                  textAlign: "center",
                  fontSize: 10,
                  fontWeight: 600,
                  color: ss.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: ".06em",
                  borderBottom: `1px solid ${ss.border}`,
                  background: ss.bgRaised,
                  width: 90,
                }}
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((app) => (
              <tr
                key={app.name}
                style={{
                  opacity: uninstalling === app.name ? 0.5 : 1,
                  transition: "opacity .2s",
                }}
              >
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: ss.textPrimary,
                      fontWeight: 500,
                    }}
                  >
                    {app.name}
                  </div>
                  <div
                    style={{
                      fontSize: 9,
                      color: ss.textMuted,
                      marginTop: 1,
                      fontFamily: ss.fontMono,
                      maxWidth: 240,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {app.location}
                  </div>
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                  }}
                >
                  <span
                    style={{
                      fontFamily: ss.fontMono,
                      fontSize: 11,
                      color: ss.textSecondary,
                    }}
                  >
                    {app.version}
                  </span>
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                  }}
                >
                  <span style={{ fontSize: 11, color: ss.textSecondary }}>
                    {app.publisher}
                  </span>
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                  }}
                >
                  <span
                    style={{
                      fontFamily: ss.fontMono,
                      fontSize: 10,
                      color: ss.textMuted,
                    }}
                  >
                    {app.installed}
                  </span>
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                  }}
                >
                  <span
                    style={{
                      fontFamily: ss.fontMono,
                      fontSize: 10,
                      color: ss.textMuted,
                    }}
                  >
                    {app.size}
                  </span>
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                  }}
                >
                  <TypeBadge type={app.type} />
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                    textAlign: "center",
                  }}
                >
                  <button
                    disabled={uninstalling === app.name}
                    onClick={() => handleUninstall(app)}
                    onMouseEnter={(e) => {
                      const b = e.currentTarget;
                      b.style.background = ss.badgeErrBg;
                      b.style.color = ss.badgeErr;
                      b.style.borderColor = "rgba(248,81,73,.4)";
                    }}
                    onMouseLeave={(e) => {
                      const b = e.currentTarget;
                      b.style.background = "none";
                      b.style.color = ss.textMuted;
                      b.style.borderColor = ss.border;
                    }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "3px 8px",
                      borderRadius: 5,
                      background: "none",
                      border: `1px solid ${ss.border}`,
                      color: ss.textMuted,
                      fontSize: 10,
                      cursor: uninstalling === app.name ? "wait" : "pointer",
                      fontFamily: ss.fontUI,
                      transition: "all .12s",
                    }}
                  >
                    {uninstalling === app.name ? (
                      <svg
                        fill="none"
                        height="9"
                        stroke={ss.accentBlue}
                        strokeWidth="2.5"
                        style={{ animation: "ss-spin .8s linear infinite" }}
                        viewBox="0 0 24 24"
                        width="9"
                      >
                        <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                        <polyline points="21 3 21 9 15 9" />
                      </svg>
                    ) : (
                      <svg
                        fill="none"
                        height="9"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        width="9"
                      >
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
                      </svg>
                    )}
                    Uninstall
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* PS hint */}
      <div
        style={{
          marginTop: 10,
          padding: "7px 12px",
          background: "#090c10",
          border: "1px solid #1f2937",
          borderRadius: 6,
          fontFamily: ss.fontMono,
          fontSize: 10,
          color: "#6e7681",
        }}
      >
        <span style={{ color: ss.accentBlue }}>PS&gt; </span>
        <span style={{ color: ss.badgeOk }}>
          Get-Package | Select Name,Version,Source,ProviderName | Sort-Object
          Name | Format-Table -AutoSize
        </span>
      </div>
    </div>
  );
}
