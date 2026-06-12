import { useCallback, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { runPs, getUpdateHistory, getWuStatus } from "@/lib/tauri-commands";
import { exportToCsv } from "@/lib/export-utils";
import { useSortable } from "@/hooks/useSortable";

type UpdateStatus = "Installed" | "Pending" | "Failed" | "Downloading";
type ToolStatus = "idle" | "running" | "done" | "error";

interface WindowsUpdate {
  category: string;
  installedOn: string;
  kb: string;
  severity: "Critical" | "Important" | "Optional" | "Low";
  size: string;
  status: UpdateStatus;
  title: string;
}

const UPDATES: WindowsUpdate[] = [
  {
    kb: "KB5036980",
    title: "2024-05 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "312 MB",
    status: "Pending",
    installedOn: "—",
    severity: "Critical",
  },
  {
    kb: "KB5035537",
    title: "2024-05 Defender Platform Update",
    category: "Defender",
    size: "48 MB",
    status: "Pending",
    installedOn: "—",
    severity: "Important",
  },
  {
    kb: "KB5035942",
    title: "2024-04 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "298 MB",
    status: "Installed",
    installedOn: "04/09/2024",
    severity: "Critical",
  },
  {
    kb: "KB5034441",
    title: "2024-03 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "287 MB",
    status: "Installed",
    installedOn: "03/12/2024",
    severity: "Critical",
  },
  {
    kb: "KB5033375",
    title: "2024-02 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "275 MB",
    status: "Installed",
    installedOn: "02/13/2024",
    severity: "Critical",
  },
  {
    kb: "KB5032288",
    title: "2024-01 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "268 MB",
    status: "Installed",
    installedOn: "01/09/2024",
    severity: "Critical",
  },
  {
    kb: "KB5031455",
    title: ".NET Framework 3.5 and 4.8.1 Update",
    category: ".NET Framework",
    size: "22 MB",
    status: "Installed",
    installedOn: "11/14/2023",
    severity: "Important",
  },
  {
    kb: "KB5028997",
    title: "Windows Recovery Environment Update",
    category: "Update",
    size: "14 MB",
    status: "Failed",
    installedOn: "—",
    severity: "Important",
  },
  {
    kb: "KB5029263",
    title: "2024-01 Optional Quality Update",
    category: "Optional",
    size: "156 MB",
    status: "Installed",
    installedOn: "01/23/2024",
    severity: "Optional",
  },
];

function SeverityBadge({ severity }: { severity: WindowsUpdate["severity"] }) {
  const map = {
    Critical: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Important: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    Optional: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
    Low: { bg: ss.bgRaised, color: ss.textMuted },
  };
  const { bg, color } = map[severity];
  return (
    <span
      style={{
        padding: "2px 7px",
        borderRadius: 10,
        fontSize: 9,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      {severity}
    </span>
  );
}

function StatusBadge({ status }: { status: UpdateStatus }) {
  const map = {
    Installed: { bg: ss.badgeOkBg, color: ss.badgeOk },
    Pending: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    Failed: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Downloading: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
  };
  const { bg, color } = map[status];
  return (
    <span
      style={{
        padding: "2px 7px",
        borderRadius: 10,
        fontSize: 9,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      {status}
    </span>
  );
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: tool button with multiple status states
function ToolBtn({
  label,
  cmd,
  status,
  onRun,
  variant = "default",
}: {
  label: string;
  cmd: string;
  status: ToolStatus;
  onRun: (l: string, c: string) => void;
  variant?: "default" | "success" | "warning" | "danger";
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone = status === "done";
  const hoverMap = {
    default: { bg: ss.bgActive, color: ss.textPrimary, border: "#444c56" },
    success: {
      bg: ss.badgeOkBg,
      color: ss.badgeOk,
      border: "rgba(63,185,80,.35)",
    },
    warning: {
      bg: ss.badgeWarnBg,
      color: ss.badgeWarn,
      border: "rgba(210,153,34,.35)",
    },
    danger: {
      bg: ss.badgeErrBg,
      color: ss.badgeErr,
      border: "rgba(248,81,73,.35)",
    },
  };
  const hc = hoverMap[variant];
  return (
    <button
      disabled={isRunning}
      onClick={() => !isRunning && onRun(label, cmd)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        width: "100%",
        padding: "7px 9px",
        marginBottom: 5,
        background: isRunning
          ? ss.bgActive
          : isDone
            ? ss.badgeOkBg
            : hov
              ? hc.bg
              : ss.bgRaised,
        border: `1px solid ${isRunning ? ss.accentBlueBorder : isDone ? "rgba(63,185,80,.35)" : hov ? hc.border : ss.border}`,
        borderRadius: 6,
        fontSize: 11,
        cursor: isRunning ? "wait" : "pointer",
        color: isRunning
          ? ss.accentBlue
          : isDone
            ? ss.badgeOk
            : hov
              ? hc.color
              : ss.textSecondary,
        transition: "all .12s",
        fontFamily: ss.fontUI,
      }}
      type="button"
    >
      {isRunning ? (
        <svg
          fill="none"
          height="11"
          stroke={ss.accentBlue}
          strokeWidth="2.5"
          style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="11"
        >
          <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
          <polyline points="21 3 21 9 15 9" />
        </svg>
      ) : isDone ? (
        <svg
          fill="none"
          height="11"
          stroke={ss.badgeOk}
          strokeWidth="2.5"
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="11"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : (
        <svg
          fill="none"
          height="11"
          stroke="currentColor"
          strokeWidth="2"
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="11"
        >
          <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
      )}
      {label}
    </button>
  );
}

interface WuSettings {
  activeHours: string;
  autoUpdate: string;
  deliveryOpt: string;
  lastCheck: string;
  lastInstall: string;
}

const INITIAL_WU_SETTINGS: WuSettings = {
  autoUpdate: "…",
  lastCheck: "…",
  lastInstall: "…",
  activeHours: "…",
  deliveryOpt: "…",
};

export default function WindowsUpdate() {
  const { addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const [updates, setUpdates] = useState<WindowsUpdate[]>(UPDATES);
  const [wuSettings, setWuSettings] = useState<WuSettings>(INITIAL_WU_SETTINGS);
  const [moduleMissing, setModuleMissing] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const history = await getUpdateHistory();
        const arr: WindowsUpdate[] = history.map((u) => ({
          kb: u.kb,
          title: u.title,
          category: u.category,
          size: "—",
          status: u.installed ? ("Installed" as const) : ("Pending" as const),
          installedOn: u.date || "—",
          severity: ("Important" as const),
        }));
        setUpdates(arr);
      } catch {
        /* keep mock */
      }
    }
    load();
  }, []);

  useEffect(() => {
    async function loadSettings() {
      try {
        const s = await getWuStatus();
        setWuSettings({
          autoUpdate: "Automatic (Default)",
          lastCheck: s.LastChecked || "…",
          lastInstall: s.LastInstalled || "…",
          activeHours: "…",
          deliveryOpt: "Enabled (Default)",
        });
      } catch {
        /* keep defaults */
      }
    }
    loadSettings();
  }, []);

  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return q
      ? updates.filter(
          (u) =>
            u.kb.toLowerCase().includes(q) ||
            u.title.toLowerCase().includes(q) ||
            u.category.toLowerCase().includes(q) ||
            u.severity.toLowerCase().includes(q) ||
            u.status.toLowerCase().includes(q),
        )
      : updates;
  }, [updates, search]);

  const { sorted, sortBy, sortDir: _sortDir, toggleSort, indicator } = useSortable(
    filtered,
    "installedOn",
    "desc",
  );

  const pendingCount = filtered.filter((u) => u.status === "Pending").length;
  const failedCount = filtered.filter((u) => u.status === "Failed").length;
  const installedCount = filtered.filter((u) => u.status === "Installed").length;

  const setStatus = useCallback((name: string, status: ToolStatus) => {
    setTools((prev) => ({ ...prev, [name]: status }));
  }, []);

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      setStatus(label, "running");
      addLog("log-info", `[WU] ${label}: ${cmd.slice(0, 55)}…`);
      try {
        const result = await runPs(cmd, undefined, 180);
        if (!result.success) {
          throw new Error(result.stderr?.split("\n")[0] || "Command failed");
        }

        // Check if PS returned a module-missing sentinel
        if (result.stdout) {
          try {
            const parsed = JSON.parse(result.stdout.trim()) as {
              error?: string;
            };
            if (parsed.error === "PSWindowsUpdate module not installed") {
              setModuleMissing(true);
              setStatus(label, "idle");
              addLog(
                "log-warn",
                "[WindowsUpdate] PSWindowsUpdate module not installed"
              );
              return;
            }
          } catch {
            // stdout was not JSON — that's fine, not every command returns JSON
          }
        }

        setStatus(label, "done");
        addLog("log-ok", `[OK] ${label} completed (${result.duration_ms}ms)`);
        setTimeout(() => setStatus(label, "idle"), 5000);
      } catch (err) {
        setStatus(label, "error");
        addLog(
          "log-err",
          `[ERR] ${label}: ${err instanceof Error ? err.message : String(err)}`
        );
        setTimeout(() => setStatus(label, "idle"), 6000);
      }
    },
    [addLog, setStatus]
  );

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
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            Windows Update
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Update history, pending patches, and Windows Update repair tools
          </div>
        </div>
        <button
          onClick={() =>
            exportToCsv(
              updates.map((u) => ({
                KB: u.kb,
                Title: u.title,
                Category: u.category,
                Size: u.size,
                Severity: u.severity,
                Status: u.status,
                "Installed On": u.installedOn,
              })),
              "windows-updates.csv",
            )
          }
          style={{
            padding: "5px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
          }}
          title="Export as CSV"
        >
          Export CSV
        </button>
      </div>

      {/* Pending alert */}
      {pendingCount > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            marginBottom: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.3)",
            borderRadius: 8,
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: ss.ledYellow,
              boxShadow: `0 0 6px ${ss.ledYellowGlow}`,
              flexShrink: 0,
            }}
          />
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledYellow }}>
              {pendingCount} update{pendingCount > 1 ? "s" : ""} pending —
              including{" "}
              {
                updates.filter(
                  (u) => u.status === "Pending" && u.severity === "Critical"
                ).length
              }{" "}
              Critical
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Last check: Today 08:00 AM · Next scheduled: Tomorrow 03:00 AM
            </div>
          </div>
        </div>
      )}

      {/* PSWindowsUpdate module missing banner */}
      {moduleMissing && (
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            padding: "12px 14px",
            marginBottom: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.3)",
            borderRadius: 8,
          }}
        >
          <svg
            fill="none"
            height="14"
            stroke={ss.badgeWarn}
            strokeWidth="2"
            style={{ flexShrink: 0, marginTop: 1 }}
            viewBox="0 0 24 24"
            width="14"
          >
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" x2="12" y1="9" y2="13" />
            <line x1="12" x2="12.01" y1="17" y2="17" />
          </svg>
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: ss.badgeWarn,
                marginBottom: 4,
              }}
            >
              PSWindowsUpdate module not installed
            </div>
            <div
              style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 6 }}
            >
              Run the following command in an elevated PowerShell, then refresh:
            </div>
            <div
              style={{
                fontFamily: ss.fontMono,
                fontSize: 11,
                color: ss.textPrimary,
                background: "#090c10",
                border: `1px solid ${ss.border}`,
                borderRadius: 5,
                padding: "6px 10px",
                userSelect: "text",
              }}
            >
              Install-Module PSWindowsUpdate -Force
            </div>
          </div>
        </div>
      )}

      <div
        style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: 12 }}
      >
        {/* Update list */}
        <div>
          {/* Search */}
          <div style={{ position: "relative", marginBottom: 10, maxWidth: 320 }}>
            <svg
              fill="none"
              height="12"
              stroke={ss.textMuted}
              strokeWidth="2"
              style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
              viewBox="0 0 24 24"
              width="12"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" x2="16.65" y1="21" y2="16.65" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search updates…"
              style={{
                width: "100%",
                padding: "6px 10px 6px 26px",
                fontSize: 11,
                fontFamily: ss.fontUI,
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 5,
                color: ss.textPrimary,
                outline: "none",
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* Stats */}
          <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
            {[
              {
                label: "Pending",
                count: pendingCount,
                color: ss.badgeWarn,
                bg: ss.badgeWarnBg,
              },
              {
                label: "Failed",
                count: failedCount,
                color: ss.badgeErr,
                bg: ss.badgeErrBg,
              },
              {
                label: "Installed",
                count: installedCount,
                color: ss.badgeOk,
                bg: ss.badgeOkBg,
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
                  {([
                    ["KB Article", "kb"],
                    ["Title", "title"],
                    ["Category", "category"],
                    ["Size", "size"],
                    ["Severity", "severity"],
                    ["Status", "status"],
                    ["Date", "installedOn"],
                  ] as [string, string][]).map(([label, field]) => (
                    <th
                      key={field}
                      onClick={() => toggleSort(field)}
                      style={{
                        padding: "7px 10px",
                        textAlign: "left",
                        fontSize: 10,
                        fontWeight: 600,
                        color: sortBy === field ? ss.accentBlue : ss.textMuted,
                        textTransform: "uppercase",
                        letterSpacing: ".06em",
                        borderBottom: `1px solid ${ss.border}`,
                        cursor: "pointer",
                        userSelect: "none",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {label}{indicator(field)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((u) => (
                  <tr key={u.kb}>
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
                        }}
                      >
                        {u.kb}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                        maxWidth: 260,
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
                        {u.title}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span style={{ fontSize: 10, color: ss.textSecondary }}>
                        {u.category}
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
                        {u.size}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <SeverityBadge severity={u.severity} />
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <StatusBadge status={u.status} />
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
                        {u.installedOn}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Tools panel */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.textMuted,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
              }}
            >
              Update Tools
            </div>
            <ToolBtn
              cmd="Get-WindowsUpdate -AcceptAll"
              label="Check for Updates"
              onRun={runTool}
              status={tools["Check for Updates"] ?? "idle"}
              variant="success"
            />
            <ToolBtn
              cmd="Install-WindowsUpdate -AcceptAll -AutoReboot"
              label="Install Pending"
              onRun={runTool}
              status={tools["Install Pending"] ?? "idle"}
              variant="warning"
            />
            <ToolBtn
              cmd="Get-HotFix | Sort InstalledOn -Desc | Select HotFixID,Description,InstalledOn"
              label="List Installed KBs"
              onRun={runTool}
              status={tools["List Installed KBs"] ?? "idle"}
            />
            <ToolBtn
              cmd="Stop-Service wuauserv,bits -Force; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -EA 0; Start-Service wuauserv,bits"
              label="Clear WU Cache"
              onRun={runTool}
              status={tools["Clear WU Cache"] ?? "idle"}
              variant="warning"
            />
            <ToolBtn
              cmd="net stop wuauserv; net stop cryptsvc; net stop bits; net stop msiserver; net start wuauserv; net start cryptsvc; net start bits"
              label="Reset WU Components"
              onRun={runTool}
              status={tools["Reset WU Components"] ?? "idle"}
              variant="warning"
            />
            <ToolBtn
              cmd="Get-WindowsUpdateLog -LogPath C:\\WULog.txt"
              label="WU Diagnostics"
              onRun={runTool}
              status={tools["WU Diagnostics"] ?? "idle"}
            />
            <ToolBtn
              cmd="wusa /uninstall /kb:5028997 /quiet /norestart"
              label="Rollback KB5028997"
              onRun={runTool}
              status={tools["Rollback KB5028997"] ?? "idle"}
              variant="danger"
            />
          </div>

          {/* Last check info */}
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.textMuted,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
              }}
            >
              Update Settings
            </div>
            {[
              { label: "Auto Update", value: wuSettings.autoUpdate },
              { label: "Last Check", value: wuSettings.lastCheck },
              { label: "Last Installed", value: wuSettings.lastInstall },
              { label: "Active Hours", value: wuSettings.activeHours },
              { label: "Delivery Opt.", value: wuSettings.deliveryOpt },
            ].map(({ label, value }) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "4px 0",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                <span style={{ fontSize: 11, color: ss.textSecondary }}>
                  {label}
                </span>
                <span
                  style={{
                    fontFamily: ss.fontMono,
                    fontSize: 10,
                    color: ss.textPrimary,
                  }}
                >
                  {value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

    </div>
  );
}
