import { useCallback, useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import type { LogEntry as ExportLogEntry } from "@/lib/tauri-commands";
import {
  collectDiagnosticEvents,
  exportLogs,
  getEvents,
  runPs,
} from "@/lib/tauri-commands";
import { LogTable } from "./components/LogTable";
import type { LogEntry } from "./log-types";

// ─── Page: Application Logs ───────────────────────────────────
export function ApplicationLogs() {
  const { addLog } = useEnvironment();
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setParseError(null);
    try {
      const evts = await getEvents();
      setEntries(
        evts.map((e) => ({
          eventId: e.eventId,
          time: e.time,
          level:
            (e.level as "Error" | "Warning" | "Information") || "Information",
          source: e.source,
          message: e.message,
        }))
      );
      addLog("log-ok", `[OK] ${evts.length} application events loaded`);
    } catch (err) {
      const msg = String(err).toLowerCase();
      if (
        msg.includes("json") ||
        msg.includes("parse") ||
        msg.includes("syntax")
      ) {
        setParseError(
          `Failed to parse PowerShell output: ${String(err).slice(0, 200)}`
        );
      }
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
      title="Application Logs"
    />
  );
}

// ─── Page: Network Logs ───────────────────────────────────────
export function NetworkLogs() {
  const { addLog } = useEnvironment();
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setParseError(null);
    try {
      const netEvents = await collectDiagnosticEvents();
      setEntries(
        netEvents.map((msg) => ({
          eventId: 0,
          time: new Date().toLocaleString(),
          level: msg.toLowerCase().includes("error")
            ? "Error"
            : ("Information" as const),
          source: "Network",
          message: msg,
        }))
      );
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
      title="Network Logs"
    />
  );
}

// ─── Page: System Log ─────────────────────────────────────────
export function SystemLog() {
  const { addLog } = useEnvironment();
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setParseError(null);
    try {
      const evts = await getEvents();
      setEntries(
        evts.map((e) => ({
          eventId: e.eventId,
          time: e.time,
          level:
            (e.level as "Error" | "Warning" | "Information") || "Information",
          source: e.source,
          message: e.message,
        }))
      );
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
      title="System Log"
    />
  );
}

// Backward-compatible alias
export { SystemLog as SystemFiles };

// ─── Page: Export Logs ────────────────────────────────────────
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
        "C:\\ShiroScout_Logs\\exports"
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
      cmd: "Get-WinEvent -LogName System -MaxEvents 500 -ErrorAction SilentlyContinue | Export-Csv C:\\ShiroScout_Logs\\event-logs\\System.csv -NoTypeInformation",
    },
    {
      label: "Export Application Log",
      cmd: "Get-WinEvent -LogName Application -MaxEvents 500 -ErrorAction SilentlyContinue | Export-Csv C:\\ShiroScout_Logs\\event-logs\\Application.csv -NoTypeInformation",
    },
    {
      label: "Export Security Log",
      cmd: "Get-WinEvent -LogName Security -MaxEvents 500 -ErrorAction SilentlyContinue | Export-Csv C:\\ShiroScout_Logs\\event-logs\\Security.csv -NoTypeInformation",
    },
    {
      label: "Export All + ZIP",
      cmd: "foreach ($log in @('System','Application','Security')) { Get-WinEvent -LogName $log -MaxEvents 500 -EA SilentlyContinue | Export-Csv \"C:\\ShiroScout_Logs\\event-logs\\$log.csv\" -NoTypeInformation }; Compress-Archive C:\\ShiroScout_Logs\\event-logs -DestinationPath C:\\ShiroScout_Logs\\exports\\ShiroScout_All_Logs.zip -Force",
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
          { label: "Output Path", value: "C:\\ShiroScout_Logs\\exports\\" },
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
