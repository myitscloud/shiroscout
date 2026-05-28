import { Fragment, useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { runPs } from "@/lib/tauri-commands";

type StartupStatus = "Enabled" | "Disabled";
type Impact = "High" | "Medium" | "Low" | "Not Measured";
type Location = "HKCU Run" | "HKLM Run" | "Startup Folder" | "Task Scheduler";

interface StartupEntry {
  command: string;
  impact: Impact;
  location: Location;
  name: string;
  publisher: string;
  status: StartupStatus;
  user: string;
}

// Disabled-byte marker for StartupApproved registry (byte[0]=3 = disabled, byte[0]=2 = enabled)
const STARTUP_APPROVED_HKCU =
  "HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";

function ImpactBadge({ impact }: { impact: Impact }) {
  const map: Record<Impact, { bg: string; color: string }> = {
    High: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Medium: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    Low: { bg: ss.badgeOkBg, color: ss.badgeOk },
    "Not Measured": { bg: ss.bgRaised, color: ss.textMuted },
  };
  const { bg, color } = map[impact];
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
      {impact}
    </span>
  );
}

function LocationBadge({ location }: { location: Location }) {
  const colorMap: Record<Location, string> = {
    "HKCU Run": ss.accentBlue,
    "HKLM Run": ss.badgePurple,
    "Startup Folder": ss.badgeWarn,
    "Task Scheduler": ss.badgeInfo,
  };
  return (
    <span
      style={{
        fontSize: 9,
        padding: "1px 6px",
        borderRadius: 8,
        fontFamily: ss.fontMono,
        fontWeight: 600,
        background: ss.bgRaised,
        color: colorMap[location],
        border: `1px solid ${ss.border}`,
      }}
    >
      {location}
    </span>
  );
}

export default function Startup() {
  const { addLog } = useEnvironment();
  const [entries, setEntries] = useState<StartupEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const loadStartup = useCallback(async () => {
    setEntries([]);
    setLoading(true);
    try {
      // Fetch startup entries and their approved/disabled status
      const ps = `
$approved = @{}
@('HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run',
  'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run',
  'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run32') |
  ForEach-Object {
    $regPath = $_
    if (Test-Path $regPath) {
      $regKey = Get-Item $regPath -ErrorAction SilentlyContinue
      if ($regKey) {
        $regKey.Property | ForEach-Object {
          $propName = $_
          $val = $regKey.GetValue($propName)
          $approved[$propName] = if ($val -and $val[0] -eq 3) { 'Disabled' } else { 'Enabled' }
        }
      }
    }
  }
Get-CimInstance Win32_StartupCommand |
  Select-Object Name,Command,Location,User |
  ForEach-Object {
    $s = if ($approved.ContainsKey($_.Name)) { $approved[$_.Name] } else { 'Enabled' }
    [PSCustomObject]@{ Name=$_.Name; Command=$_.Command; Location=$_.Location; User=$_.User; Status=$s }
  } | ConvertTo-Json -Compress -Depth 2`.trim();
      const r = await runPs(ps, undefined, 20);
      if (!(r.success && r.stdout)) {
        addLog("log-warn", "[STARTUP] Could not load startup entries");
        return;
      }
      const raw = JSON.parse(r.stdout.trim());
      const arr: Array<{
        Name: string;
        Command: string;
        Location: string;
        User: string;
        Status: string;
      }> = Array.isArray(raw) ? raw : [raw];
      const locationMap = (loc: string): Location => {
        if (loc.includes("HKCU")) {
          return "HKCU Run";
        }
        if (loc.includes("HKLM")) {
          return "HKLM Run";
        }
        if (loc.includes("Startup")) {
          return "Startup Folder";
        }
        return "HKLM Run";
      };
      setEntries(
        arr
          .filter((e) => e.Name)
          .map((e) => ({
            name: e.Name,
            publisher: "",
            command: e.Command ?? "",
            status: (e.Status === "Disabled"
              ? "Disabled"
              : "Enabled") as StartupStatus,
            impact: "Not Measured" as const,
            location: locationMap(e.Location ?? ""),
            user: e.User ?? "All",
          }))
      );
      addLog("log-ok", `[STARTUP] Loaded ${arr.length} startup entries`);
    } catch (err) {
      addLog(
        "log-err",
        `[ERR] Failed to load startup entries: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    loadStartup();
  }, [loadStartup]);

  const enabledCount = entries.filter((e) => e.status === "Enabled").length;
  const disabledCount = entries.filter((e) => e.status === "Disabled").length;
  const highCount = entries.filter(
    (e) => e.impact === "High" && e.status === "Enabled"
  ).length;

  async function toggleEntry(entry: StartupEntry) {
    setToggling(entry.name);
    const newStatus: StartupStatus =
      entry.status === "Enabled" ? "Disabled" : "Enabled";
    addLog(
      "log-info",
      `[STARTUP] ${newStatus === "Disabled" ? "Disabling" : "Enabling"} ${entry.name}…`
    );

    // Escape single-quotes in the name for use inside PS string literals
    const safeName = entry.name.replace(/'/g, "''");

    let cmd = "";
    if (entry.location === "Task Scheduler") {
      cmd =
        newStatus === "Disabled"
          ? `Disable-ScheduledTask -TaskName '${safeName}' -ErrorAction SilentlyContinue`
          : `Enable-ScheduledTask -TaskName '${safeName}' -ErrorAction SilentlyContinue`;
    } else {
      // Use StartupApproved registry — non-destructive disable/enable
      // byte[0]=3 disables, byte[0]=2 enables; remaining 11 bytes are zero
      const approvedPath =
        entry.location === "HKCU Run"
          ? STARTUP_APPROVED_HKCU
          : "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";
      const bytes =
        newStatus === "Disabled"
          ? "([byte[]](0x03,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00))"
          : "([byte[]](0x02,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00))";
      cmd = `if (-not (Test-Path '${approvedPath}')) { New-Item -Path '${approvedPath}' -Force | Out-Null }; Set-ItemProperty -Path '${approvedPath}' -Name '${safeName}' -Value ${bytes} -ErrorAction Stop`;
    }

    try {
      const result = await runPs(cmd, undefined, 10);
      if (!result.success) {
        throw new Error(result.stderr?.split("\n")[0] || "Command failed");
      }
      setEntries((prev) =>
        prev.map((e) =>
          e.name === entry.name ? { ...e, status: newStatus } : e
        )
      );
      addLog(
        "log-ok",
        `[OK] ${entry.name} ${newStatus.toLowerCase()} at startup`
      );
    } catch (err) {
      addLog(
        "log-err",
        `[ERR] Toggle startup failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setToggling(null);
    }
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
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            Startup Programs
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Manage programs that run at Windows startup — click row for details
          </div>
        </div>
        <button
          disabled={loading}
          onClick={() => loadStartup()}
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
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {/* High impact warning */}
      {highCount > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "9px 14px",
            marginBottom: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.3)",
            borderRadius: 8,
          }}
        >
          <div
            style={{
              width: 9,
              height: 9,
              borderRadius: "50%",
              background: ss.ledYellow,
              boxShadow: `0 0 5px ${ss.ledYellowGlow}`,
              flexShrink: 0,
            }}
          />
          <div style={{ fontSize: 12, color: ss.ledYellow }}>
            {highCount} high-impact startup item{highCount > 1 ? "s" : ""}{" "}
            enabled — consider disabling unused apps to improve boot time
          </div>
        </div>
      )}

      {/* Stats */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        {[
          {
            label: "Enabled",
            count: enabledCount,
            color: ss.badgeOk,
            bg: ss.badgeOkBg,
          },
          {
            label: "Disabled",
            count: disabledCount,
            color: ss.textMuted,
            bg: ss.bgRaised,
          },
          {
            label: "High Impact",
            count: highCount,
            color: ss.badgeErr,
            bg: ss.badgeErrBg,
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
            <tr style={{ background: ss.bgRaised }}>
              <th style={{ width: 28 }} />
              {[
                "Program",
                "Publisher",
                "Impact",
                "Location",
                "User",
                "Status",
                "Toggle",
              ].map((h) => (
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
            {loading && entries.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  style={{
                    padding: "32px 20px",
                    textAlign: "center",
                    color: ss.textMuted,
                    fontSize: 12,
                  }}
                >
                  Loading startup entries…
                </td>
              </tr>
            )}
            {!loading && entries.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  style={{
                    padding: "32px 20px",
                    textAlign: "center",
                    color: ss.textMuted,
                    fontSize: 12,
                  }}
                >
                  No startup entries found. Click Refresh to reload.
                </td>
              </tr>
            )}
            {entries.map((entry) => (
              <Fragment key={entry.name}>
                <tr
                  onClick={() =>
                    setExpanded(expanded === entry.name ? null : entry.name)
                  }
                  style={{
                    cursor: "pointer",
                    opacity: entry.status === "Disabled" ? 0.6 : 1,
                  }}
                >
                  <td
                    style={{
                      width: 28,
                      padding: "7px 6px 7px 10px",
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
                          expanded === entry.name
                            ? "rotate(90deg)"
                            : "rotate(0)",
                        transition: "transform .15s",
                      }}
                      viewBox="0 0 24 24"
                      width="10"
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </td>
                  <td
                    style={{
                      padding: "7px 10px",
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
                      {entry.name}
                    </div>
                  </td>
                  <td
                    style={{
                      padding: "7px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <span style={{ fontSize: 11, color: ss.textSecondary }}>
                      {entry.publisher}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: "7px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <ImpactBadge impact={entry.impact} />
                  </td>
                  <td
                    style={{
                      padding: "7px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <LocationBadge location={entry.location} />
                  </td>
                  <td
                    style={{
                      padding: "7px 10px",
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
                      {entry.user}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: "7px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "2px 8px",
                        borderRadius: 20,
                        fontSize: 10,
                        fontWeight: 600,
                        fontFamily: ss.fontMono,
                        background:
                          entry.status === "Enabled"
                            ? ss.badgeOkBg
                            : ss.bgRaised,
                        color:
                          entry.status === "Enabled"
                            ? ss.badgeOk
                            : ss.textMuted,
                      }}
                    >
                      <div
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: "50%",
                          background:
                            entry.status === "Enabled"
                              ? ss.badgeOk
                              : ss.textMuted,
                        }}
                      />
                      {entry.status}
                    </span>
                  </td>
                  <td
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      padding: "7px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <button
                      disabled={toggling === entry.name}
                      onClick={() => toggleEntry(entry)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "4px 10px",
                        borderRadius: 5,
                        background:
                          entry.status === "Enabled"
                            ? ss.badgeErrBg
                            : ss.badgeOkBg,
                        border: `1px solid ${entry.status === "Enabled" ? "rgba(248,81,73,.35)" : "rgba(63,185,80,.35)"}`,
                        color:
                          entry.status === "Enabled" ? ss.badgeErr : ss.badgeOk,
                        fontSize: 10,
                        cursor: toggling === entry.name ? "wait" : "pointer",
                        fontFamily: ss.fontUI,
                        transition: "all .12s",
                      }}
                    >
                      {toggling === entry.name ? (
                        <svg
                          fill="none"
                          height="9"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          style={{ animation: "ss-spin .8s linear infinite" }}
                          viewBox="0 0 24 24"
                          width="9"
                        >
                          <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                          <polyline points="21 3 21 9 15 9" />
                        </svg>
                      ) : entry.status === "Enabled" ? (
                        "Disable"
                      ) : (
                        "Enable"
                      )}
                    </button>
                  </td>
                </tr>
                {expanded === entry.name && (
                  <tr key={`${entry.name}-exp`}>
                    <td />
                    <td
                      colSpan={7}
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
                            fontSize: 10,
                            color: ss.textMuted,
                            marginBottom: 4,
                          }}
                        >
                          Command / Path
                        </div>
                        <div
                          style={{
                            fontFamily: ss.fontMono,
                            fontSize: 10,
                            color: ss.textPrimary,
                            wordBreak: "break-all",
                            marginBottom: 8,
                          }}
                        >
                          {entry.command}
                        </div>
                        <div
                          style={{
                            padding: "6px 10px",
                            background: "#090c10",
                            borderRadius: 5,
                            fontFamily: ss.fontMono,
                            fontSize: 10,
                          }}
                        >
                          <span style={{ color: ss.accentBlue }}>PS&gt; </span>
                          <span style={{ color: ss.badgeOk }}>
                            Get-CimInstance Win32_StartupCommand | Where Name
                            -eq "{entry.name}" | Format-List
                          </span>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* PS hint */}
      <div
        style={{
          marginTop: 10,
          padding: "7px 12px",
          background: ss.bgBase,
          border: `1px solid ${ss.borderSubtle}`,
          borderRadius: 6,
          fontFamily: ss.fontMono,
          fontSize: 10,
          color: ss.textMuted,
        }}
      >
        <span style={{ color: ss.accentBlue }}>PS&gt; </span>
        <span style={{ color: ss.badgeOk }}>
          Get-CimInstance Win32_StartupCommand | Select
          Name,Command,Location,User | Format-Table -AutoSize
        </span>
      </div>
    </div>
  );
}
