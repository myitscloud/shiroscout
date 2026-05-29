import React, { useCallback, useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import type { LogEntry as ExportLogEntry } from "@/lib/tauri-commands";
import { exportLogs, runPs, collectDiagnosticEvents, getEvents, runAppDiagPs } from "@/lib/tauri-commands";

// ─── Local log entry type ──────────────────────────────────────
interface LogEntry {
  eventId: number;
  level: "Error" | "Warning" | "Information";
  message: string;
  source: string;
  time: string;
}

// ─── PS raw shape returned by ConvertTo-Json ──────────────────
// Get-WinEvent uses TimeCreated (DateTime), LevelDisplayName for level,
// ProviderName for source, and Id for EventID.
interface RawPsEvent {
  EntryType: string;
  EventID: number | null;
  Message: string;
  Source: string;
  TimeCreated: string;
}

function parseLevel(raw: string): "Error" | "Warning" | "Information" {
  const l = raw.toLowerCase();
  if (l.includes("error")) {
    return "Error";
  }
  if (l.includes("warn")) {
    return "Warning";
  }
  return "Information";
}

function parsePsEvents(
  stdout: string,
  onParseError: (msg: string) => void
): LogEntry[] {
  try {
    const raw = JSON.parse(stdout.trim()) as RawPsEvent | RawPsEvent[];
    const arr = Array.isArray(raw) ? raw : [raw];
    return arr.map((e) => ({
      time: e.TimeCreated ? new Date(e.TimeCreated).toLocaleString() : "—",
      level: parseLevel(e.EntryType ?? ""),
      source: e.Source ?? "—",
      eventId: e.EventID ?? 0,
      message: e.Message ?? "",
    }));
  } catch {
    onParseError(
      `[Logs] Failed to parse event log output — raw: ${stdout.slice(0, 200)}`
    );
    return [];
  }
}

// ─── Shared log table component ───────────────────────────────
function LogTable({
  entries,
  title,
  icon,
  psCmd,
  loading,
  parseError,
  onRefresh,
}: {
  entries: LogEntry[];
  title: string;
  icon: React.ReactNode;
  psCmd: string;
  loading: boolean;
  parseError?: string | null;
  onRefresh: () => void;
}) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);

  const filtered =
    search.trim() === ""
      ? entries
      : entries.filter(
          (e) =>
            e.message.toLowerCase().includes(search.toLowerCase()) ||
            e.source.toLowerCase().includes(search.toLowerCase()) ||
            String(e.eventId).includes(search)
        );

  const errCount = entries.filter((e) => e.level === "Error").length;
  const warnCount = entries.filter((e) => e.level === "Warning").length;

  const levelMap = {
    Error: { bg: ss.badgeErrBg, color: ss.badgeErr, label: "✖ ERR" },
    Warning: { bg: ss.badgeWarnBg, color: ss.badgeWarn, label: "⚡ WARN" },
    Information: { bg: ss.badgeInfoBg, color: ss.badgeInfo, label: "ℹ INFO" },
  };

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>
        {"@keyframes ss-log-spin { to { transform: rotate(360deg) } }"}
      </style>
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          {icon} {title}
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Click a row to expand the full message
        </div>
      </div>

      {/* Stats + controls */}
      <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        {[
          {
            label: "Errors",
            count: errCount,
            color: ss.badgeErr,
            bg: ss.badgeErrBg,
          },
          {
            label: "Warnings",
            count: warnCount,
            color: ss.badgeWarn,
            bg: ss.badgeWarnBg,
          },
          {
            label: "Total",
            count: entries.length,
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
              padding: "7px 12px",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <div
              style={{
                width: 6,
                height: 6,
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
                fontSize: 12,
                fontWeight: 600,
                color,
                background: bg,
                padding: "0 6px",
                borderRadius: 10,
              }}
            >
              {count}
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
            height: 30,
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
            <title>Search</title>
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <input
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter…"
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontUI,
              fontSize: 11,
              color: ss.textPrimary,
              width: 120,
            }}
            value={search}
          />
        </div>
        {/* Refresh */}
        <button
          disabled={loading}
          onClick={onRefresh}
          style={{
            padding: "0 12px",
            height: 30,
            borderRadius: 6,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            color: ss.textSecondary,
            fontSize: 11,
            cursor: loading ? "wait" : "pointer",
            fontFamily: ss.fontUI,
            display: "flex",
            alignItems: "center",
            gap: 5,
          }}
          type="button"
        >
          <svg
            fill="none"
            height="11"
            stroke="currentColor"
            strokeWidth="2"
            style={{
              animation: loading ? "ss-log-spin .8s linear infinite" : "none",
            }}
            viewBox="0 0 24 24"
            width="11"
          >
            <title>Refresh</title>
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {/* Parse error banner */}
      {parseError && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 12px",
            marginBottom: 10,
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.25)",
            borderRadius: 5,
            fontSize: 11,
            color: ss.badgeErr,
            fontFamily: ss.fontMono,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="12"
          >
            <title>Warning</title>
            <circle cx="12" cy="12" r="10" />
            <line x1="15" x2="9" y1="9" y2="15" />
            <line x1="9" x2="15" y1="9" y2="15" />
          </svg>
          {parseError}
        </div>
      )}

      {/* Table */}
      {loading && entries.length === 0 ? (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            padding: "32px 0",
            textAlign: "center",
            color: ss.textMuted,
            fontSize: 12,
          }}
        >
          Loading event log data…
        </div>
      ) : (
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
              <tr style={{ background: ss.bgRaised }}>
                <th style={{ width: 28 }} />
                {["Time", "Level", "Source", "Event ID", "Message"].map((h) => (
                  <th
                    key={h}
                    style={{
                      padding: "7px 10px",
                      textAlign: "left",
                      fontSize: 10,
                      fontWeight: 600,
                      color: ss.textMuted,
                      textTransform: "uppercase",
                      letterSpacing: ".06em",
                      borderBottom: `1px solid ${ss.border}`,
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      padding: "24px",
                      textAlign: "center",
                      color: ss.textMuted,
                      fontSize: 12,
                    }}
                  >
                    {entries.length === 0
                      ? "No events loaded — click Refresh"
                      : "No events match the filter"}
                  </td>
                </tr>
              ) : (
                filtered.map((evt, i) => {
                  const lm = levelMap[evt.level];
                  const rowKey = `${evt.eventId}-${evt.source}-${evt.time}`;
                  return (
                    <React.Fragment key={rowKey}>
                      <tr
                        onClick={() => setExpanded(expanded === i ? null : i)}
                        style={{ cursor: "pointer" }}
                      >
                        <td
                          style={{
                            width: 28,
                            padding: "6px 6px 6px 10px",
                            borderBottom: `1px solid ${ss.borderSubtle}`,
                          }}
                        >
                          <svg
                            fill="none"
                            height="10"
                            stroke={ss.textMuted}
                            strokeWidth="2"
                            style={{
                              transform:
                                expanded === i ? "rotate(90deg)" : "rotate(0)",
                              transition: "transform .15s",
                            }}
                            viewBox="0 0 24 24"
                            width="10"
                          >
                            <title>Expand</title>
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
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
                              userSelect: "text",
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
                          <span
                            style={{
                              fontSize: 9,
                              padding: "2px 6px",
                              borderRadius: 10,
                              fontWeight: 600,
                              fontFamily: ss.fontMono,
                              background: lm.bg,
                              color: lm.color,
                            }}
                          >
                            {lm.label}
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
                              userSelect: "text",
                            }}
                          >
                            {evt.source}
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
                              fontSize: 11,
                              color: ss.accentBlue,
                              userSelect: "text",
                            }}
                          >
                            {evt.eventId}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: "6px 10px",
                            borderBottom: `1px solid ${ss.borderSubtle}`,
                            maxWidth: 340,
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
                      {expanded === i && (
                        <tr key={`${rowKey}-exp`}>
                          <td />
                          <td
                            colSpan={5}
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
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11,
                                  color: ss.textSecondary,
                                  lineHeight: 1.7,
                                  marginBottom: 8,
                                  userSelect: "text",
                                }}
                              >
                                {evt.message}
                              </div>
                              <div
                                style={{
                                  padding: "5px 10px",
                                  background: "#090c10",
                                  borderRadius: 5,
                                  fontFamily: ss.fontMono,
                                  fontSize: 10,
                                }}
                              >
                                <span style={{ color: ss.accentBlue }}>
                                  PS&gt;{" "}
                                </span>
                                <span style={{ color: ss.badgeOk }}>
                                  Get-WinEvent -LogName {title.split(" ")[0]}{" "}
                                  -MaxEvents 5 | Where-Object Id -eq{" "}
                                  {evt.eventId} | Format-List
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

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
        <span style={{ color: ss.badgeOk }}>{psCmd}</span>
      </div>
    </div>
  );
}

// ─── Application Logs ─────────────────────────────────────────
const APP_PS_CMD =
  "Get-WinEvent -LogName Application -MaxEvents 100 -ErrorAction SilentlyContinue | " +
  "Select-Object @{N='TimeCreated';E={$_.TimeCreated.ToString('o')}}," +
  "@{N='EntryType';E={$_.LevelDisplayName}}," +
  "@{N='Source';E={$_.ProviderName}}," +
  "@{N='EventID';E={$_.Id}}," +
  "@{N='Message';E={$_.Message -replace '\\r?\\n',' '}} | " +
  "ConvertTo-Json -Compress";

export function ApplicationLogs() {
  const { addLog } = useEnvironment();
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setParseError(null);
    try {
      const r = await runPs(APP_PS_CMD, undefined, 30);
      if (r.success && r.stdout) {
        setEntries(
          parsePsEvents(r.stdout, (msg) => {
            addLog("log-err", msg);
            setParseError(
              "Failed to parse PowerShell event log output. The data may be malformed. Check the activity log for details."
            );
          })
        );
      } else if (!r.success) {
        addLog(
          "log-err",
          `[LOG] Application log fetch failed: ${r.stderr?.split("\n")[0] ?? "unknown error"}`
        );
      }
    } catch (err) {
      addLog("log-err", `[ERR] Application logs: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <LogTable
      entries={entries}
      icon={
        <svg
          fill="none"
          height="18"
          stroke="#58a6ff"
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="18"
        >
          <title>Application Logs</title>
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      }
      loading={loading}
      onRefresh={fetchLogs}
      parseError={parseError}
      psCmd={APP_PS_CMD}
      title="Application Logs"
    />
  );
}

// ─── Network Logs ─────────────────────────────────────────────
const NET_PS_CMD =
  "$sources = @('Tcpip','Microsoft-Windows-DNS-Client','dhcp','Netlogon','NetworkProfile','WLAN-AutoConfig','Ndisuio','netbt'); " +
  "Get-WinEvent -LogName System -MaxEvents 200 -ErrorAction SilentlyContinue | " +
  "Where-Object { $sources -contains $_.ProviderName } | " +
  "Select-Object @{N='TimeCreated';E={$_.TimeCreated.ToString('o')}}," +
  "@{N='EntryType';E={$_.LevelDisplayName}}," +
  "@{N='Source';E={$_.ProviderName}}," +
  "@{N='EventID';E={$_.Id}}," +
  "@{N='Message';E={$_.Message -replace '\\r?\\n',' '}} | " +
  "ConvertTo-Json -Compress";

export function NetworkLogs() {
  const { addLog } = useEnvironment();
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setParseError(null);
    try {
      const r = await runPs(NET_PS_CMD, undefined, 30);
      if (r.success && r.stdout) {
        setEntries(
          parsePsEvents(r.stdout, (msg) => {
            addLog("log-err", msg);
            setParseError(
              "Failed to parse PowerShell event log output. The data may be malformed. Check the activity log for details."
            );
          })
        );
      } else if (!r.success) {
        addLog(
          "log-err",
          `[LOG] Network log fetch failed: ${r.stderr?.split("\n")[0] ?? "unknown error"}`
        );
      }
    } catch (err) {
      addLog("log-err", `[ERR] Network logs: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <LogTable
      entries={entries}
      icon={
        <svg
          fill="none"
          height="18"
          stroke="#58a6ff"
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="18"
        >
          <title>Network Logs</title>
          <circle cx="12" cy="5" r="3" />
          <circle cx="5" cy="19" r="3" />
          <circle cx="19" cy="19" r="3" />
          <line x1="12" x2="12" y1="8" y2="14" />
          <line x1="12" x2="5" y1="14" y2="16" />
          <line x1="12" x2="19" y1="14" y2="16" />
        </svg>
      }
      loading={loading}
      onRefresh={fetchLogs}
      parseError={parseError}
      psCmd={NET_PS_CMD}
      title="Network Logs"
    />
  );
}

// ─── System Log ──────────────────────────────────────────────
// Filters to Critical/Error/Warning entries only (Level <= 3) — more useful
// signal than raw 100 entries that are mostly informational noise.
const SYS_PS_CMD =
  "Get-WinEvent -LogName System -MaxEvents 200 -ErrorAction SilentlyContinue | " +
  "Where-Object { $_.Level -le 3 } | " +
  "Select-Object @{N='TimeCreated';E={$_.TimeCreated.ToString('o')}}," +
  "@{N='EntryType';E={$_.LevelDisplayName}}," +
  "@{N='Source';E={$_.ProviderName}}," +
  "@{N='EventID';E={$_.Id}}," +
  "@{N='Message';E={$_.Message -replace '\\r?\\n',' '}} | " +
  "ConvertTo-Json -Compress";

export function SystemLog() {
  const { addLog } = useEnvironment();
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setParseError(null);
    try {
      const r = await runPs(SYS_PS_CMD, undefined, 30);
      if (r.success && r.stdout) {
        setEntries(
          parsePsEvents(r.stdout, (msg) => {
            addLog("log-err", msg);
            setParseError(
              "Failed to parse PowerShell event log output. The data may be malformed. Check the activity log for details."
            );
          })
        );
      } else if (!r.success) {
        addLog(
          "log-err",
          `[LOG] System log fetch failed: ${r.stderr?.split("\n")[0] ?? "unknown error"}`
        );
      }
    } catch (err) {
      addLog("log-err", `[ERR] System logs: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <LogTable
      entries={entries}
      icon={
        <svg
          fill="none"
          height="18"
          stroke="#58a6ff"
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="18"
        >
          <title>System Log</title>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      }
      loading={loading}
      onRefresh={fetchLogs}
      parseError={parseError}
      psCmd={SYS_PS_CMD}
      title="System Log"
    />
  );
}

// Backward-compatible alias so any existing import of SystemFiles still works
export { SystemLog as SystemFiles };

// ─── Export Logs ──────────────────────────────────────────────
export function ExportLogs() {
  const { logs, addLog } = useEnvironment();
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (exportTimerRef.current) {
        clearTimeout(exportTimerRef.current);
      }
    },
    []
  );

  async function handleExport(format: "CSV" | "TXT" | "JSON" | "HTML") {
    setExporting(true);
    addLog("log-info", `[EXPORT] Exporting session logs as ${format}…`);
    try {
      const exportEntries: ExportLogEntry[] = logs.map((l) => ({
        timestamp: l.ts,
        level:
          l.cls === "log-err"
            ? "Error"
            : l.cls === "log-warn"
              ? "Warning"
              : "Information",
        source: "ShiroScout",
        message: l.msg,
      }));
      const outputPath = await exportLogs(
        exportEntries,
        format,
        "C:\\ShiroScout_Logs"
      );
      addLog("log-ok", `[OK] Logs exported as ${format} to ${outputPath}`);
      setExported(true);
      if (exportTimerRef.current) {
        clearTimeout(exportTimerRef.current);
      }
      exportTimerRef.current = setTimeout(() => setExported(false), 3000);
    } catch (err) {
      addLog("log-err", `[ERR] Export failed: ${String(err)}`);
    } finally {
      setExporting(false);
    }
  }

  async function handlePsExport(label: string, cmd: string) {
    setExporting(true);
    addLog("log-info", `[EXPORT] ${label}…`);
    try {
      const r = await runPs(cmd, undefined, 60);
      if (!r.success) {
        throw new Error(r.stderr?.split("\n")[0] ?? "PS command failed");
      }
      addLog("log-ok", `[OK] ${label} completed`);
    } catch (err) {
      addLog("log-err", `[ERR] ${label}: ${String(err)}`);
    } finally {
      setExporting(false);
    }
  }

  const formats: {
    format: "CSV" | "TXT" | "JSON" | "HTML";
    icon: string;
    desc: string;
  }[] = [
    { format: "CSV", icon: "📊", desc: "Comma-separated — opens in Excel" },
    { format: "TXT", icon: "📄", desc: "Plain text — universal compatibility" },
    { format: "JSON", icon: "🔧", desc: "JSON — for API integration" },
    { format: "HTML", icon: "🌐", desc: "HTML report — send via email" },
  ];

  const psExports = [
    {
      label: "Export System Log",
      cmd: "Get-WinEvent -LogName System -MaxEvents 500 -ErrorAction SilentlyContinue | Export-Csv C:\\ShiroScout_Logs\\System.csv -NoTypeInformation",
    },
    {
      label: "Export Application Log",
      cmd: "Get-WinEvent -LogName Application -MaxEvents 500 -ErrorAction SilentlyContinue | Export-Csv C:\\ShiroScout_Logs\\Application.csv -NoTypeInformation",
    },
    {
      label: "Export Security Log",
      cmd: "Get-WinEvent -LogName Security -MaxEvents 500 -ErrorAction SilentlyContinue | Export-Csv C:\\ShiroScout_Logs\\Security.csv -NoTypeInformation",
    },
    {
      label: "Export All + ZIP",
      cmd: "foreach ($log in @('System','Application','Security')) { Get-WinEvent -LogName $log -MaxEvents 500 -EA SilentlyContinue | Export-Csv \"C:\\ShiroScout_Logs\\$log.csv\" -NoTypeInformation }; Compress-Archive C:\\ShiroScout_Logs -DestinationPath C:\\ShiroScout_Logs.zip -Force",
    },
  ];

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <div style={{ marginBottom: 14 }}>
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
            <title>Export Logs</title>
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" x2="12" y1="15" y2="3" />
          </svg>
          Export Logs
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Export session activity, event logs, and diagnostic data for ticket
          creation or archival
        </div>
      </div>

      {/* Session log export */}
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: 16,
          marginBottom: 14,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: ss.textSecondary,
            marginBottom: 12,
            textTransform: "uppercase",
            letterSpacing: ".06em",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="12"
          >
            <title>Session Log</title>
            <polyline points="4 17 10 11 4 5" />
            <line x1="12" x2="20" y1="19" y2="19" />
          </svg>
          Export Session Activity Log ({logs.length} entries)
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4,1fr)",
            gap: 10,
          }}
        >
          {formats.map(({ format, icon, desc }) => (
            <button
              disabled={exporting}
              key={format}
              onClick={() => handleExport(format)}
              onMouseEnter={(e) => {
                if (!exporting) {
                  e.currentTarget.style.background = ss.bgActive;
                  e.currentTarget.style.borderColor = "#444c56";
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = exported
                  ? ss.badgeOkBg
                  : ss.bgRaised;
                e.currentTarget.style.borderColor = exported
                  ? "rgba(63,185,80,.35)"
                  : ss.border;
              }}
              style={{
                padding: "12px",
                borderRadius: 8,
                textAlign: "center",
                background: exported ? ss.badgeOkBg : ss.bgRaised,
                border: `1px solid ${exported ? "rgba(63,185,80,.35)" : ss.border}`,
                cursor: exporting ? "wait" : "pointer",
                transition: "all .15s",
                fontFamily: ss.fontUI,
              }}
              type="button"
            >
              <div style={{ fontSize: 24, marginBottom: 6 }}>{icon}</div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: ss.textPrimary,
                  marginBottom: 3,
                }}
              >
                {format}
              </div>
              <div style={{ fontSize: 10, color: ss.textMuted }}>{desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Windows Event Log export */}
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: 16,
          marginBottom: 14,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: ss.textSecondary,
            marginBottom: 12,
            textTransform: "uppercase",
            letterSpacing: ".06em",
          }}
        >
          Export Windows Event Logs (PowerShell)
        </div>
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}
        >
          {psExports.map(({ label, cmd }) => (
            <button
              disabled={exporting}
              key={label}
              onClick={() => handlePsExport(label, cmd)}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = ss.bgActive;
                e.currentTarget.style.borderColor = "#444c56";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = ss.bgRaised;
                e.currentTarget.style.borderColor = ss.border;
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 12px",
                borderRadius: 6,
                textAlign: "left",
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                cursor: exporting ? "wait" : "pointer",
                fontFamily: ss.fontUI,
                transition: "all .12s",
              }}
              type="button"
            >
              <svg
                fill="none"
                height="13"
                stroke={ss.accentBlue}
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="13"
              >
                <title>Export</title>
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" x2="12" y1="15" y2="3" />
              </svg>
              <div>
                <div
                  style={{
                    fontSize: 11,
                    color: ss.textPrimary,
                    fontWeight: 500,
                  }}
                >
                  {label}
                </div>
                <div
                  style={{
                    fontSize: 9,
                    color: ss.textMuted,
                    fontFamily: ss.fontMono,
                    marginTop: 2,
                  }}
                >
                  {cmd.slice(0, 50)}…
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Output path */}
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: 14,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: ss.textSecondary,
            marginBottom: 8,
            textTransform: "uppercase",
            letterSpacing: ".06em",
          }}
        >
          Export Settings
        </div>
        {[
          { label: "Output Path", value: "C:\\ShiroScout_Logs\\" },
          { label: "Include Timestamps", value: "Yes" },
          { label: "Compress Output", value: "ZIP when > 10 MB" },
          { label: "Auto-attach to Ticket", value: "Enabled (ServiceNow)" },
        ].map(({ label, value }) => (
          <div
            key={label}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "5px 0",
              borderBottom: `1px solid ${ss.borderSubtle}`,
            }}
          >
            <span style={{ fontSize: 11, color: ss.textSecondary }}>
              {label}
            </span>
            <span
              style={{
                fontFamily: ss.fontMono,
                fontSize: 11,
                color: ss.textPrimary,
              }}
            >
              {value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
