import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { exportToCsv, exportToJson } from "@/lib/export-utils";
import { useConfirm } from "@/components/common/ConfirmDialog";
import {
  getProcesses,
  killProcess as killProcessBackend,
} from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
interface ProcessEntry {
  cpu: number; // percent
  name: string;
  path: string;
  pid: number;
  ramMB: number;
  status: "Running" | "Suspended";
  user: string;
}

// ─── Sample process data ──────────────────────────────────────
const INITIAL_PROCESSES: ProcessEntry[] = [
  {
    pid: 4,
    name: "System",
    cpu: 0.1,
    ramMB: 0.1,
    status: "Running",
    user: "SYSTEM",
    path: "",
  },
  {
    pid: 988,
    name: "svchost.exe",
    cpu: 0.4,
    ramMB: 22,
    status: "Running",
    user: "SYSTEM",
    path: "C:\\Windows\\System32\\svchost.exe",
  },
  {
    pid: 1044,
    name: "svchost.exe",
    cpu: 0.8,
    ramMB: 48,
    status: "Running",
    user: "NETWORK SERVICE",
    path: "C:\\Windows\\System32\\svchost.exe",
  },
  {
    pid: 1156,
    name: "svchost.exe",
    cpu: 0.2,
    ramMB: 18,
    status: "Running",
    user: "LOCAL SERVICE",
    path: "C:\\Windows\\System32\\svchost.exe",
  },
  {
    pid: 1204,
    name: "WmiPrvSE.exe",
    cpu: 0.3,
    ramMB: 34,
    status: "Running",
    user: "SYSTEM",
    path: "C:\\Windows\\System32\\wbem\\WmiPrvSE.exe",
  },
  {
    pid: 1388,
    name: "lsass.exe",
    cpu: 0.2,
    ramMB: 22,
    status: "Running",
    user: "SYSTEM",
    path: "C:\\Windows\\System32\\lsass.exe",
  },
  {
    pid: 1480,
    name: "MpDefenderCoreService.exe",
    cpu: 1.2,
    ramMB: 58,
    status: "Running",
    user: "SYSTEM",
    path: "C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\MpDefenderCoreService.exe",
  },
  {
    pid: 1720,
    name: "MsMpEng.exe",
    cpu: 6.7,
    ramMB: 210,
    status: "Running",
    user: "SYSTEM",
    path: "C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\MsMpEng.exe",
  },
  {
    pid: 2204,
    name: "explorer.exe",
    cpu: 0.8,
    ramMB: 88,
    status: "Running",
    user: "jsmith",
    path: "C:\\Windows\\explorer.exe",
  },
  {
    pid: 3712,
    name: "chrome.exe",
    cpu: 8.2,
    ramMB: 512,
    status: "Running",
    user: "jsmith",
    path: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  },
  {
    pid: 3800,
    name: "chrome.exe",
    cpu: 2.1,
    ramMB: 148,
    status: "Running",
    user: "jsmith",
    path: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  },
  {
    pid: 3900,
    name: "chrome.exe",
    cpu: 0.4,
    ramMB: 96,
    status: "Running",
    user: "jsmith",
    path: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  },
  {
    pid: 4200,
    name: "OUTLOOK.EXE",
    cpu: 1.2,
    ramMB: 320,
    status: "Running",
    user: "jsmith",
    path: "C:\\Program Files\\Microsoft Office\\root\\Office16\\OUTLOOK.EXE",
  },
  {
    pid: 4400,
    name: "Teams.exe",
    cpu: 3.4,
    ramMB: 415,
    status: "Running",
    user: "jsmith",
    path: "C:\\Users\\jsmith\\AppData\\Local\\Microsoft\\Teams\\current\\Teams.exe",
  },
  {
    pid: 4600,
    name: "OneDrive.exe",
    cpu: 1.2,
    ramMB: 145,
    status: "Running",
    user: "jsmith",
    path: "C:\\Users\\jsmith\\AppData\\Local\\Microsoft\\OneDrive\\OneDrive.exe",
  },
  {
    pid: 4821,
    name: "Code.exe",
    cpu: 4.1,
    ramMB: 380,
    status: "Running",
    user: "jsmith",
    path: "C:\\Users\\jsmith\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe",
  },
  {
    pid: 5104,
    name: "wuauclt.exe",
    cpu: 14.3,
    ramMB: 92,
    status: "Running",
    user: "SYSTEM",
    path: "C:\\Windows\\System32\\wuauclt.exe",
  },
  {
    pid: 5200,
    name: "SearchIndexer.exe",
    cpu: 2.4,
    ramMB: 66,
    status: "Running",
    user: "SYSTEM",
    path: "C:\\Windows\\system32\\SearchIndexer.exe",
  },
  {
    pid: 5600,
    name: "Spotify.exe",
    cpu: 0.8,
    ramMB: 220,
    status: "Suspended",
    user: "jsmith",
    path: "C:\\Users\\jsmith\\AppData\\Roaming\\Spotify\\Spotify.exe",
  },
  {
    pid: 6320,
    name: "OneDrive.exe",
    cpu: 0.1,
    ramMB: 45,
    status: "Running",
    user: "jsmith",
    path: "C:\\Users\\jsmith\\AppData\\Local\\Microsoft\\OneDrive\\OneDrive.exe",
  },
];

type SortKey = "name" | "cpu" | "ramMB" | "pid";
type SortDir = "asc" | "desc";

// ─── CPU usage bar ────────────────────────────────────────────
function CpuBar({ value }: { value: number }) {
  const color =
    value > 20 ? ss.ledRed : value > 5 ? ss.ledYellow : ss.accentBlue;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div
        style={{
          width: 60,
          height: 4,
          background: ss.bgActive,
          borderRadius: 2,
          overflow: "hidden",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${Math.min(value * 2, 100)}%`,
            background: color,
            borderRadius: 2,
          }}
        />
      </div>
      <span
        style={{
          fontFamily: ss.fontMono,
          fontSize: 11,
          color: value > 10 ? color : ss.textPrimary,
          minWidth: 36,
        }}
      >
        {value.toFixed(1)}%
      </span>
    </div>
  );
}

// ─── RAM bar ──────────────────────────────────────────────────
function RamBar({ value }: { value: number }) {
  const color = value > 400 ? ss.ledYellow : ss.ledGreen;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div
        style={{
          width: 60,
          height: 4,
          background: ss.bgActive,
          borderRadius: 2,
          overflow: "hidden",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${Math.min(value / 6, 100)}%`,
            background: color,
            borderRadius: 2,
          }}
        />
      </div>
      <span
        style={{
          fontFamily: ss.fontMono,
          fontSize: 11,
          color: ss.textPrimary,
          minWidth: 50,
        }}
      >
        {value >= 1024 ? `${(value / 1024).toFixed(1)} GB` : `${value} MB`}
      </span>
    </div>
  );
}

// ─── Main Processes page ──────────────────────────────────────
export default function Processes() {
  const { addLog } = useEnvironment();
  const [processes, setProcesses] = useState<ProcessEntry[]>(INITIAL_PROCESSES);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("cpu");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [killing, setKilling] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  
  const confirm = useConfirm();

  const fetchProcesses = useCallback(async () => {
    setLoading(true);
    try {
      const procs = await getProcesses();
      setProcesses(
        procs.map((p) => ({
          pid: p.pid,
          name: p.name,
          cpu: p.cpu ?? 0,
          ramMB: p.ramMB ?? 0,
          status: "Running" as const,
          user: p.user ?? "",
          path: p.path ?? "",
        }))
      );
    } catch (err) {
      addLog(
        "log-err",
        `[ERR] Failed to fetch processes: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    fetchProcesses();
  }, [fetchProcesses]);

  // Total usage
  const totalCpu = processes.reduce((a, p) => a + p.cpu, 0);
  const totalRam = processes.reduce((a, p) => a + p.ramMB, 0);

  // Filter + sort
  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const list = processes.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        String(p.pid).includes(q) ||
        p.user.toLowerCase().includes(q)
    );
    list.sort((a, b) => {
      const av = a[sortKey],
        bv = b[sortKey];
      const cmp =
        typeof av === "string"
          ? (av as string).localeCompare(bv as string)
          : (av as number) - (bv as number);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [processes, search, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  async function killProc(proc: ProcessEntry) {
    const confirmed = await confirm({
      title: "Kill Process",
      message: `Are you sure you want to terminate ${proc.name} (PID: ${proc.pid})?`,
      confirmLabel: "Terminate",
      severity: "error",
      destructiveLabel: "Destructive Action",
    });
    if (!confirmed) return;

    setKilling(proc.pid);
    addLog("log-warn", `[PROC] Killing ${proc.name} (PID ${proc.pid})…`);
    try {
      await killProcessBackend(proc.pid);
      setProcesses((prev) => prev.filter((p) => p.pid !== proc.pid));
      addLog("log-ok", `[OK] ${proc.name} (PID ${proc.pid}) terminated`);
    } catch (err) {
      addLog(
        "log-err",
        `[ERR] Kill failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setKilling(null);
    }
  }

  function SortHeader({ label, k }: { label: string; k: SortKey }) {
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
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
            Processes
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Running processes — click column headers to sort, X to terminate
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button
            disabled={loading}
            onClick={() => fetchProcesses()}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "6px 12px",
              borderRadius: 6,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
              fontSize: 11,
              cursor: loading ? "wait" : "pointer",
              fontFamily: ss.fontUI,
            }}
            type="button"
          >
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              style={{
                animation: loading ? "ss-spin .8s linear infinite" : "none",
              }}
              viewBox="0 0 24 24"
              width="12"
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            {loading ? "Loading…" : "Refresh"}
          </button>

          {/* Export dropdown */}
          <div ref={exportRef} style={{ position: "relative" }}>
            <button
              onClick={() => setShowExport((p) => !p)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                padding: "6px 12px",
                borderRadius: 6,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 11,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
              type="button"
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" x2="12" y1="15" y2="3" />
              </svg>
              Export
            </button>
            {showExport && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  right: 0,
                  background: ss.bgSurface,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  padding: "4px",
                  zIndex: 50,
                  minWidth: 130,
                  boxShadow: "0 8px 24px rgba(0,0,0,.4)",
                }}
              >
                <button
                  onClick={() => {
                    const data = filtered.map((p) => ({
                      Name: p.name,
                      PID: p.pid,
                      CPU: p.cpu.toFixed(1) + "%",
                      RAM_MB: p.ramMB,
                      Status: p.status,
                      User: p.user,
                    }));
                    exportToCsv(data, "processes.csv");
                    setShowExport(false);
                  }}
                  style={{
                    display: "block",
                    width: "100%",
                    padding: "6px 10px",
                    borderRadius: 4,
                    background: "none",
                    border: "none",
                    color: ss.textPrimary,
                    fontSize: 11,
                    cursor: "pointer",
                    fontFamily: ss.fontUI,
                    textAlign: "left",
                  }}
                  type="button"
                >
                  📄 Export CSV
                </button>
                <button
                  onClick={() => {
                    const data = filtered.map((p) => ({
                      name: p.name,
                      pid: p.pid,
                      cpu: p.cpu,
                      ramMB: p.ramMB,
                      status: p.status,
                      user: p.user,
                    }));
                    exportToJson(data, "processes.json");
                    setShowExport(false);
                  }}
                  style={{
                    display: "block",
                    width: "100%",
                    padding: "6px 10px",
                    borderRadius: 4,
                    background: "none",
                    border: "none",
                    color: ss.textPrimary,
                    fontSize: 11,
                    cursor: "pointer",
                    fontFamily: ss.fontUI,
                    textAlign: "left",
                  }}
                  type="button"
                >
                  📋 Export JSON
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        {[
          {
            label: "Processes",
            value: `${processes.length}`,
            color: ss.badgeInfo,
            bg: ss.badgeInfoBg,
          },
          {
            label: "CPU Total",
            value: `${totalCpu.toFixed(1)}%`,
            color: totalCpu > 50 ? ss.ledRed : ss.ledGreen,
            bg: totalCpu > 50 ? ss.badgeErrBg : ss.badgeOkBg,
          },
          {
            label: "RAM Used",
            value: `${(totalRam / 1024).toFixed(1)} GB`,
            color: ss.ledGreen,
            bg: ss.badgeOkBg,
          },
        ].map(({ label, value, color, bg }) => (
          <div
            key={label}
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 7,
              padding: "8px 14px",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span style={{ fontSize: 11, color: ss.textSecondary }}>
              {label}
            </span>
            <span
              style={{
                fontFamily: ss.fontMono,
                fontSize: 13,
                fontWeight: 600,
                color,
                background: bg,
                padding: "0 7px",
                borderRadius: 10,
              }}
            >
              {value}
            </span>
          </div>
        ))}

        <div style={{ flex: 1 }} />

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
            height: 34,
          }}
        >
          <svg
            fill="none"
            height="11"
            stroke={ss.textMuted}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="11"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <input
            aria-label="Filter processes"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter processes…"
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontUI,
              fontSize: 11,
              color: ss.textPrimary,
              width: 160,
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
              type="button"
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
              <SortHeader k="pid" label="PID" />
              <SortHeader k="cpu" label="CPU" />
              <SortHeader k="ramMB" label="RAM" />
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
                Status
              </th>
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
                User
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
                  width: 50,
                }}
              >
                Kill
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((proc) => (
              <tr
                key={`${proc.pid}-${proc.name}`}
                style={{
                  opacity: killing === proc.pid ? 0.5 : 1,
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
                      fontFamily: ss.fontMono,
                      fontSize: 11,
                      color: ss.textPrimary,
                    }}
                  >
                    {proc.name}
                  </div>
                  {proc.path && (
                    <div
                      style={{
                        fontSize: 9,
                        color: ss.textMuted,
                        marginTop: 1,
                        maxWidth: 200,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {proc.path}
                    </div>
                  )}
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
                      color: ss.textMuted,
                    }}
                  >
                    {proc.pid}
                  </span>
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                  }}
                >
                  <CpuBar value={proc.cpu} />
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                  }}
                >
                  <RamBar value={proc.ramMB} />
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                  }}
                >
                  <span
                    style={{
                      fontSize: 10,
                      padding: "2px 7px",
                      borderRadius: 10,
                      fontFamily: ss.fontMono,
                      fontWeight: 600,
                      background:
                        proc.status === "Running"
                          ? ss.badgeOkBg
                          : ss.badgeWarnBg,
                      color:
                        proc.status === "Running" ? ss.badgeOk : ss.badgeWarn,
                    }}
                  >
                    {proc.status}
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
                      fontSize: 11,
                      color: ss.textSecondary,
                      fontFamily: ss.fontMono,
                    }}
                  >
                    {proc.user}
                  </span>
                </td>
                <td
                  style={{
                    padding: "6px 10px",
                    borderBottom: `1px solid ${ss.borderSubtle}`,
                    textAlign: "center",
                  }}
                >
                  <button
                    disabled={killing === proc.pid}
                    onClick={() => killProc(proc)}
                    onMouseEnter={(e) => {
                      (e.target as HTMLButtonElement).style.background =
                        ss.badgeErrBg;
                      (e.target as HTMLButtonElement).style.color = ss.badgeErr;
                      (e.target as HTMLButtonElement).style.borderColor =
                        "rgba(248,81,73,.4)";
                    }}
                    onMouseLeave={(e) => {
                      (e.target as HTMLButtonElement).style.background = "none";
                      (e.target as HTMLButtonElement).style.color =
                        ss.textMuted;
                      (e.target as HTMLButtonElement).style.borderColor =
                        ss.border;
                    }}
                    style={{
                      background: "none",
                      border: `1px solid ${ss.border}`,
                      borderRadius: 4,
                      width: 22,
                      height: 22,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: killing === proc.pid ? "wait" : "pointer",
                      color: ss.textMuted,
                      transition: "all .12s",
                    }}
                    title={`Terminate ${proc.name} (PID ${proc.pid})`}
                  >
                    {killing === proc.pid ? (
                      <svg
                        fill="none"
                        height="10"
                        stroke={ss.accentBlue}
                        strokeWidth="2.5"
                        style={{ animation: "ss-spin .8s linear infinite" }}
                        viewBox="0 0 24 24"
                        width="10"
                      >
                        <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                        <polyline points="21 3 21 9 15 9" />
                      </svg>
                    ) : (
                      <svg
                        fill="none"
                        height="10"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        viewBox="0 0 24 24"
                        width="10"
                      >
                        <line x1="18" x2="6" y1="6" y2="18" />
                        <line x1="6" x2="18" y1="6" y2="18" />
                      </svg>
                    )}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
