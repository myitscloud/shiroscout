import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { type ProcessPriority, runPs } from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
interface ProcessEntry {
  cpu: number; // percent
  name: string;
  path: string;
  pid: number;
  priority: ProcessPriority;
  ramMB: number;
  status: "Running" | "Suspended";
  user: string;
}

type SortKey = "name" | "cpu" | "ramMB" | "pid";
type SortDir = "asc" | "desc";

interface Snack {
  id: number;
  message: string;
  type: "ok" | "err";
}

const PRIORITY_OPTIONS: ProcessPriority[] = [
  "Idle",
  "BelowNormal",
  "Normal",
  "AboveNormal",
  "High",
  "Realtime",
];

const PS_PRIORITY_MAP: Record<ProcessPriority, string> = {
  Idle: "Idle",
  BelowNormal: "BelowNormal",
  Normal: "Normal",
  AboveNormal: "AboveNormal",
  High: "High",
  Realtime: "RealTime",
};

function priorityLabel(p: ProcessPriority): string {
  if (p === "BelowNormal") {
    return "Below Normal";
  }
  if (p === "AboveNormal") {
    return "Above Normal";
  }
  return p;
}

// Map PS priority class string → our union
function parsePriority(raw: string | undefined): ProcessPriority {
  if (!raw) {
    return "Normal";
  }
  const map: Record<string, ProcessPriority> = {
    idle: "Idle",
    belownormal: "BelowNormal",
    normal: "Normal",
    abovenormal: "AboveNormal",
    high: "High",
    realtime: "Realtime",
  };
  return map[raw.toLowerCase()] ?? "Normal";
}

// ─── Snackbar ────────────────────────────────────────────────
function SnackBar({
  snacks,
  onDismiss,
}: {
  snacks: Snack[];
  onDismiss: (id: number) => void;
}) {
  if (snacks.length === 0) {
    return null;
  }
  return (
    <div
      style={{
        position: "fixed",
        bottom: 48,
        right: 20,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        zIndex: 9999,
      }}
    >
      {snacks.map((s) => (
        <div
          key={s.id}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "9px 14px",
            borderRadius: 7,
            background: s.type === "ok" ? ss.badgeOkBg : ss.badgeErrBg,
            border: `1px solid ${s.type === "ok" ? "rgba(63,185,80,.35)" : "rgba(248,81,73,.35)"}`,
            color: s.type === "ok" ? ss.badgeOk : ss.badgeErr,
            fontSize: 12,
            fontFamily: ss.fontUI,
            boxShadow: "0 4px 12px rgba(0,0,0,.4)",
            minWidth: 220,
            maxWidth: 380,
          }}
        >
          <span style={{ flex: 1 }}>{s.message}</span>
          <button
            aria-label="Dismiss notification"
            onClick={() => onDismiss(s.id)}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "inherit",
              fontSize: 14,
              lineHeight: 1,
            }}
            type="button"
          >
            &times;
          </button>
        </div>
      ))}
    </div>
  );
}

function cpuColor(value: number): string {
  if (value > 20) {
    return ss.ledRed;
  }
  if (value > 5) {
    return ss.ledYellow;
  }
  return ss.accentBlue;
}

// ─── CPU usage bar ────────────────────────────────────────────
function CpuBar({ value }: { value: number }) {
  const color = cpuColor(value);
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

// ─── Sort header (standalone to avoid nested component lint error) ────────────
interface SortHeaderProps {
  k: SortKey;
  label: string;
  onToggle: (k: SortKey) => void;
  sortDir: SortDir;
  sortKey: SortKey;
}

function sortIndicator(active: boolean, dir: SortDir): string {
  if (!active) {
    return "";
  }
  return dir === "asc" ? "↑" : "↓";
}

function SortHeader({ label, k, sortKey, sortDir, onToggle }: SortHeaderProps) {
  const active = sortKey === k;
  return (
    <th
      onClick={() => onToggle(k)}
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
      {label} {sortIndicator(active, sortDir)}
    </th>
  );
}

// ─── Main Processes page ──────────────────────────────────────
export function Processes() {
  const { addLog } = useEnvironment();
  const [processes, setProcesses] = useState<ProcessEntry[]>([]);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("cpu");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [killing, setKilling] = useState<number | null>(null);
  const [settingPrio, setSettingPrio] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [snacks, setSnacks] = useState<Snack[]>([]);
  const snackSeq = useRef(0);

  const showSnack = useCallback((type: "ok" | "err", message: string) => {
    snackSeq.current += 1;
    const id = snackSeq.current;
    setSnacks((p) => [...p, { id, type, message }]);
    setTimeout(() => setSnacks((p) => p.filter((s) => s.id !== id)), 4000);
  }, []);

  const dismissSnack = useCallback((id: number) => {
    setSnacks((p) => p.filter((s) => s.id !== id));
  }, []);

  const fetchProcesses = useCallback(async () => {
    setLoading(true);
    try {
      const ps = [
        "Get-Process | Select-Object Id,Name,",
        "@{n='CPU';e={[math]::Round($_.CPU,2)}},",
        "@{n='RamMB';e={[math]::Round($_.WorkingSet64/1MB)}},",
        "Path,",
        "@{n='Priority';e={$_.PriorityClass.ToString()}} |",
        "ConvertTo-Json -Compress -Depth 2",
      ].join("");
      const r = await runPs(ps, undefined, 30);
      if (!(r.success && r.stdout)) {
        addLog("log-warn", "[PROC] No output from Get-Process");
        return;
      }
      const raw = JSON.parse(r.stdout.trim()) as Array<{
        Id: number;
        Name: string;
        CPU: number | null;
        RamMB: number;
        Path: string | null;
        Priority: string | null;
      }>;
      setProcesses(
        raw.map((p) => ({
          pid: p.Id,
          name: p.Name,
          cpu: p.CPU ?? 0,
          ramMB: p.RamMB ?? 0,
          status: "Running" as const,
          user: "",
          path: p.Path ?? "",
          priority: parsePriority(p.Priority ?? ""),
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

  const totalCpu = processes.reduce((a, p) => a + p.cpu, 0);
  const totalRam = processes.reduce((a, p) => a + p.ramMB, 0);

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
      const av = a[sortKey];
      const bv = b[sortKey];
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

  async function killProcess(proc: ProcessEntry) {
    setKilling(proc.pid);
    addLog("log-warn", `[PROC] Killing ${proc.name} (PID ${proc.pid})…`);
    try {
      try {
        await invoke<void>("kill_process", { pid: proc.pid });
      } catch {
        const result = await runPs(
          `Stop-Process -Id ${proc.pid} -Force -ErrorAction Stop`
        );
        if (!result.success) {
          throw new Error(result.stderr?.split("\n")[0] || "Kill failed");
        }
      }
      setProcesses((prev) => prev.filter((p) => p.pid !== proc.pid));
      addLog("log-ok", `[OK] ${proc.name} (PID ${proc.pid}) terminated`);
      showSnack("ok", `${proc.name} (PID ${proc.pid}) terminated`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      addLog("log-err", `[ERR] Kill failed: ${msg}`);
      showSnack("err", `Kill failed: ${msg}`);
    } finally {
      setKilling(null);
    }
  }

  async function setPriority(proc: ProcessEntry, priority: ProcessPriority) {
    if (settingPrio === proc.pid) {
      return;
    }
    setSettingPrio(proc.pid);
    addLog(
      "log-info",
      `[PROC] Setting ${proc.name} (PID ${proc.pid}) priority → ${priority}`
    );
    try {
      try {
        await invoke<void>("set_process_priority", { pid: proc.pid, priority });
      } catch {
        const result = await runPs(
          `(Get-Process -Id ${proc.pid}).PriorityClass = [System.Diagnostics.ProcessPriorityClass]::${PS_PRIORITY_MAP[priority]}`
        );
        if (!result.success) {
          throw new Error(
            result.stderr?.split("\n")[0] || "Priority change failed"
          );
        }
      }
      setProcesses((prev) =>
        prev.map((p) => (p.pid === proc.pid ? { ...p, priority } : p))
      );
      addLog("log-ok", `[OK] ${proc.name} priority set to ${priority}`);
      showSnack("ok", `${proc.name} priority set to ${priority}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      addLog("log-err", `[ERR] Priority change failed: ${msg}`);
      showSnack("err", `Priority change failed: ${msg}`);
    } finally {
      setSettingPrio(null);
    }
  }

  const thStyle = {
    padding: "7px 10px",
    textAlign: "left" as const,
    fontSize: 10,
    fontWeight: 600,
    color: ss.textMuted,
    textTransform: "uppercase" as const,
    letterSpacing: ".06em",
    borderBottom: `1px solid ${ss.border}`,
    background: ss.bgRaised,
  };

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      <SnackBar onDismiss={dismissSnack} snacks={snacks} />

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
              aria-label="Processes"
              fill="none"
              height="18"
              role="img"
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
            Running processes — sort columns, filter by name, kill or set
            priority
          </div>
        </div>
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
            aria-hidden="true"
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
      </div>

      {/* Stats + Search */}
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
            aria-hidden="true"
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
              aria-label="Clear filter"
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
              &times;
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
              <SortHeader
                k="name"
                label="Name"
                onToggle={toggleSort}
                sortDir={sortDir}
                sortKey={sortKey}
              />
              <SortHeader
                k="pid"
                label="PID"
                onToggle={toggleSort}
                sortDir={sortDir}
                sortKey={sortKey}
              />
              <SortHeader
                k="cpu"
                label="CPU"
                onToggle={toggleSort}
                sortDir={sortDir}
                sortKey={sortKey}
              />
              <SortHeader
                k="ramMB"
                label="RAM"
                onToggle={toggleSort}
                sortDir={sortDir}
                sortKey={sortKey}
              />
              <th style={thStyle}>Status</th>
              <th style={{ ...thStyle, minWidth: 120 }}>Priority</th>
              <th style={thStyle}>User</th>
              <th style={{ ...thStyle, textAlign: "center", width: 50 }}>
                Kill
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && !loading && (
              <tr>
                <td
                  colSpan={8}
                  style={{
                    padding: "32px 16px",
                    textAlign: "center",
                    fontSize: 12,
                    color: ss.textMuted,
                  }}
                >
                  {processes.length === 0
                    ? "No process data — click Refresh"
                    : `No processes match "${search}"`}
                </td>
              </tr>
            )}
            {filtered.map((proc) => (
              <tr
                key={`${proc.pid}-${proc.name}`}
                style={{
                  opacity: killing === proc.pid ? 0.4 : 1,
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
                  <select
                    disabled={settingPrio === proc.pid || killing === proc.pid}
                    onChange={(e) =>
                      setPriority(proc, e.target.value as ProcessPriority)
                    }
                    style={{
                      background: ss.bgRaised,
                      border: `1px solid ${ss.border}`,
                      borderRadius: 4,
                      color: ss.textPrimary,
                      fontFamily: ss.fontUI,
                      fontSize: 10,
                      padding: "2px 4px",
                      cursor: settingPrio === proc.pid ? "wait" : "pointer",
                      opacity: settingPrio === proc.pid ? 0.5 : 1,
                      outline: "none",
                    }}
                    value={proc.priority}
                  >
                    {PRIORITY_OPTIONS.map((p) => (
                      <option
                        key={p}
                        style={{
                          background: ss.bgRaised,
                          color: ss.textPrimary,
                        }}
                        value={p}
                      >
                        {priorityLabel(p)}
                      </option>
                    ))}
                  </select>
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
                    aria-label={`Terminate ${proc.name}`}
                    disabled={killing === proc.pid}
                    onClick={() => killProcess(proc)}
                    onMouseEnter={(e) => {
                      const btn = e.currentTarget;
                      btn.style.background = ss.badgeErrBg;
                      btn.style.color = ss.badgeErr;
                      btn.style.borderColor = "rgba(248,81,73,.4)";
                    }}
                    onMouseLeave={(e) => {
                      const btn = e.currentTarget;
                      btn.style.background = "none";
                      btn.style.color = ss.textMuted;
                      btn.style.borderColor = ss.border;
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
                    type="button"
                  >
                    {killing === proc.pid ? (
                      <svg
                        aria-hidden="true"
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
                        aria-hidden="true"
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
          Get-Process | Sort-Object CPU -Descending | Select-Object -First 30
          Name,Id,CPU,WorkingSet | Format-Table -AutoSize
        </span>
      </div>
    </div>
  );
}

export default Processes;
