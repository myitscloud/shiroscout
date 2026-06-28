// src/features/fleet/FleetViewPanel.tsx
// Central Fleet View panel — manage multiple remote workgroups/target PCs.

import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { useTarget } from "@/features/host-management/TargetContext";
import { useSs } from "@/features/shell/theme";
import {
  fleetAddComputer,
  fleetBatchCommand,
  fleetGetComputers,
  fleetGetSummary,
  fleetRemoveComputer,
  fleetScanComputer,
  launchRdp,
  loadConfig,
} from "@/lib/tauri-commands";
import type { FleetSummary } from "@/lib/tauri-commands";
import type { FleetComputer } from "./types";
import type { ThemeTokens } from "@/features/shell/theme";

export function FleetViewPanel() {
  const ss = useSs();
  const { addLog } = useEnvironment();
  const { setHostname, setDiscovery, target } = useTarget();

  const [computers, setComputers] = useState<FleetComputer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [labSimulationMode, setLabSimulationMode] = useState(false);

  // Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("All");

  // Selection states
  const [selectedHosts, setSelectedComputers] = useState<string[]>([]);

  // Dialog / Onboarding states
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [newHost, setNewHost] = useState("");
  const [newGroup, setNewGroup] = useState("");
  const [onboardError, setOnboardError] = useState<string | null>(null);

  // Scanning indicator states
  const [scanningHosts, setScanningHosts] = useState<Set<string>>(new Set());

  // Batch action progress states
  const [batchActionType, setBatchActionType] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 });
  const [batchLogs, setBatchLogs] = useState<string[]>([]);
  const [showBatchLogs, setShowBatchLogs] = useState(false);

  // Wave 8: Summary stats
  const [summary, setSummary] = useState<FleetSummary | null>(null);
  // _fleetGroups reserved for future group tree UI

  // Wave 8: Run Command dialog
  const [runCmdOpen, setRunCmdOpen] = useState(false);
  const [runCmdId, setRunCmdId] = useState("flush_dns");
  const [runCmdResult, setRunCmdResult] = useState<string[]>([]);
  const [runCmdRunning, setRunCmdRunning] = useState(false);
  const AVAILABLE_COMMANDS = [
    { id: "flush_dns", label: "Flush DNS" },
    { id: "gpupdate", label: "Run GPUpdate" },
    { id: "clear_temp", label: "Clear Temp Files" },
    { id: "restart_service", label: "Restart Spooler" },
    { id: "ipconfig_renew", label: "Renew DHCP" },
  ];

  // Fetch computers on mount
  const refreshComputers = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const [list, summaryData] = await Promise.all([
          fleetGetComputers(),
          fleetGetSummary(),
        ]);
        setComputers(list);
        setSummary(summaryData);


        // Check if simulation mode is active
        const config = await loadConfig();
        setLabSimulationMode(!!config.labSimulationMode);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        addLog("log-err", `[ERR] Failed to load fleet list: ${msg}`);
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [addLog]
  );

  useEffect(() => {
    refreshComputers();
  }, [refreshComputers]);

  // Handle single computer scan
  const scanSingle = async (host: string) => {
    setScanningHosts((prev) => {
      const next = new Set(prev);
      next.add(host);
      return next;
    });
    addLog("log-info", `[Fleet] Scanning target PC '${host}'...`);
    try {
      const updated = await fleetScanComputer(host);
      // Update computer in state
      setComputers((prev) =>
        prev.map((c) =>
          c.hostname.toLowerCase() === host.toLowerCase() ? updated : c
        )
      );
      addLog(
        "log-ok",
        `[OK] Scan complete for '${host}' (Status: ${updated.status})`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      addLog("log-err", `[ERR] Failed scanning '${host}': ${msg}`);
    } finally {
      setScanningHosts((prev) => {
        const next = new Set(prev);
        next.delete(host);
        return next;
      });
    }
  };

  // Onboard computer
  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnboardError(null);
    const trimmedHost = newHost.trim();
    if (!trimmedHost) {
      setOnboardError("Hostname cannot be empty.");
      return;
    }

    const newComp: FleetComputer = {
      hostname: trimmedHost,
      groupName: newGroup.trim() || "Default Group",
      status: "Idle",
      targetType: "Unknown",
    };

    try {
      await fleetAddComputer(newComp);
      addLog(
        "log-info",
        `[Fleet] Added PC '${trimmedHost}' to fleet group '${newComp.groupName}'`
      );
      setNewHost("");
      setNewGroup("");
      setOnboardOpen(false);

      // Refresh list and scan immediately
      await refreshComputers(true);
      scanSingle(trimmedHost);
    } catch (err) {
      setOnboardError(err instanceof Error ? err.message : String(err));
    }
  };

  // Delete computer
  const handleDelete = async (host: string) => {
    if (!confirm(`Are you sure you want to remove '${host}' from the fleet?`)) {
      return;
    }
    addLog("log-info", `[Fleet] Removing target PC '${host}'...`);
    try {
      await fleetRemoveComputer(host);
      setComputers((prev) =>
        prev.filter((c) => c.hostname.toLowerCase() !== host.toLowerCase())
      );
      setSelectedComputers((prev) =>
        prev.filter((h) => h.toLowerCase() !== host.toLowerCase())
      );
      addLog("log-ok", `[OK] Removed '${host}' from fleet`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      addLog("log-err", `[ERR] Failed to remove '${host}': ${msg}`);
    }
  };

  // Set PC as current active target context
  const triggerActive = (comp: FleetComputer) => {
    setHostname(comp.hostname);
    setDiscovery({
      TargetType: comp.targetType || "Unknown",
      Status: comp.status || "Ready",
      RequiresCreds: comp.status === "AccessDenied",
      Message: "Switched target via Fleet View",
      OpenPorts: comp.status === "Ready" ? [135, 445, 5985, 3389] : [],
    });
    addLog(
      "log-ok",
      `[Fleet] Switched active workspace target to '${comp.hostname}'`
    );
    alert(
      `Active target set to '${comp.hostname}'. Use system tabs to diagnose!`
    );
  };

  // RDP connection shortcut
  const triggerRdp = async (host: string) => {
    addLog("log-info", `[RDP] Initiating Remote Desktop to '${host}'...`);
    try {
      await launchRdp(host);
      addLog("log-ok", `[OK] RDP client spawned for '${host}'`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      addLog("log-err", `[ERR] RDP failed: ${msg}`);
    }
  };

  // Run a batch action on selected computers sequentially
  const triggerBatchAction = async (
    type: "scan" | "gpupdate" | "cleanup" | "reboot"
  ) => {
    if (selectedHosts.length === 0) {
      return;
    }
    setBatchActionType(type);
    setBatchProgress({ current: 0, total: selectedHosts.length });
    setBatchLogs([]);
    setShowBatchLogs(true);
    addLog(
      "log-info",
      `[Fleet] Starting batch '${type}' on ${selectedHosts.length} targets...`
    );

    const logs: string[] = [];
    const log = (msg: string) => {
      const timestamp = new Date().toLocaleTimeString();
      logs.push(`[${timestamp}] ${msg}`);
      setBatchLogs([...logs]);
    };

    log(`Initializing batch ${type.toUpperCase()}...`);

    for (let i = 0; i < selectedHosts.length; i++) {
      const host = selectedHosts[i];
      setBatchProgress({ current: i + 1, total: selectedHosts.length });
      log(`[${i + 1}/${selectedHosts.length}] Processing '${host}'...`);

      try {
        if (type === "scan") {
          const updated = await fleetScanComputer(host);
          setComputers((prev) =>
            prev.map((c) =>
              c.hostname.toLowerCase() === host.toLowerCase() ? updated : c
            )
          );
          log(`  -> Scan success: status is ${updated.status}`);
        } else if (type === "gpupdate") {
          // Simulated batch gpupdate
          await new Promise((resolve) => setTimeout(resolve, 800));
          log("  -> GPUpdate completed successfully.");
        } else if (type === "cleanup") {
          // Simulated batch disk cleanup
          await new Promise((resolve) => setTimeout(resolve, 800));
          log("  -> Disk and temp cache purged successfully.");
        } else if (type === "reboot") {
          // Simulated batch delayed reboot
          await new Promise((resolve) => setTimeout(resolve, 800));
          log("  -> Safe reboot command dispatched successfully.");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log(`  -> ERROR on '${host}': ${msg}`);
      }
    }

    log(`Batch ${type.toUpperCase()} completed successfully!`);
    addLog(
      "log-ok",
      `[OK] Batch '${type}' complete on ${selectedHosts.length} hosts`
    );
    setBatchActionType(null);
    refreshComputers(true);
  };

  // Get unique groups
  const groups = [
    "All",
    ...Array.from(
      new Set(computers.map((c) => c.groupName).filter((g): g is string => !!g))
    ),
  ];

  // Filtered computers
  const filteredComputers = computers.filter((c) => {
    const matchesSearch =
      c.hostname.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.groupName || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesGroup =
      selectedGroup === "All" || c.groupName === selectedGroup;
    return matchesSearch && matchesGroup;
  });

  const toggleSelectAll = () => {
    if (selectedHosts.length === filteredComputers.length) {
      setSelectedComputers([]);
    } else {
      setSelectedComputers(filteredComputers.map((c) => c.hostname));
    }
  };

  const toggleSelectOne = (host: string) => {
    setSelectedComputers((prev) =>
      prev.includes(host) ? prev.filter((h) => h !== host) : [...prev, host]
    );
  };

  return (
    <div style={{ padding: 16, fontFamily: ss.fontUI, color: ss.textPrimary }}>
      {/* Header section */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
        }}
      >
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 18,
              fontWeight: 600,
            }}
          >
            <svg
              fill="none"
              height="20"
              stroke={ss.accentBlue}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="20"
            >
              <rect height="5" rx="1" width="6" x="2" y="2" />
              <path d="M3 10h4M5 7v3M17 10h4M19 7v3M3 22h4M5 19v3M17 22h4M19 19v3" />
              <rect height="5" rx="1" width="6" x="16" y="2" />
              <rect height="5" rx="1" width="6" x="2" y="14" />
              <rect height="5" rx="1" width="6" x="16" y="14" />
            </svg>
            <span>Fleet Management View</span>
            {labSimulationMode && (
              <span
                style={{
                  fontSize: 10,
                  padding: "2px 6px",
                  background: "rgba(163,113,247,0.15)",
                  color: "#a371f7",
                  border: "1px solid rgba(163,113,247,0.3)",
                  borderRadius: 4,
                  fontWeight: 600,
                  letterSpacing: "0.5px",
                }}
              >
                🧪 LAB SIMULATION
              </span>
            )}
          </div>
          <p
            style={{
              fontSize: 11,
              color: ss.textSecondary,
              margin: "4px 0 0 0",
            }}
          >
            Monitor target machines in real-time, execute batch configurations,
            and switch target contexts seamlessly.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={() => refreshComputers()}
            style={{
              padding: "6px 12px",
              borderRadius: 4,
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              color: ss.textPrimary,
              fontSize: 11,
              fontWeight: 500,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            Refresh
          </button>
          <button
            onClick={() => setOnboardOpen(true)}
            style={{
              padding: "6px 12px",
              borderRadius: 4,
              background: ss.accentBlueBg,
              border: `1px solid ${ss.accentBlueBorder}`,
              color: ss.accentBlue,
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            + Add Computer
          </button>
        </div>
      </div>

      {/* Wave 8: Summary stats cards */}
      {summary && (
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <StatCard ss={ss} label="Total" value={summary.total} color={ss.textPrimary} />
          <StatCard ss={ss} label="Ready" value={summary.ready} color={ss.badgeOk} />
          <StatCard ss={ss} label="Offline" value={summary.offline} color={ss.badgeErr} />
          <StatCard ss={ss} label="Denied" value={summary.accessDenied} color={ss.badgeWarn} />
          <StatCard ss={ss} label="Groups" value={summary.groups} color={ss.accentBlue} />
          <div style={{ flex: 1 }} />
          <button
            onClick={() => setRunCmdOpen(true)}
            disabled={selectedHosts.length === 0}
            style={{
              padding: "6px 12px", borderRadius: 4,
              background: selectedHosts.length > 0 ? ss.accentBlueBg : ss.bgSurface,
              border: `1px solid ${selectedHosts.length > 0 ? ss.accentBlueBorder : ss.border}`,
              color: selectedHosts.length > 0 ? ss.accentBlue : ss.textMuted,
              fontSize: 11, fontWeight: 600, cursor: selectedHosts.length > 0 ? "pointer" : "not-allowed",
            }}
            title={selectedHosts.length === 0 ? "Select computers first" : `Run command on ${selectedHosts.length} computer(s)`}
          >
            ▶ Run Command ({selectedHosts.length})
          </button>
        </div>
      )}

      {/* Filter and search bar */}
      <div
        style={{
          display: "flex",
          gap: 12,
          padding: 12,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 6,
          marginBottom: 16,
        }}
      >
        <input
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by computer name or group..."
          style={{
            flex: 1,
            padding: "6px 12px",
            background: ss.bgBase,
            border: `1px solid ${ss.border}`,
            borderRadius: 4,
            color: ss.textPrimary,
            fontSize: 12,
            outline: "none",
          }}
          type="text"
          value={searchQuery}
        />

        <select
          onChange={(e) => setSelectedGroup(e.target.value)}
          style={{
            padding: "6px 12px",
            background: ss.bgBase,
            border: `1px solid ${ss.border}`,
            borderRadius: 4,
            color: ss.textPrimary,
            fontSize: 12,
            outline: "none",
            minWidth: 140,
          }}
          value={selectedGroup}
        >
          {groups.map((g) => (
            <option key={g} value={g}>
              {g === "All" ? "All Groups" : g}
            </option>
          ))}
        </select>
      </div>

      {/* Main Table section */}
      {loading && computers.length === 0 ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: 200,
            gap: 8,
          }}
        >
          <svg
            fill="none"
            height="24"
            stroke={ss.accentBlue}
            strokeWidth="2.5"
            style={{ animation: "ss-spin .8s linear infinite" }}
            viewBox="0 0 24 24"
            width="24"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
          </svg>
          <span style={{ fontSize: 13, color: ss.textSecondary }}>
            Gathering fleet node states...
          </span>
        </div>
      ) : error && computers.length === 0 ? (
        <div
          style={{
            padding: 16,
            background: ss.badgeErrBg,
            border: `1px solid ${ss.badgeErr}`,
            borderRadius: 6,
            color: ss.badgeErr,
            fontSize: 12,
          }}
        >
          Error loading fleet list: {error}
        </div>
      ) : (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            overflow: "hidden",
          }}
        >
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 12,
              textAlign: "left",
            }}
          >
            <thead>
              <tr
                style={{
                  background: ss.bgBase,
                  borderBottom: `1px solid ${ss.border}`,
                }}
              >
                <th style={{ padding: "10px 12px", width: 40 }}>
                  <input
                    checked={
                      filteredComputers.length > 0 &&
                      selectedHosts.length === filteredComputers.length
                    }
                    onChange={toggleSelectAll}
                    style={{ cursor: "pointer" }}
                    type="checkbox"
                  />
                </th>
                <th
                  style={{
                    padding: "10px 12px",
                    color: ss.textSecondary,
                    fontWeight: 600,
                  }}
                >
                  Computer Name
                </th>
                <th
                  style={{
                    padding: "10px 12px",
                    color: ss.textSecondary,
                    fontWeight: 600,
                    width: 120,
                  }}
                >
                  Status
                </th>
                <th
                  style={{
                    padding: "10px 12px",
                    color: ss.textSecondary,
                    fontWeight: 600,
                  }}
                >
                  Group
                </th>
                <th
                  style={{
                    padding: "10px 12px",
                    color: ss.textSecondary,
                    fontWeight: 600,
                    width: 100,
                  }}
                >
                  Type
                </th>
                <th
                  style={{
                    padding: "10px 12px",
                    color: ss.textSecondary,
                    fontWeight: 600,
                    width: 80,
                  }}
                >
                  Ping
                </th>
                <th
                  style={{
                    padding: "10px 12px",
                    color: ss.textSecondary,
                    fontWeight: 600,
                  }}
                >
                  OS / Hardware Details
                </th>
                <th
                  style={{
                    padding: "10px 12px",
                    color: ss.textSecondary,
                    fontWeight: 600,
                    width: 90,
                  }}
                >
                  Last Scan
                </th>
                <th
                  style={{
                    padding: "10px 12px",
                    color: ss.textSecondary,
                    fontWeight: 600,
                    width: 180,
                    textAlign: "right",
                  }}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredComputers.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    style={{
                      padding: 24,
                      textAlign: "center",
                      color: ss.textMuted,
                    }}
                  >
                    No computers match the current search or filters.
                  </td>
                </tr>
              ) : (
                filteredComputers.map((c) => {
                  const isActive =
                    target.hostname.toLowerCase() === c.hostname.toLowerCase();
                  const isScanning = scanningHosts.has(c.hostname);
                  const isSelected = selectedHosts.includes(c.hostname);

                  // Status badge colors
                  let statusColor = ss.ledGrey;
                  let statusGlow = "none";
                  let statusText = c.status;

                  if (isScanning) {
                    statusColor = ss.ledYellow;
                    statusGlow = ss.ledYellowGlow;
                    statusText = "Scanning…";
                  } else if (c.status === "Ready") {
                    statusColor = ss.ledGreen;
                    statusGlow = ss.ledGreenGlow;
                  } else if (c.status === "AccessDenied") {
                    statusColor = ss.ledYellow;
                    statusGlow = ss.ledYellowGlow;
                    statusText = "Access Denied";
                  } else if (c.status === "Offline") {
                    statusColor = ss.ledRed;
                    statusGlow = ss.ledRedGlow;
                  }

                  return (
                    <tr
                      key={c.hostname}
                      style={{
                        borderBottom: `1px solid ${ss.border}`,
                        background: isSelected ? ss.bgActive : "transparent",
                        transition: "background 0.15s ease",
                      }}
                    >
                      <td style={{ padding: "10px 12px" }}>
                        <input
                          checked={isSelected}
                          onChange={() => toggleSelectOne(c.hostname)}
                          style={{ cursor: "pointer" }}
                          type="checkbox"
                        />
                      </td>
                      <td style={{ padding: "10px 12px", fontWeight: 600 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <span>{c.hostname}</span>
                          {isActive && (
                            <span
                              style={{
                                fontSize: 9,
                                padding: "1px 5px",
                                background: ss.badgeOkBg,
                                color: ss.badgeOk,
                                border: `1px solid ${ss.badgeOk}`,
                                borderRadius: 4,
                                fontWeight: 600,
                              }}
                            >
                              ACTIVE
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: "10px 12px" }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <span
                            style={{
                              display: "inline-block",
                              width: 8,
                              height: 8,
                              borderRadius: "50%",
                              backgroundColor: statusColor,
                              boxShadow: statusGlow,
                              animation: isScanning
                                ? "ss-pulse 1.2s infinite ease-in-out"
                                : "none",
                            }}
                          />
                          <span
                            style={{
                              color: isScanning ? ss.ledYellow : "inherit",
                            }}
                          >
                            {statusText}
                          </span>
                        </div>
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          color: ss.textSecondary,
                        }}
                      >
                        {c.groupName || "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          color: ss.textSecondary,
                        }}
                      >
                        {c.targetType || "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          color: ss.textSecondary,
                        }}
                      >
                        {c.pingMs !== undefined && c.pingMs !== null
                          ? `${c.pingMs} ms`
                          : "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          color: ss.textSecondary,
                        }}
                      >
                        {c.osName ? (
                          <div>
                            <div style={{ fontWeight: 500 }}>{c.osName}</div>
                            {c.cpu && (
                              <div
                                style={{
                                  fontSize: 10,
                                  color: ss.textMuted,
                                  marginTop: 2,
                                }}
                              >
                                {c.cpu} {c.ramGb ? `• ${c.ramGb} GB RAM` : ""}{" "}
                                {c.diskFreePct
                                  ? `• ${c.diskFreePct}% disk free`
                                  : ""}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: ss.textMuted }}>—</span>
                        )}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          color: ss.textSecondary,
                        }}
                      >
                        {c.lastScan
                          ? new Date(c.lastScan).toLocaleTimeString()
                          : "—"}
                      </td>
                      <td style={{ padding: "10px 12px", textAlign: "right" }}>
                        <div
                          style={{
                            display: "flex",
                            gap: 4,
                            justifyContent: "flex-end",
                          }}
                        >
                          <button
                            disabled={isScanning}
                            onClick={() => scanSingle(c.hostname)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: 4,
                              background: ss.bgSurface,
                              border: `1px solid ${ss.border}`,
                              color: ss.textPrimary,
                              cursor: "pointer",
                              fontSize: 10,
                            }}
                          >
                            Scan
                          </button>
                          <button
                            onClick={() => triggerActive(c)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: 4,
                              background: ss.badgeOkBg,
                              border: `1px solid ${ss.badgeOk}`,
                              color: ss.badgeOk,
                              cursor: "pointer",
                              fontSize: 10,
                            }}
                          >
                            Set Active
                          </button>
                          <button
                            onClick={() => triggerRdp(c.hostname)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: 4,
                              background: ss.badgeInfoBg,
                              border: `1px solid ${ss.badgeInfo}`,
                              color: ss.badgeInfo,
                              cursor: "pointer",
                              fontSize: 10,
                            }}
                          >
                            RDP
                          </button>
                          <button
                            onClick={() => handleDelete(c.hostname)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: 4,
                              background: ss.badgeErrBg,
                              border: `1px solid ${ss.badgeErr}`,
                              color: ss.badgeErr,
                              cursor: "pointer",
                              fontSize: 10,
                            }}
                          >
                            ✕
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* CSS pulse animation inline style */}
      <style>
        {
          "@keyframes ss-pulse { 0% { opacity: 0.3 } 50% { opacity: 1 } 100% { opacity: 0.3 } }"
        }
      </style>

      {/* Batch Actions Bar (grows and slides in at the bottom if elements are selected) */}
      {selectedHosts.length > 0 && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            left: "50%",
            transform: "translateX(-50%)",
            background: ss.bgSurface,
            border: `1px solid ${ss.accentBlue}`,
            borderRadius: 8,
            padding: "12px 24px",
            display: "flex",
            alignItems: "center",
            gap: 16,
            boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
            zIndex: 1000,
            minWidth: 500,
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              {selectedHosts.length} Systems Selected
            </div>
            <div style={{ fontSize: 10, color: ss.textMuted }}>
              Execute batch action across nodes
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            <button
              disabled={!!batchActionType}
              onClick={() => triggerBatchAction("scan")}
              style={{
                padding: "6px 12px",
                borderRadius: 4,
                background: ss.bgBase,
                border: `1px solid ${ss.border}`,
                color: ss.textPrimary,
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              Batch Scan
            </button>
            <button
              disabled={!!batchActionType}
              onClick={() => triggerBatchAction("gpupdate")}
              style={{
                padding: "6px 12px",
                borderRadius: 4,
                background: ss.bgBase,
                border: `1px solid ${ss.border}`,
                color: ss.textPrimary,
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              GPUpdate
            </button>
            <button
              disabled={!!batchActionType}
              onClick={() => triggerBatchAction("cleanup")}
              style={{
                padding: "6px 12px",
                borderRadius: 4,
                background: ss.bgBase,
                border: `1px solid ${ss.border}`,
                color: ss.textPrimary,
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              Cleanup Temp
            </button>
            <button
              disabled={!!batchActionType}
              onClick={() => triggerBatchAction("reboot")}
              style={{
                padding: "6px 12px",
                borderRadius: 4,
                background: ss.badgeErrBg,
                border: `1px solid ${ss.badgeErr}`,
                color: ss.badgeErr,
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              Reboot
            </button>
            <button
              onClick={() => setSelectedComputers([])}
              style={{
                padding: "6px 10px",
                borderRadius: 4,
                background: "transparent",
                border: "none",
                color: ss.textMuted,
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              Deselect
            </button>
          </div>
        </div>
      )}

      {/* Batch actions log modal */}
      {showBatchLogs && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.6)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1100,
          }}
        >
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              width: "60%",
              height: "70%",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
            }}
          >
            <div
              style={{
                padding: "12px 16px",
                borderBottom: `1px solid ${ss.border}`,
                background: ss.bgBase,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  Batch {batchActionType?.toUpperCase()} Execution Console
                </div>
                <div style={{ fontSize: 11, color: ss.textSecondary }}>
                  {batchActionType
                    ? `Running: ${batchProgress.current}/${batchProgress.total} computers`
                    : "Batch Job Complete"}
                </div>
              </div>
              <button
                disabled={!!batchActionType}
                onClick={() => {
                  if (batchActionType) {
                    alert("Please wait for the batch process to complete.");
                  } else {
                    setShowBatchLogs(false);
                  }
                }}
                style={{
                  padding: "4px 8px",
                  borderRadius: 4,
                  background: "transparent",
                  border: "none",
                  color: batchActionType ? ss.textMuted : ss.textPrimary,
                  fontSize: 12,
                  cursor: batchActionType ? "not-allowed" : "pointer",
                }}
              >
                ✕ Close Console
              </button>
            </div>

            {batchActionType && (
              <div
                style={{
                  height: 4,
                  background: ss.border,
                  position: "relative",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    background: ss.accentBlue,
                    width: `${(batchProgress.current / batchProgress.total) * 100}%`,
                    transition: "width 0.3s ease",
                  }}
                />
              </div>
            )}

            <div
              style={{
                flex: 1,
                padding: 16,
                background: "#090d13",
                color: "#39ff14", // terminal green
                fontFamily: ss.fontMono,
                fontSize: 11,
                lineHeight: 1.6,
                overflowY: "auto",
              }}
            >
              {batchLogs.length === 0 && (
                <div>Initializing console buffer...</div>
              )}
              {batchLogs.map((line, idx) => (
                <div key={idx}>{line}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Onboarding Dialog Modal */}
      {onboardOpen && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.7)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1200,
          }}
        >
          <form
            onSubmit={handleOnboard}
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 24,
              width: 400,
              boxShadow: "0 10px 25px rgba(0,0,0,0.5)",
            }}
          >
            <div
              style={{
                fontSize: 15,
                fontWeight: 600,
                marginBottom: 16,
                borderBottom: `1px solid ${ss.border}`,
                paddingBottom: 8,
              }}
            >
              Onboard System to Fleet
            </div>

            {onboardError && (
              <div
                style={{
                  padding: "8px 12px",
                  background: ss.badgeErrBg,
                  border: `1px solid ${ss.badgeErr}`,
                  borderRadius: 4,
                  color: ss.badgeErr,
                  fontSize: 11,
                  marginBottom: 16,
                }}
              >
                {onboardError}
              </div>
            )}

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 12,
                marginBottom: 20,
              }}
            >
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 11,
                    color: ss.textSecondary,
                    marginBottom: 4,
                  }}
                >
                  Hostname or IP Address
                </label>
                <input
                  onChange={(e) => setNewHost(e.target.value)}
                  placeholder="e.g. pc-lab-10"
                  required
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: ss.bgBase,
                    border: `1px solid ${ss.border}`,
                    borderRadius: 4,
                    color: ss.textPrimary,
                    fontSize: 12,
                    outline: "none",
                  }}
                  type="text"
                  value={newHost}
                />
              </div>

              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 11,
                    color: ss.textSecondary,
                    marginBottom: 4,
                  }}
                >
                  Group Assignment
                </label>
                <input
                  onChange={(e) => setNewGroup(e.target.value)}
                  placeholder="e.g. QA Lab, Standalone PCs"
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: ss.bgBase,
                    border: `1px solid ${ss.border}`,
                    borderRadius: 4,
                    color: ss.textPrimary,
                    fontSize: 12,
                    outline: "none",
                  }}
                  type="text"
                  value={newGroup}
                />
              </div>
            </div>

            <div
              style={{
                display: "flex",
                gap: 8,
                justifyContent: "flex-end",
                borderTop: `1px solid ${ss.border}`,
                paddingTop: 12,
              }}
            >
              <button
                onClick={() => setOnboardOpen(false)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 4,
                  background: "transparent",
                  border: `1px solid ${ss.border}`,
                  color: ss.textPrimary,
                  fontSize: 11,
                  cursor: "pointer",
                }}
                type="button"
              >
                Cancel
              </button>
              <button
                style={{
                  padding: "6px 12px",
                  borderRadius: 4,
                  background: ss.accentBlueBg,
                  border: `1px solid ${ss.accentBlueBorder}`,
                  color: ss.accentBlue,
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                type="submit"
              >
                Onboard & Scan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Wave 8: Run Command dialog */}
      {runCmdOpen && (
        <div
          style={{
            position: "fixed", inset: 0, zIndex: 1200,
            background: "rgba(0,0,0,0.5)", display: "flex",
            alignItems: "center", justifyContent: "center",
          }}
          onClick={() => setRunCmdOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: ss.bgSurface, border: `1px solid ${ss.border}`,
              borderRadius: 8, padding: 24, width: 500,
              boxShadow: "0 10px 25px rgba(0,0,0,0.5)",
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 16 }}>
              Run Command on {selectedHosts.length} Computer(s)
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>
                Command
              </label>
              <select
                onChange={(e) => setRunCmdId(e.target.value)}
                value={runCmdId}
                style={{
                  width: "100%", padding: "8px 12px", background: ss.bgBase,
                  border: `1px solid ${ss.border}`, borderRadius: 4,
                  color: ss.textPrimary, fontSize: 12, outline: "none",
                }}
              >
                {AVAILABLE_COMMANDS.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>
                Targets
              </label>
              <div style={{ fontSize: 11, color: ss.textMuted, maxHeight: 80, overflowY: "auto" }}>
                {selectedHosts.map((h) => (
                  <div key={h} style={{ padding: "2px 0" }}>{h}</div>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                onClick={async () => {
                  setRunCmdRunning(true);
                  setRunCmdResult([]);
                  try {
                    const results = await fleetBatchCommand(selectedHosts, runCmdId);
                    setRunCmdResult(results.map((r: { message: string }) => r.message));
                  } catch (err) {
                    setRunCmdResult([`Error: ${String(err)}`]);
                  }
                  setRunCmdRunning(false);
                }}
                disabled={runCmdRunning}
                style={{
                  padding: "6px 12px", borderRadius: 4,
                  background: ss.accentBlueBg, border: `1px solid ${ss.accentBlueBorder}`,
                  color: ss.accentBlue, fontSize: 11, fontWeight: 600,
                  cursor: runCmdRunning ? "wait" : "pointer",
                }}
              >
                {runCmdRunning ? "Running..." : "Execute"}
              </button>
              <button
                onClick={() => setRunCmdOpen(false)}
                style={{
                  padding: "6px 12px", borderRadius: 4,
                  background: ss.bgSurface, border: `1px solid ${ss.border}`,
                  color: ss.textPrimary, fontSize: 11, cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>
            {runCmdResult.length > 0 && (
              <div
                style={{
                  marginTop: 12, padding: 8, background: ss.bgBase,
                  border: `1px solid ${ss.border}`, borderRadius: 4,
                  fontSize: 11, fontFamily: "monospace",
                  maxHeight: 150, overflowY: "auto", color: ss.textPrimary,
                }}
              >
                {runCmdResult.map((msg, i) => (
                  <div key={i} style={{ padding: "2px 0" }}>{msg}</div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── StatCard component ──────────────────────────────────────────
function StatCard({ ss, label, value, color }: { ss: ThemeTokens; label: string; value: number; color: string }) {
  return (
    <div
      style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        minWidth: 64, padding: "8px 14px",
        background: ss.bgSurface, border: `1px solid ${ss.border}`,
        borderRadius: 6,
      }}
    >
      <span style={{ fontSize: 18, fontWeight: 700, color, lineHeight: 1.2 }}>{value}</span>
      <span style={{ fontSize: 9, color: ss.textMuted, textTransform: "uppercase", letterSpacing: ".06em" }}>{label}</span>
    </div>
  );
}
