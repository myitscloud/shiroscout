import React, { useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

// ─── Shared log table component ───────────────────────────────
interface LogEntry {
  time:     string;
  level:    "Error" | "Warning" | "Information";
  source:   string;
  eventId:  number;
  message:  string;
}

function LogTable({ entries, title, icon, psCmd }: {
  entries: LogEntry[]; title: string;
  icon: React.ReactNode; psCmd: string;
}) {
  const [search,   setSearch]   = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const { addLog } = useEnvironment();

  const filtered = !search.trim() ? entries : entries.filter((e) =>
    e.message.toLowerCase().includes(search.toLowerCase()) ||
    e.source.toLowerCase().includes(search.toLowerCase()) ||
    String(e.eventId).includes(search)
  );

  const errCount  = entries.filter((e) => e.level === "Error").length;
  const warnCount = entries.filter((e) => e.level === "Warning").length;

  const levelMap = {
    Error:       { bg: ss.badgeErrBg,  color: ss.badgeErr,  label: "✖ ERR"  },
    Warning:     { bg: ss.badgeWarnBg, color: ss.badgeWarn, label: "⚡ WARN" },
    Information: { bg: ss.badgeInfoBg, color: ss.badgeInfo, label: "ℹ INFO" },
  };

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <div style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
          {icon} {title}
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Click a row to expand the full message
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        {[
          { label: "Errors",   count: errCount,  color: ss.badgeErr,  bg: ss.badgeErrBg  },
          { label: "Warnings", count: warnCount, color: ss.badgeWarn, bg: ss.badgeWarnBg },
          { label: "Total",    count: entries.length, color: ss.badgeInfo, bg: ss.badgeInfoBg },
        ].map(({ label, count, color, bg }) => (
          <div key={label} style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 7, padding: "7px 12px", display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: color, flexShrink: 0 }} />
            <span style={{ fontSize: 11, color: ss.textSecondary }}>{label}</span>
            <span style={{ fontFamily: ss.fontMono, fontSize: 12, fontWeight: 600, color, background: bg, padding: "0 6px", borderRadius: 10 }}>{count}</span>
          </div>
        ))}
        <div style={{ flex: 1 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 6, background: ss.bgRaised, border: `1px solid ${ss.border}`, borderRadius: 6, padding: "0 10px", height: 30 }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ss.textMuted} strokeWidth="2">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter…"
            style={{ background: "none", border: "none", outline: "none", fontFamily: ss.fontUI, fontSize: 11, color: ss.textPrimary, width: 120 }} />
        </div>
        <button
          onClick={() => addLog("log-info", `[LOG] Refreshing ${title}…`)}
          style={{ padding: "0 12px", height: 30, borderRadius: 6, background: ss.bgRaised, border: `1px solid ${ss.border}`, color: ss.textSecondary, fontSize: 11, cursor: "pointer", fontFamily: ss.fontUI, display: "flex", alignItems: "center", gap: 5 }}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
          </svg>
          Refresh
        </button>
      </div>

      <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: ss.bgRaised }}>
              <th style={{ width: 28 }}></th>
              {["Time", "Level", "Source", "Event ID", "Message"].map((h) => (
                <th key={h} style={{ padding: "7px 10px", textAlign: "left", fontSize: 10, fontWeight: 600, color: ss.textMuted, textTransform: "uppercase", letterSpacing: ".06em", borderBottom: `1px solid ${ss.border}` }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((evt, i) => {
              const lm = levelMap[evt.level];
              return (
                <React.Fragment key={i}>
                  <tr onClick={() => setExpanded(expanded === i ? null : i)} style={{ cursor: "pointer" }}>
                    <td style={{ width: 28, padding: "6px 6px 6px 10px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={ss.textMuted} strokeWidth="2"
                        style={{ transform: expanded === i ? "rotate(90deg)" : "rotate(0)", transition: "transform .15s" }}>
                        <polyline points="9 18 15 12 9 6"/>
                      </svg>
                    </td>
                    <td style={{ padding: "6px 10px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                      <span style={{ fontFamily: ss.fontMono, fontSize: 10, color: ss.textMuted }}>{evt.time}</span>
                    </td>
                    <td style={{ padding: "6px 10px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                      <span style={{ fontSize: 9, padding: "2px 6px", borderRadius: 10, fontWeight: 600, fontFamily: ss.fontMono, background: lm.bg, color: lm.color }}>{lm.label}</span>
                    </td>
                    <td style={{ padding: "6px 10px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                      <span style={{ fontSize: 11, color: ss.textSecondary }}>{evt.source}</span>
                    </td>
                    <td style={{ padding: "6px 10px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                      <span style={{ fontFamily: ss.fontMono, fontSize: 11, color: ss.accentBlue }}>{evt.eventId}</span>
                    </td>
                    <td style={{ padding: "6px 10px", borderBottom: `1px solid ${ss.borderSubtle}`, maxWidth: 340 }}>
                      <span style={{ fontSize: 11, color: ss.textPrimary, display: "-webkit-box", WebkitLineClamp: 1, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                        {evt.message}
                      </span>
                    </td>
                  </tr>
                  {expanded === i && (
                    <tr key={`${i}-exp`}>
                      <td></td>
                      <td colSpan={5} style={{ padding: "0 10px 10px", background: ss.bgRaised }}>
                        <div style={{ background: ss.bgBase, border: `1px solid ${ss.border}`, borderRadius: 6, padding: "10px 12px" }}>
                          <div style={{ fontSize: 11, color: ss.textSecondary, lineHeight: 1.7, marginBottom: 8 }}>{evt.message}</div>
                          <div style={{ padding: "5px 10px", background: "#090c10", borderRadius: 5, fontFamily: ss.fontMono, fontSize: 10 }}>
                            <span style={{ color: ss.accentBlue }}>PS&gt; </span>
                            <span style={{ color: ss.badgeOk }}>Get-EventLog -LogName {title.split(" ")[0]} -InstanceId {evt.eventId} -Newest 5 | Format-List</span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 10, padding: "7px 12px", background: "#090c10", border: `1px solid #1f2937`, borderRadius: 6, fontFamily: ss.fontMono, fontSize: 10, color: "#6e7681" }}>
        <span style={{ color: ss.accentBlue }}>PS&gt; </span>
        <span style={{ color: ss.badgeOk }}>{psCmd}</span>
      </div>
    </div>
  );
}

// ─── Application Logs ─────────────────────────────────────────
const APP_EVENTS: LogEntry[] = [
  { time: "05/25 09:14", level: "Error",       source: "Application Error",     eventId: 1000, message: "Faulting application: chrome.exe ver 124.0. Faulting module: ntdll.dll. Exception code: 0xc0000005." },
  { time: "05/25 08:30", level: "Warning",      source: ".NET Runtime",          eventId: 1026, message: ".NET Runtime version 4.8 detected a compatibility issue with application Acrobat.exe." },
  { time: "05/24 22:10", level: "Error",        source: "Application Error",     eventId: 1000, message: "Faulting application: OUTLOOK.EXE. Module: mso40ui.dll. Exception code: 0xc000041d." },
  { time: "05/24 16:20", level: "Error",        source: "Windows Error Reporting",eventId: 1001,"message": "Fault bucket 1234567890 type 5. App: outlook.exe. Failure hash: a1b2c3." },
  { time: "05/24 14:05", level: "Warning",      source: "VSS",                   eventId: 8194, message: "Volume Shadow Copy Service warning: unexpected error querying for the IVssWriterCallback interface." },
  { time: "05/24 10:00", level: "Information",  source: "MsiInstaller",          eventId: 1033, message: "Windows Installer installed product. Name: Git version 2.44.0. Version: 2.44.0." },
  { time: "05/23 18:15", level: "Error",        source: "ESENT",                 eventId: 489,  message: "svchost (4000) database engine attached to database SearchIndex.edb but the catalog is corrupted." },
];

export function ApplicationLogs() {
  return (
    <LogTable
      entries={APP_EVENTS}
      title="Application Logs"
      icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#58a6ff" strokeWidth="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>}
      psCmd="Get-EventLog -LogName Application -Newest 100 -EntryType Error,Warning | Select TimeGenerated,EntryType,Source,EventID,Message | Format-Table -AutoSize"
    />
  );
}

// ─── Network Logs ─────────────────────────────────────────────
const NET_EVENTS: LogEntry[] = [
  { time: "05/25 09:13", level: "Information",  source: "DHCP Client",           eventId: 50070, message: "IPv4 address lease obtained: 192.168.1.42 from DHCP server 192.168.1.1." },
  { time: "05/25 08:52", level: "Warning",       source: "TCPIP",                 eventId: 4198,  message: "A network address conflict was detected for IP address 192.168.1.42. The system will take corrective action." },
  { time: "05/25 07:30", level: "Information",   source: "DNS Client",            eventId: 1014,  message: "Name resolution for the name corp.local timed out after 2200 milliseconds." },
  { time: "05/24 22:05", level: "Error",         source: "TCPIP",                 eventId: 4199,  message: "The IP address conflict has not been resolved. This could affect network connectivity." },
  { time: "05/24 18:10", level: "Information",   source: "NetworkProfile",        eventId: 10000, message: "Network connected. Network name: Corp-Network. Network type: Domain. Connection changed to Domain." },
  { time: "05/24 14:30", level: "Warning",       source: "Netlogon",              eventId: 5719,  message: "NETLOGON: No domain controller is available for domain CORP due to the following: No logon servers available." },
];

export function NetworkLogs() {
  return (
    <LogTable
      entries={NET_EVENTS}
      title="Network Logs"
      icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#58a6ff" strokeWidth="2"><circle cx="12" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/><line x1="12" y1="8" x2="12" y2="14"/><line x1="12" y1="14" x2="5" y2="16"/><line x1="12" y1="14" x2="19" y2="16"/></svg>}
      psCmd="Get-WinEvent -LogName 'Microsoft-Windows-NetworkProfile/Operational','System' -MaxEvents 50 | Where-Object {$_.ProviderName -match 'TCPIP|DHCP|DNS|Netlogon'} | Format-Table -AutoSize"
    />
  );
}

// ─── System Files ─────────────────────────────────────────────
const SYSFILE_EVENTS: LogEntry[] = [
  { time: "05/25 07:15", level: "Information",  source: "Microsoft-Windows-SFC",  eventId: 12288, message: "Windows Resource Protection found corrupt files and successfully repaired them. Details in CBS.log at C:\\Windows\\Logs\\CBS\\CBS.log." },
  { time: "05/24 23:00", level: "Warning",       source: "WinlogonMSC",           eventId: 6,     message: "System file checker found: C:\\Windows\\System32\\drivers\\afd.sys - file is corrupt (SHA-256 hash mismatch)." },
  { time: "05/24 20:45", level: "Information",   source: "DISM",                  eventId: 7035,  message: "DISM RestoreHealth: Component store corruption was repaired successfully. See CBS.log for details." },
  { time: "05/23 15:30", level: "Error",         source: "VolSnap",               eventId: 25,    message: "The shadow copies of volume C: were aborted because of an I/O failure on volume C:." },
  { time: "05/22 09:00", level: "Information",   source: "Microsoft-Windows-WER", eventId: 1001,  message: "Windows Error Reporting: A problem with sfc.exe was detected. Fault hash: b2c3d4e5." },
];

export function SystemFiles() {
  return (
    <LogTable
      entries={SYSFILE_EVENTS}
      title="System Files"
      icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#58a6ff" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>}
      psCmd="Get-WinEvent -LogName 'Microsoft-Windows-SFC/Operational','Microsoft-Windows-DISM/Operational' -MaxEvents 50 | Format-Table -AutoSize"
    />
  );
}

// ─── Export Logs ──────────────────────────────────────────────
export function ExportLogs() {
  const { logs, addLog } = useEnvironment();
  const [exporting, setExporting] = useState(false);
  const [exported,  setExported]  = useState(false);

  async function handleExport(format: "CSV" | "TXT" | "JSON" | "HTML") {
    setExporting(true);
    addLog("log-info", `[EXPORT] Exporting session logs as ${format}…`);
    await new Promise((r) => setTimeout(r, 1000));
    // Tauri: await invoke("export_logs", { logs, format, path: "C:\\ShiroScout_Logs" })
    addLog("log-ok", `[OK] Logs exported as ${format} to C:\\ShiroScout_Logs\\`);
    setExported(true);
    setExporting(false);
    setTimeout(() => setExported(false), 3000);
  }

  async function handlePsExport() {
    setExporting(true);
    addLog("log-info", "[EXPORT] Collecting Windows Event Logs…");
    await new Promise((r) => setTimeout(r, 1400));
    addLog("log-ok", "[OK] Event logs exported to C:\\ShiroScout_Logs\\EventLogs\\");
    setExporting(false);
  }

  const formats = [
    { format: "CSV"  as const, icon: "📊", desc: "Comma-separated — opens in Excel"    },
    { format: "TXT"  as const, icon: "📄", desc: "Plain text — universal compatibility" },
    { format: "JSON" as const, icon: "🔧", desc: "JSON — for API integration"           },
    { format: "HTML" as const, icon: "🌐", desc: "HTML report — send via email"         },
  ];

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <div style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Export Logs
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Export session activity, event logs, and diagnostic data for ticket creation or archival
        </div>
      </div>

      {/* Session log export */}
      <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 16, marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: ss.textSecondary, marginBottom: 12, textTransform: "uppercase", letterSpacing: ".06em", display: "flex", alignItems: "center", gap: 6 }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
          Export Session Activity Log ({logs.length} entries)
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10 }}>
          {formats.map(({ format, icon, desc }) => (
            <button
              key={format}
              onClick={() => handleExport(format)}
              disabled={exporting}
              style={{
                padding: "12px", borderRadius: 8, textAlign: "center",
                background: exported ? ss.badgeOkBg : ss.bgRaised,
                border: `1px solid ${exported ? "rgba(63,185,80,.35)" : ss.border}`,
                cursor: exporting ? "wait" : "pointer",
                transition: "all .15s", fontFamily: ss.fontUI,
              }}
              onMouseEnter={(e) => { if (!exporting) { e.currentTarget.style.background = ss.bgActive; e.currentTarget.style.borderColor = "#444c56"; } }}
              onMouseLeave={(e) => { e.currentTarget.style.background = exported ? ss.badgeOkBg : ss.bgRaised; e.currentTarget.style.borderColor = exported ? "rgba(63,185,80,.35)" : ss.border; }}
            >
              <div style={{ fontSize: 24, marginBottom: 6 }}>{icon}</div>
              <div style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary, marginBottom: 3 }}>{format}</div>
              <div style={{ fontSize: 10, color: ss.textMuted }}>{desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Windows Event Log export */}
      <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 16, marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: ss.textSecondary, marginBottom: 12, textTransform: "uppercase", letterSpacing: ".06em" }}>
          Export Windows Event Logs (PowerShell)
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {[
            { label: "Export System Log",      cmd: "Get-EventLog -LogName System -Newest 500 | Export-Csv C:\\ShiroScout_Logs\\System.csv -NoTypeInformation" },
            { label: "Export Application Log", cmd: "Get-EventLog -LogName Application -Newest 500 | Export-Csv C:\\ShiroScout_Logs\\Application.csv -NoTypeInformation" },
            { label: "Export Security Log",    cmd: "Get-WinEvent -LogName Security -MaxEvents 500 | Export-Csv C:\\ShiroScout_Logs\\Security.csv -NoTypeInformation" },
            { label: "Export All + ZIP",       cmd: "Get-EventLog -LogName * | Export-Csv C:\\ShiroScout_Logs\\AllEvents.csv; Compress-Archive C:\\ShiroScout_Logs -DestinationPath C:\\ShiroScout_Logs.zip" },
          ].map(({ label, cmd }) => (
            <button
              key={label}
              onClick={() => { handlePsExport(); addLog("log-info", `[EXPORT] ${label}: ${cmd.substring(0, 50)}…`); }}
              disabled={exporting}
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "10px 12px", borderRadius: 6, textAlign: "left",
                background: ss.bgRaised, border: `1px solid ${ss.border}`,
                cursor: exporting ? "wait" : "pointer", fontFamily: ss.fontUI,
                transition: "all .12s",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = ss.bgActive; e.currentTarget.style.borderColor = "#444c56"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = ss.bgRaised; e.currentTarget.style.borderColor = ss.border; }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              <div>
                <div style={{ fontSize: 11, color: ss.textPrimary, fontWeight: 500 }}>{label}</div>
                <div style={{ fontSize: 9, color: ss.textMuted, fontFamily: ss.fontMono, marginTop: 2 }}>{cmd.substring(0, 50)}…</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Output path */}
      <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: ss.textSecondary, marginBottom: 8, textTransform: "uppercase", letterSpacing: ".06em" }}>
          Export Settings
        </div>
        {[
          { label: "Output Path",     value: "C:\\ShiroScout_Logs\\" },
          { label: "Include Timestamps", value: "Yes" },
          { label: "Compress Output",    value: "ZIP when > 10 MB" },
          { label: "Auto-attach to Ticket", value: "Enabled (ServiceNow)" },
        ].map(({ label, value }) => (
          <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 0", borderBottom: `1px solid ${ss.borderSubtle}` }}>
            <span style={{ fontSize: 11, color: ss.textSecondary }}>{label}</span>
            <span style={{ fontFamily: ss.fontMono, fontSize: 11, color: ss.textPrimary }}>{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
