import {
  type CSSProperties,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { runPs } from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
type LogLevel = "Error" | "Warning" | "Information" | "Critical";
type LogSource = "System" | "Application" | "Security";
type SortColumn = "time" | "level" | "source" | "eventId";
type SortDir = "asc" | "desc";

// Numeric sort order for severity levels (lower = more severe)
const LEVEL_ORDER: Record<LogLevel, number> = {
  Critical: 0,
  Error: 1,
  Warning: 2,
  Information: 3,
};

interface EventEntry {
  eventId: number;
  id: number;
  level: LogLevel;
  message: string;
  provider: string;
  source: LogSource;
  time: string;
}

// ─── Sample event data (used as fallback) ─────────────────────
const INITIAL_EVENTS: EventEntry[] = [
  {
    id: 1,
    eventId: 7034,
    level: "Error",
    source: "System",
    provider: "Service Control Manager",
    message:
      "The Print Spooler service terminated unexpectedly. It has done this 3 time(s).",
    time: "05/25 09:14:22",
  },
  {
    id: 2,
    eventId: 51,
    level: "Warning",
    source: "System",
    provider: "Disk",
    message:
      "An error was detected on device \\Device\\Harddisk0\\DR0 during a paging operation.",
    time: "05/25 08:52:10",
  },
  {
    id: 3,
    eventId: 1000,
    level: "Error",
    source: "Application",
    provider: "Application Error",
    message:
      "Faulting application name: chrome.exe, version 124.0.0, faulting module: ntdll.dll",
    time: "05/24 22:10:05",
  },
  {
    id: 4,
    eventId: 4625,
    level: "Warning",
    source: "Security",
    provider: "Microsoft-Windows-Security-Auditing",
    message:
      "An account failed to log on. Account Name: administrator. Failure Reason: Unknown user name or bad password.",
    time: "05/24 23:15:44",
  },
  {
    id: 5,
    eventId: 4625,
    level: "Warning",
    source: "Security",
    provider: "Microsoft-Windows-Security-Auditing",
    message:
      "An account failed to log on. Account Name: administrator. Failure Reason: Unknown user name or bad password.",
    time: "05/24 23:14:22",
  },
  {
    id: 6,
    eventId: 4624,
    level: "Information",
    source: "Security",
    provider: "Microsoft-Windows-Security-Auditing",
    message:
      "An account was successfully logged on. Account Name: jsmith. Logon Type: 2 (Interactive).",
    time: "05/25 09:01:14",
  },
  {
    id: 7,
    eventId: 19,
    level: "Information",
    source: "System",
    provider: "Windows Update",
    message:
      "Installation Successful: Windows successfully installed the following update: KB5035942.",
    time: "05/25 07:30:00",
  },
  {
    id: 8,
    eventId: 41,
    level: "Critical",
    source: "System",
    provider: "Microsoft-Windows-Kernel-Power",
    message: "The system has rebooted without cleanly shutting down first.",
    time: "05/23 06:12:55",
  },
  {
    id: 9,
    eventId: 7036,
    level: "Information",
    source: "System",
    provider: "Service Control Manager",
    message: "The Windows Update service entered the stopped state.",
    time: "05/25 07:35:00",
  },
  {
    id: 10,
    eventId: 4740,
    level: "Warning",
    source: "Security",
    provider: "Microsoft-Windows-Security-Auditing",
    message:
      "A user account was locked out. Account Name: jdoe. Caller Computer Name: WORKSTATION-02.",
    time: "05/24 22:30:11",
  },
  {
    id: 11,
    eventId: 1001,
    level: "Error",
    source: "Application",
    provider: "Windows Error Reporting",
    message:
      "Fault bucket 1234567890, type 5. Event Name: APPCRASH. Application: outlook.exe.",
    time: "05/24 16:20:33",
  },
  {
    id: 12,
    eventId: 6005,
    level: "Information",
    source: "System",
    provider: "Event Log",
    message: "The Event log service was started.",
    time: "05/21 08:00:01",
  },
  {
    id: 13,
    eventId: 6006,
    level: "Information",
    source: "System",
    provider: "Event Log",
    message: "The Event log service was stopped.",
    time: "05/21 07:59:55",
  },
  {
    id: 14,
    eventId: 7023,
    level: "Error",
    source: "System",
    provider: "Service Control Manager",
    message:
      "The Background Intelligent Transfer Service service terminated with the following error: Access is Denied.",
    time: "05/24 14:05:22",
  },
  {
    id: 15,
    eventId: 4672,
    level: "Information",
    source: "Security",
    provider: "Microsoft-Windows-Security-Auditing",
    message:
      "Special privileges assigned to new logon. Account Name: jsmith. Privileges: SeDebugPrivilege.",
    time: "05/25 09:01:14",
  },
];

// ─── Level badge ──────────────────────────────────────────────
function LevelBadge({ level }: { level: LogLevel }) {
  const map: Record<LogLevel, { bg: string; color: string }> = {
    Critical: { bg: "#3d0f0f", color: "#ff6b6b" },
    Error: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Warning: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    Information: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
  };
  const { bg, color } = map[level];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 7px",
        borderRadius: 20,
        fontSize: 9,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      {level === "Critical"
        ? "⚠ CRITICAL"
        : level === "Error"
          ? "✖ ERROR"
          : level === "Warning"
            ? "⚡ WARN"
            : "ℹ INFO"}
    </span>
  );
}

// ─── Source badge ─────────────────────────────────────────────
function SourceBadge({ source }: { source: LogSource }) {
  const map: Record<LogSource, { bg: string; color: string }> = {
    System: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
    Application: { bg: ss.badgePurpleBg, color: ss.badgePurple },
    Security: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
  };
  const { bg, color } = map[source];
  return (
    <span
      style={{
        padding: "2px 7px",
        borderRadius: 20,
        fontSize: 9,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      {source}
    </span>
  );
}

// ─── PS command to load events ────────────────────────────────
const LOAD_EVENTS_PS = `
$evts = @()
$evts += Get-WinEvent -LogName System      -MaxEvents 50 -ErrorAction SilentlyContinue
$evts += Get-WinEvent -LogName Application -MaxEvents 30 -ErrorAction SilentlyContinue
$evts += Get-WinEvent -LogName Security    -MaxEvents 20 -ErrorAction SilentlyContinue
$i = 0
$evts | Sort-Object TimeCreated -Descending | Select-Object -First 100 | ForEach-Object {
  $i++
  [PSCustomObject]@{
    id       = $i
    eventId  = [int]$_.Id
    level    = switch ($_.Level) { 1 {'Critical'} 2 {'Error'} 3 {'Warning'} default {'Information'} }
    source   = if ($_.LogName -eq 'Security') {'Security'} elseif ($_.LogName -eq 'Application') {'Application'} else {'System'}
    provider = $_.ProviderName
    message  = ($_.Message -split '\r?\n')[0] -replace '.{0,300}$','$0'
    time     = $_.TimeCreated.ToString('MM/dd HH:mm:ss')
  }
} | ConvertTo-Json -Compress
`.trim();

// ─── Filter button ────────────────────────────────────────────
function FilterBtn({
  label,
  active,
  onClick,
  color,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  color?: string;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "4px 10px",
        borderRadius: 5,
        fontSize: 11,
        cursor: "pointer",
        fontFamily: ss.fontUI,
        background: active ? ss.bgActive : "none",
        border: `1px solid ${active ? ss.border : "transparent"}`,
        color: active ? (color ?? ss.textPrimary) : ss.textSecondary,
        transition: "all .12s",
      }}
    >
      {label}
    </button>
  );
}

// ─── Main Event Viewer page ───────────────────────────────────
export default function EventViewer() {
  const { addLog } = useEnvironment();
  const [events, setEvents] = useState<EventEntry[]>(INITIAL_EVENTS);
  const [sourceFilter, setSourceFilter] = useState<LogSource | "All">("All");
  const [levelFilter, setLevelFilter] = useState<LogLevel | "All">("All");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sortCol, setSortCol] = useState<SortColumn>("time");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  function handleSort(col: SortColumn) {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("desc");
    }
  }

  const loadEvents = useCallback(async () => {
    const r = await runPs(LOAD_EVENTS_PS, undefined, 30);
    if (!(r.success && r.stdout)) {
      throw new Error(r.stderr || "No data");
    }
    const raw = JSON.parse(r.stdout.trim());
    const arr: EventEntry[] = (Array.isArray(raw) ? raw : [raw]).map(
      (e: EventEntry) => ({
        id: e.id,
        eventId: e.eventId,
        level: e.level as LogLevel,
        source: e.source as LogSource,
        provider: e.provider,
        message: e.message,
        time: e.time,
      })
    );
    setEvents(arr);
    return arr.length;
  }, []);

  useEffect(() => {
    loadEvents().catch(() => {
      /* keep initial data */
    });
  }, [loadEvents]);

  // Filter + sort logic
  const filtered = useMemo(() => {
    const list = events.filter((e) => {
      const matchSource = sourceFilter === "All" || e.source === sourceFilter;
      const matchLevel = levelFilter === "All" || e.level === levelFilter;
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        e.message.toLowerCase().includes(q) ||
        e.provider.toLowerCase().includes(q) ||
        String(e.eventId).includes(q);
      return matchSource && matchLevel && matchSearch;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortCol === "time") {
        cmp = a.time.localeCompare(b.time);
      } else if (sortCol === "level") {
        cmp = LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level];
      } else if (sortCol === "source") {
        cmp = a.source.localeCompare(b.source);
      } else if (sortCol === "eventId") {
        cmp = a.eventId - b.eventId;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [sourceFilter, levelFilter, search, sortCol, sortDir, events]);

  // Stats
  const counts = useMemo(
    () => ({
      critical: events.filter((e) => e.level === "Critical").length,
      errors: events.filter((e) => e.level === "Error").length,
      warnings: events.filter((e) => e.level === "Warning").length,
      information: events.filter((e) => e.level === "Information").length,
    }),
    [events]
  );

  async function handleRefresh() {
    setRefreshing(true);
    addLog(
      "log-info",
      "[EVTLOG] Refreshing event logs from System, Application, Security…"
    );
    try {
      const count = await loadEvents();
      addLog("log-ok", `[OK] Event logs refreshed — ${count} events loaded`);
    } catch (err) {
      addLog(
        "log-err",
        `[ERR] Failed to load event logs: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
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
              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" x2="8" y1="13" y2="13" />
              <line x1="16" x2="8" y1="17" y2="17" />
            </svg>
            Event Viewer
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            System · Application · Security logs — click any row to expand
          </div>
        </div>
        <button
          disabled={refreshing}
          onClick={handleRefresh}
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
            cursor: refreshing ? "wait" : "pointer",
            fontFamily: ss.fontUI,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            style={{
              animation: refreshing ? "ss-spin .8s linear infinite" : "none",
            }}
            viewBox="0 0 24 24"
            width="12"
          >
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {/* Stat strip */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        {[
          {
            label: "Critical",
            count: counts.critical,
            color: "#ff6b6b",
            bg: "#3d0f0f",
          },
          {
            label: "Errors",
            count: counts.errors,
            color: ss.badgeErr,
            bg: ss.badgeErrBg,
          },
          {
            label: "Warnings",
            count: counts.warnings,
            color: ss.badgeWarn,
            bg: ss.badgeWarnBg,
          },
          {
            label: "Info",
            count: counts.information,
            color: ss.badgeInfo,
            bg: ss.badgeInfoBg,
          },
        ].map(({ label, count, color, bg }) => (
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
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: color,
                flexShrink: 0,
              }}
            />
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
              {count}
            </span>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: "6px 10px",
          flexWrap: "wrap",
        }}
      >
        {/* Source filter */}
        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
          <span style={{ fontSize: 10, color: ss.textMuted, marginRight: 2 }}>
            SOURCE:
          </span>
          {(["All", "System", "Application", "Security"] as const).map((s) => (
            <FilterBtn
              active={sourceFilter === s}
              color={
                s === "System"
                  ? ss.badgeInfo
                  : s === "Application"
                    ? ss.badgePurple
                    : s === "Security"
                      ? ss.badgeWarn
                      : undefined
              }
              key={s}
              label={s}
              onClick={() => setSourceFilter(s)}
            />
          ))}
        </div>

        <div style={{ width: 1, height: 18, background: ss.border }} />

        {/* Level filter */}
        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
          <span style={{ fontSize: 10, color: ss.textMuted, marginRight: 2 }}>
            LEVEL:
          </span>
          {(
            ["All", "Critical", "Error", "Warning", "Information"] as const
          ).map((l) => (
            <FilterBtn
              active={levelFilter === l}
              color={
                l === "Critical"
                  ? "#ff6b6b"
                  : l === "Error"
                    ? ss.badgeErr
                    : l === "Warning"
                      ? ss.badgeWarn
                      : l === "Information"
                        ? ss.badgeInfo
                        : undefined
              }
              key={l}
              label={l}
              onClick={() => setLevelFilter(l)}
            />
          ))}
        </div>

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
            height: 28,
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
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events…"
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
            >
              ×
            </button>
          )}
        </div>

        <span
          style={{
            fontSize: 10,
            color: ss.textMuted,
            fontFamily: ss.fontMono,
            flexShrink: 0,
          }}
        >
          {filtered.length} / {events.length}
        </span>
      </div>

      {/* Events table */}
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <style>
          {"@keyframes ss-spin { to { transform: rotate(360deg) } }"}
        </style>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: ss.bgRaised }}>
              {(
                [
                  { label: "Time", col: "time" as SortColumn | null },
                  { label: "Level", col: "level" as SortColumn | null },
                  { label: "Source", col: "source" as SortColumn | null },
                  { label: "Event ID", col: "eventId" as SortColumn | null },
                  { label: "Provider", col: null },
                  { label: "Message", col: null },
                ] as { label: string; col: SortColumn | null }[]
              ).map(({ label, col }) => {
                const isSorted = col !== null && sortCol === col;
                const thStyle: CSSProperties = {
                  padding: "7px 10px",
                  textAlign: "left",
                  fontSize: 10,
                  fontWeight: 600,
                  color: isSorted ? ss.accentBlue : ss.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: ".06em",
                  borderBottom: `1px solid ${ss.border}`,
                  cursor: col === null ? "default" : "pointer",
                  userSelect: "none",
                  whiteSpace: "nowrap",
                };
                return (
                  <th
                    key={label}
                    onClick={col === null ? undefined : () => handleSort(col)}
                    style={thStyle}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      {label}
                      {col !== null && (
                        <span
                          style={{ opacity: isSorted ? 1 : 0.3, fontSize: 9 }}
                        >
                          {isSorted ? (sortDir === "asc" ? "▲" : "▼") : "▼"}
                        </span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  style={{
                    padding: 24,
                    textAlign: "center",
                    color: ss.textMuted,
                    fontSize: 12,
                  }}
                >
                  No events match your filters.
                </td>
              </tr>
            ) : (
              filtered.map((evt) => (
                <Fragment key={evt.id}>
                  <tr
                    onClick={() =>
                      setExpanded(expanded === evt.id ? null : evt.id)
                    }
                    style={{ cursor: "pointer" }}
                  >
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
                        {evt.time}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <LevelBadge level={evt.level} />
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <SourceBadge source={evt.source} />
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
                          color: ss.textPrimary,
                        }}
                      >
                        {evt.eventId}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span style={{ fontSize: 11, color: ss.textSecondary }}>
                        {evt.provider}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                        maxWidth: 300,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11,
                          color: ss.textPrimary,
                          display: "-webkit-box",
                          WebkitLineClamp: 1,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {evt.message}
                      </span>
                    </td>
                  </tr>
                  {expanded === evt.id && (
                    <tr key={`${evt.id}-expanded`}>
                      <td
                        colSpan={6}
                        style={{
                          padding: "0 10px 10px",
                          background: ss.bgRaised,
                        }}
                      >
                        <div
                          style={{
                            background: ss.bgBase,
                            border: `1px solid ${ss.border}`,
                            borderRadius: 6,
                            padding: "10px 12px",
                            fontSize: 11,
                            color: ss.textSecondary,
                            lineHeight: 1.7,
                          }}
                        >
                          <div
                            style={{
                              marginBottom: 6,
                              fontWeight: 600,
                              color: ss.textPrimary,
                            }}
                          >
                            Event {evt.eventId} — {evt.provider}
                          </div>
                          {evt.message}
                          <div
                            style={{
                              marginTop: 8,
                              padding: "6px 10px",
                              background: "#090c10",
                              borderRadius: 5,
                              fontFamily: ss.fontMono,
                              fontSize: 10,
                              color: ss.accentBlue,
                            }}
                          >
                            PS&gt; Get-EventLog -LogName {evt.source}{" "}
                            -InstanceId {evt.eventId} -Newest 10 | Format-List
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
