// TargetBar — Remote Host Readiness bar.
// Hostname input + Discover/Scan/Clear + LED cluster showing readiness checks.
// Each LED shows pass (green), warn (orange), or fail (red).
// Clicking orange/red LEDs shows the exact fix command with copy-to-clipboard.

import { useCallback, useEffect, useRef, useState } from "react";
import { ss } from "@/features/shell/theme";
import {
  addHostToHistory,
  bootstrapTarget,
  checkReadiness,
  clearCredential,
  discoverTarget,
  getCredentialUsername,
  getHostHistory,
  runScan,
  type ScanResult,
  sendWol,
  storeCredential,
} from "@/lib/tauri-commands";
import { useTarget } from "./TargetContext";

const statusColors: Record<string, string> = {
  Ready: "#22c55e",
  AccessDenied: "#f59e0b",
  Offline: "#ef4444",
  Error: "#ef4444",
};

// PowerShell script to copy-to-clipboard for bootstrapping a remote PC
const BOOTSTRAP_SCRIPT_TEXT = `# Run these commands as Administrator on the TARGET machine:
Enable-PSRemoting -Force -SkipNetworkProfileCheck
New-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "LocalAccountTokenFilterPolicy" -Value 1 -PropertyType DWord -Force
Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Private`;

// ─── Readiness Check Type ──────────────────────────────────────
interface ReadinessCheck {
  Detail: string;
  Fix: string;
  Name: string;
  Status: string; // "pass" | "warn" | "fail"
}

interface ReadinessResult {
  AllPassed: boolean;
  Checks: ReadinessCheck[];
  Failed: number;
  Hostname: string;
  Passed: number;
  Total: number;
  Warnings: number;
}

// ─── LED color map for readiness checks ────────────────────────
function ledColor(status: string): string {
  switch (status) {
    case "pass":
      return "#22c55e";
    case "warn":
      return "#f59e0b";
    case "fail":
      return "#ef4444";
    default:
      return "#484f58"; // grey
  }
}

function ledGlow(status: string): string {
  switch (status) {
    case "pass":
      return "0 0 6px rgba(34,197,94,.5)";
    case "warn":
      return "0 0 6px rgba(245,158,11,.5)";
    case "fail":
      return "0 0 6px rgba(239,68,68,.5)";
    default:
      return "none";
  }
}

function formatScanOutput(result: ScanResult): string {
  try {
    const data = JSON.parse(result.output);
    const lines: string[] = [];
    if (data.Manufacturer) {
      lines.push(`Manufacturer: ${data.Manufacturer}`);
    }
    if (data.Model) {
      lines.push(`Model: ${data.Model}`);
    }
    if (data.CPU) {
      lines.push(`CPU: ${data.CPU}`);
    }
    if (data.TotalRAM) {
      lines.push(`RAM: ${data.TotalRAM} GB`);
    }
    if (data.OS) {
      lines.push(`OS: ${data.OS}`);
    }
    if (data.OSVersion) {
      lines.push(`Version: ${data.OSVersion}`);
    }
    if (data.LastBoot) {
      lines.push(`Last Boot: ${data.LastBoot}`);
    }
    if (data.Disks && Array.isArray(data.Disks)) {
      for (const disk of data.Disks) {
        lines.push(
          `Disk ${disk.Drive}: ${disk.SizeGB}GB (${disk.FreePct}% free)`
        );
      }
    }
    if (data.NetworkAdapters && Array.isArray(data.NetworkAdapters)) {
      for (const net of data.NetworkAdapters.slice(0, 2)) {
        lines.push(`NIC: ${net.Description} — ${net.IP}`);
      }
    }
    if (data.SoftwareNote) {
      lines.push(`Note: ${data.SoftwareNote}`);
    }
    if (
      data.Software &&
      Array.isArray(data.Software) &&
      data.Software.length > 0
    ) {
      lines.push(`\nInstalled Software (${data.Software.length} items):`);
      for (const sw of data.Software.slice(0, 20)) {
        lines.push(`  ${sw}`);
      }
      if (data.Software.length > 20) {
        lines.push(`  ... and ${data.Software.length - 20} more`);
      }
    }
    return lines.join("\n");
  } catch {
    return result.output || "No output";
  }
}

export function TargetBar() {
  const {
    target,
    setHostname,
    setDiscovery,
    setScanResult,
    setCredsUsername,
    setHasCreds,
    setLoading,
    setError,
    reset,
  } = useTarget();

  const [inputVal, setInputVal] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [showCreds, setShowCreds] = useState(false);
  const [credsUser, setCredsUser] = useState("");
  const [credsPass, setCredsPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [bootstrapConfirm, setBootstrapConfirm] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [scanExpanded, setScanExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedFix, setCopiedFix] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // ── Wake-on-LAN state ───────────────────────────────────────
  const [showWol, setShowWol] = useState(false);
  const [wolMac, setWolMac] = useState("");
  const [wolSending, setWolSending] = useState(false);
  const [wolStatus, setWolStatus] = useState("");

  // ── Readiness state ─────────────────────────────────────────
  const [readiness, setReadiness] = useState<ReadinessResult | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);
  const [selectedCheck, setSelectedCheck] = useState<string | null>(null);

  // Load history on mount with LocalStorage persistence
  useEffect(() => {
    try {
      const stored = localStorage.getItem("shiroscout-target-history");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setHistory(parsed);
          // Sync with backend so backend state has it too
          for (const host of [...parsed].reverse()) {
            addHostToHistory(host).catch(() => {
              /* no-op */
            });
          }
          return;
        }
      }
    } catch (e) {
      // ignore
    }

    getHostHistory()
      .then((backendHistory) => {
        setHistory(backendHistory);
        try {
          localStorage.setItem(
            "shiroscout-target-history",
            JSON.stringify(backendHistory)
          );
        } catch {
          /* ignore */
        }
      })
      .catch(() => {
        /* no-op */
      });
  }, []);

  // Scroll active autocomplete option into view
  useEffect(() => {
    if (activeIndex >= 0 && listRef.current) {
      const activeEl = listRef.current.children[activeIndex] as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }
  }, [activeIndex]);

  // Refresh credential status when target changes
  useEffect(() => {
    if (target.hostname) {
      getCredentialUsername(target.hostname)
        .then((user) => {
          if (user) {
            setCredsUsername(user);
            setHasCreds(true);
          }
        })
        .catch(() => {
          /* no-op */
        });
    }
  }, [target.hostname, setCredsUsername, setHasCreds]);

  const handleDiscover = useCallback(
    async (overrideHost?: string) => {
      const host = (
        overrideHost === undefined ? inputVal : overrideHost
      ).trim();
      if (!host) {
        return;
      }
      if (overrideHost !== undefined) {
        setInputVal(overrideHost);
      }
      setHostname(host);
      setLoading(true);
      setError(null);
      setDiscovery(null);
      setScanResult(null);
      setShowCreds(false);
      setBootstrapConfirm(false);
      setScanExpanded(false);
      setReadiness(null);
      setSelectedCheck(null);
      setReadinessLoading(true);
      try {
        const result = await discoverTarget(host);
        setDiscovery(result);
        addHostToHistory(host).catch(() => {
          /* no-op */
        });
        setHistory((prev) => {
          const next = [
            host,
            ...prev.filter((h) => h.toLowerCase() !== host.toLowerCase()),
          ];
          const trimmed = next.slice(0, 20); // Remember last 10-20 workstations
          try {
            localStorage.setItem(
              "shiroscout-target-history",
              JSON.stringify(trimmed)
            );
          } catch {
            /* ignore */
          }
          return trimmed;
        });
        if (result.RequiresCreds) {
          setShowCreds(true);
        }

        // Also run full readiness check
        try {
          const readinessResult = await checkReadiness(host);
          setReadiness(readinessResult as unknown as ReadinessResult);
        } catch {
          // readiness is non-fatal; discovery result is the primary outcome
        }
      } catch (e: unknown) {
        setError(String(e));
      } finally {
        setLoading(false);
        setReadinessLoading(false);
      }
    },
    [inputVal, setHostname, setLoading, setError, setDiscovery, setScanResult]
  );

  const handleScan = useCallback(async () => {
    if (!target.hostname) {
      return;
    }
    setScanning(true);
    setScanExpanded(true);
    try {
      const result = await runScan(target.hostname);
      setScanResult(result);
    } catch (e: unknown) {
      setError(String(e));
    } finally {
      setScanning(false);
    }
  }, [target.hostname, setScanResult, setError]);

  const handleBootstrap = useCallback(async () => {
    if (!target.hostname) {
      return;
    }
    setBootstrapping(true);
    try {
      const result = await bootstrapTarget(target.hostname);
      setScanResult(result);
      setScanExpanded(true);
      setBootstrapConfirm(false);
    } catch (e: unknown) {
      setError(String(e));
    } finally {
      setBootstrapping(false);
    }
  }, [target.hostname, setScanResult, setError]);

  const handleSaveCreds = useCallback(async () => {
    if (!target.hostname) {
      return;
    }
    try {
      await storeCredential(target.hostname, credsUser, credsPass);
      setCredsUsername(credsUser);
      setHasCreds(true);
      setShowCreds(false);
      // Re-discover with credentials
      handleDiscover();
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [
    target.hostname,
    credsUser,
    credsPass,
    setCredsUsername,
    setHasCreds,
    setError,
    handleDiscover,
  ]);

  const handleClear = useCallback(() => {
    if (target.hostname) {
      clearCredential(target.hostname).catch(() => {});
    }
    reset();
    setInputVal("");
    setShowCreds(false);
    setShowWol(false);
    setBootstrapConfirm(false);
    setScanExpanded(false);
    setReadiness(null);
    setSelectedCheck(null);
  }, [target.hostname, reset]);

  const handleWakeClick = useCallback(() => {
    setShowWol((prev) => !prev);
    setWolStatus("");

    // Auto-detect MAC address from previous scan results if available
    if (target.scanResult?.output) {
      try {
        const data = JSON.parse(target.scanResult.output);
        if (data.NetworkAdapters && Array.isArray(data.NetworkAdapters)) {
          const firstWithMac = data.NetworkAdapters.find(
            (n: any) => n.MacAddress || n.mac || n.MAC
          );
          if (firstWithMac) {
            const mac =
              firstWithMac.MacAddress || firstWithMac.mac || firstWithMac.MAC;
            if (mac) {
              setWolMac(mac);
              return;
            }
          }
        }
      } catch (e) {
        // parsing failed, no-op
      }
    }
    setWolMac("");
  }, [target.scanResult]);

  const handleSendWol = useCallback(async () => {
    const mac = wolMac.trim();
    if (!mac) {
      setWolStatus("Please enter a MAC address.");
      return;
    }
    setWolSending(true);
    setWolStatus("Sending magic packet...");
    try {
      const msg = await sendWol(mac);
      setWolStatus(msg || "Packet sent successfully!");
    } catch (e: any) {
      setWolStatus(String(e));
    } finally {
      setWolSending(false);
    }
  }, [wolMac]);

  const handleCopyBootstrap = useCallback(() => {
    navigator.clipboard
      .writeText(BOOTSTRAP_SCRIPT_TEXT)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  }, []);

  const handleCopyFix = useCallback((fixText: string) => {
    navigator.clipboard
      .writeText(fixText)
      .then(() => {
        setCopiedFix(fixText);
        setTimeout(() => setCopiedFix(null), 2000);
      })
      .catch(() => {});
  }, []);

  const handleRecheckReadiness = useCallback(async () => {
    if (!target.hostname) {
      return;
    }
    setReadinessLoading(true);
    try {
      const result = await checkReadiness(target.hostname);
      setReadiness(result as unknown as ReadinessResult);
    } catch {
      // keep current
    } finally {
      setReadinessLoading(false);
    }
  }, [target.hostname]);

  // Re-run readiness when re-discovering
  const handleDiscoverWrapper = useCallback(() => {
    handleDiscover();
  }, [handleDiscover]);

  const filteredHistory = inputVal
    ? history.filter((h) => h.toLowerCase().includes(inputVal.toLowerCase()))
    : history;

  const statusColor = target.discovery
    ? statusColors[target.discovery.Status] || "#6b7280"
    : "#6b7280";

  // ── Render LED cluster ──────────────────────────────────────
  function renderLedCluster() {
    if (!(readiness || readinessLoading)) {
      return null;
    }
    const checks = readiness?.Checks ?? [];

    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 0",
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontSize: 10,
            color: ss.textMuted,
            fontFamily: ss.fontMono,
            marginRight: 4,
          }}
        >
          READINESS
        </span>

        {readinessLoading && (
          <span style={{ fontSize: 11, color: ss.textMuted }}>
            Checking connectivity...
          </span>
        )}

        {!readinessLoading && checks.length === 0 && (
          <span style={{ fontSize: 11, color: ss.textMuted }}>
            No checks available
          </span>
        )}

        {!readinessLoading &&
          checks.map((check) => {
            const color = ledColor(check.Status);
            const glow = ledGlow(check.Status);
            const isSelected = selectedCheck === check.Name;
            const needsAction =
              check.Status === "warn" || check.Status === "fail";

            return (
              <div key={check.Name} style={{ position: "relative" }}>
                {/* LED button */}
                <button
                  onClick={() => {
                    if (needsAction) {
                      setSelectedCheck(isSelected ? null : check.Name);
                    } else {
                      // Green LEDs: toggle hover tooltip on click too
                      setSelectedCheck(isSelected ? null : check.Name);
                    }
                  }}
                  onMouseEnter={() => {
                    // Only auto-show on hover for green LEDs (pass)
                    if (!needsAction) {
                      setSelectedCheck(check.Name);
                    }
                  }}
                  onMouseLeave={() => {
                    // Only auto-hide on mouse leave for green LEDs (pass)
                    // Orange/red stay open until clicked again
                    if (!needsAction) {
                      setSelectedCheck(null);
                    }
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    background: "none",
                    border: isSelected
                      ? `1px solid ${color}`
                      : "1px solid transparent",
                    borderRadius: 4,
                    padding: "2px 5px",
                    cursor: needsAction ? "pointer" : "default",
                    color: ss.textSecondary,
                    fontSize: 10,
                    fontFamily: ss.fontMono,
                  }}
                  title={check.Detail}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: color,
                      boxShadow: glow,
                      flexShrink: 0,
                    }}
                  />
                  <span>{check.Name}</span>
                </button>

                {/* Tooltip on hover — green LEDs only */}
                {selectedCheck === check.Name && !needsAction && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 6px)",
                      left: "50%",
                      transform: "translateX(-50%)",
                      background: ss.bgBase,
                      border: `1px solid ${ss.border}`,
                      borderRadius: 5,
                      padding: "6px 10px",
                      fontSize: 11,
                      color: ss.textSecondary,
                      whiteSpace: "nowrap",
                      zIndex: 9999,
                      pointerEvents: "none",
                      lineHeight: 1.5,
                    }}
                  >
                    ✓ {check.Detail}
                  </div>
                )}

                {/* Info panel for orange/red LEDs — shown on click */}
                {isSelected && needsAction && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 6px)",
                      left: "50%",
                      transform: "translateX(-50%)",
                      background: ss.bgBase,
                      border: `1px solid ${color}`,
                      borderRadius: 5,
                      padding: 8,
                      fontSize: 11,
                      color: ss.textSecondary,
                      zIndex: 9999,
                      minWidth: 320,
                      maxWidth: 450,
                      lineHeight: 1.5,
                      pointerEvents: "auto",
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 4, color }}>
                      {check.Status === "warn" ? "⚠ Warning" : "✗ Failed"}:{" "}
                      {check.Name}
                    </div>
                    <div
                      style={{
                        marginBottom: 6,
                        fontSize: 10,
                        color: ss.textMuted,
                      }}
                    >
                      {check.Detail}
                    </div>
                    {check.Fix && (
                      <>
                        <div
                          style={{
                            fontSize: 10,
                            color: ss.textPrimary,
                            marginBottom: 4,
                            fontWeight: 500,
                          }}
                        >
                          Fix command:
                        </div>
                        <div
                          style={{
                            background: "#0d1117",
                            border: "1px solid #30363d",
                            borderRadius: 4,
                            padding: "6px 8px",
                            fontSize: 10,
                            fontFamily: ss.fontMono,
                            color: "#e6edf3",
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-all",
                            marginBottom: 6,
                          }}
                        >
                          {check.Fix}
                        </div>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            onClick={() => handleCopyFix(check.Fix)}
                            style={{
                              padding: "3px 10px",
                              background:
                                copiedFix === check.Fix
                                  ? "#22c55e"
                                  : ss.accentBlue,
                              color: "#fff",
                              border: "none",
                              borderRadius: 3,
                              cursor: "pointer",
                              fontSize: 10,
                              fontWeight: 600,
                            }}
                          >
                            {copiedFix === check.Fix
                              ? "Copied!"
                              : "Copy Command"}
                          </button>
                          <span
                            style={{
                              fontSize: 9,
                              color: ss.textMuted,
                              alignSelf: "center",
                            }}
                          >
                            {check.Status === "warn"
                              ? "Run on App Host (local)"
                              : "Run on Remote Host"}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}

        {/* Re-check button for readiness */}
        {!readinessLoading && readiness && (
          <button
            onClick={handleRecheckReadiness}
            style={{
              background: "none",
              border: "none",
              color: ss.textMuted,
              cursor: "pointer",
              fontSize: 10,
              fontFamily: ss.fontMono,
              padding: "2px 6px",
            }}
            title="Re-check readiness"
          >
            ↻
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      {/* ── Target Bar ───────────────────────────────────────────── */}
      <div
        ref={barRef}
        style={{
          background: ss.bgSurface,
          borderBottom: `1px solid ${ss.border}`,
          fontFamily: ss.fontUI,
          fontSize: 12,
        }}
      >
        {/* Row 1: Hostname input + buttons */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 12px 2px 12px",
            flexWrap: "wrap",
          }}
        >
          {/* Section icon + label */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexShrink: 0,
            }}
          >
            <svg
              fill="none"
              height="14"
              stroke={ss.accentBlue}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="14"
            >
              <rect height="14" rx="2" width="20" x="2" y="3" />
              <path d="M8 21h8M12 17v4" />
              <path d="M9 8l2 2-2 2M13 10h3" />
            </svg>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: ss.textSecondary,
                whiteSpace: "nowrap",
              }}
            >
              Remote Host
            </span>
          </div>

          {/* Status dot */}
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: statusColor,
              flexShrink: 0,
            }}
          />

          {/* Hostname input */}
          <div
            style={{ position: "relative", flex: "1 1 180px", minWidth: 130 }}
          >
            <input
              aria-activedescendant={
                activeIndex >= 0
                  ? `targetbar-history-option-${activeIndex}`
                  : undefined
              }
              aria-autocomplete="list"
              aria-controls="targetbar-history-listbox"
              aria-expanded={showHistory && filteredHistory.length > 0}
              onBlur={() => {
                setTimeout(() => {
                  setShowHistory(false);
                  setActiveIndex(-1);
                }, 200);
              }}
              onChange={(e) => {
                setInputVal(e.target.value);
                setShowHistory(true);
                setActiveIndex(-1);
              }}
              onFocus={() => {
                setShowHistory(true);
                setActiveIndex(-1);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  if (!showHistory) {
                    setShowHistory(true);
                  } else if (filteredHistory.length > 0) {
                    setActiveIndex(
                      (prev) => (prev + 1) % filteredHistory.length
                    );
                  }
                  e.preventDefault();
                } else if (e.key === "ArrowUp") {
                  if (showHistory && filteredHistory.length > 0) {
                    setActiveIndex((prev) =>
                      prev <= 0 ? filteredHistory.length - 1 : prev - 1
                    );
                  }
                  e.preventDefault();
                } else if (e.key === "Enter") {
                  if (
                    showHistory &&
                    activeIndex >= 0 &&
                    activeIndex < filteredHistory.length
                  ) {
                    const host = filteredHistory[activeIndex];
                    setInputVal(host);
                    setShowHistory(false);
                    setActiveIndex(-1);
                    handleDiscover(host);
                    e.preventDefault();
                  } else {
                    handleDiscover();
                  }
                } else if (e.key === "Escape") {
                  setShowHistory(false);
                  setActiveIndex(-1);
                  e.preventDefault();
                }
              }}
              placeholder="Hostname or IP..."
              ref={inputRef}
              role="combobox"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "4px 8px",
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 4,
                color: ss.textPrimary,
                fontFamily: ss.fontMono,
                fontSize: 12,
                outline: "none",
              }}
              value={inputVal}
            />
            {/* History dropdown */}
            {showHistory && filteredHistory.length > 0 && (
              <div
                id="targetbar-history-listbox"
                onMouseLeave={() => setActiveIndex(-1)}
                ref={listRef}
                role="listbox"
                style={{
                  position: "absolute",
                  top: "100%",
                  left: 0,
                  right: 0,
                  background: ss.bgSurface,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 4,
                  zIndex: 100,
                  padding: 0,
                  marginTop: 2,
                  maxHeight: 150,
                  overflowY: "auto",
                }}
              >
                {filteredHistory.map((h, index) => (
                  <div
                    aria-selected={index === activeIndex}
                    id={`targetbar-history-option-${index}`}
                    key={h}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setInputVal(h);
                      setShowHistory(false);
                      setActiveIndex(-1);
                      handleDiscover(h);
                    }}
                    onMouseEnter={() => setActiveIndex(index)}
                    role="option"
                    style={{
                      padding: "4px 8px",
                      cursor: "pointer",
                      color: ss.textPrimary,
                      fontFamily: ss.fontMono,
                      fontSize: 11,
                      background:
                        index === activeIndex ? ss.bgHover : "transparent",
                    }}
                    tabIndex={-1}
                  >
                    {h}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Discover button */}
          <button
            disabled={target.loading || !inputVal.trim()}
            onClick={handleDiscoverWrapper}
            style={{
              padding: "4px 10px",
              background: ss.accentBlue,
              color: "#fff",
              border: "none",
              borderRadius: 4,
              cursor: "pointer",
              fontSize: 11,
              fontWeight: 600,
              whiteSpace: "nowrap",
            }}
          >
            {target.loading ? "..." : "Discover"}
          </button>

          {target.hostname && (
            <>
              <button
                disabled={scanning}
                onClick={handleScan}
                style={{
                  padding: "4px 10px",
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 4,
                  cursor: "pointer",
                  fontSize: 11,
                  color: ss.textPrimary,
                  whiteSpace: "nowrap",
                }}
              >
                {scanning ? "Scanning..." : "Scan"}
              </button>

              <button
                onClick={handleWakeClick}
                style={{
                  padding: "4px 10px",
                  background: showWol ? ss.accentBlue : ss.bgRaised,
                  border: `1px solid ${showWol ? ss.accentBlue : ss.border}`,
                  borderRadius: 4,
                  cursor: "pointer",
                  fontSize: 11,
                  color: showWol ? "#fff" : ss.textPrimary,
                  whiteSpace: "nowrap",
                }}
              >
                Wake
              </button>

              <button
                onClick={handleClear}
                style={{
                  padding: "4px 10px",
                  background: "transparent",
                  border: `1px solid ${ss.border}`,
                  borderRadius: 4,
                  cursor: "pointer",
                  fontSize: 11,
                  color: ss.textMuted,
                  whiteSpace: "nowrap",
                }}
              >
                Clear
              </button>
            </>
          )}

          {/* Status info */}
          {target.discovery && (
            <span
              style={{
                color: ss.textMuted,
                fontSize: 11,
                whiteSpace: "nowrap",
              }}
            >
              <strong style={{ color: ss.textPrimary }}>
                {target.discovery.TargetType}
              </strong>{" "}
              ({target.discovery.Status})
              {target.discovery.DomainName &&
                ` · ${target.discovery.DomainName}`}
              <span
                aria-label="credentials"
                role="button"
                tabIndex={0}
                onClick={() => setShowCreds((prev) => !prev)}
                style={{
                  cursor: "pointer",
                  marginLeft: 8,
                  opacity: target.hasCreds ? 1 : 0.4,
                }}
                title={target.hasCreds ? "Credentials Saved — Click to Change" : "Provide Alternate Credentials"}
              >
                🔑
              </span>
            </span>
          )}

          {/* Error */}
          {target.error && (
            <span style={{ color: "#ef4444", fontSize: 11 }}>
              {target.error}
            </span>
          )}
        </div>

        {/* Row 2: Readiness LED cluster */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "0 12px 4px 12px",
            flexWrap: "wrap",
          }}
        >
          {/* LED cluster */}
          {readiness || readinessLoading ? (
            renderLedCluster()
          ) : target.hostname && !readinessLoading ? (
            <span
              style={{
                fontSize: 10,
                color: ss.textMuted,
                fontFamily: ss.fontMono,
              }}
            >
              READINESS — Click Discover to check connectivity
            </span>
          ) : null}
        </div>
      </div>

      {/* ── Credential prompt ────────────────────────────────────── */}
      {showCreds && target.discovery && (
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            padding: "6px 12px",
            background: "#fff9e6",
            borderBottom: "1px solid #f59e0b",
            fontSize: 11,
            fontFamily: ss.fontUI,
          }}
        >
          <span style={{ color: "#92400e", fontSize: 10, fontWeight: 600 }}>
            Credentials required:
          </span>
          <input
            onChange={(e) => setCredsUser(e.target.value)}
            placeholder={`${target.hostname}\\Administrator`}
            style={{
              padding: "4px 8px",
              width: 160,
              background: "#ffffff",
              color: "#000000",
              border: "1px solid #ccc",
              borderRadius: 4,
              fontSize: 11,
            }}
            type="text"
            value={credsUser}
          />
          <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
            <input
              onChange={(e) => setCredsPass(e.target.value)}
              placeholder="Password"
              style={{
                padding: "4px 24px 4px 8px",
                width: 140,
                background: "#ffffff",
                color: "#000000",
                border: "1px solid #ccc",
                borderRadius: 4,
                fontSize: 11,
              }}
              type={showPass ? "text" : "password"}
              value={credsPass}
            />
            <button
              onClick={() => setShowPass((prev) => !prev)}
              type="button"
              style={{
                position: "absolute",
                right: 4,
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 0,
                color: "#6b7280",
                fontSize: 12,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title={showPass ? "Hide Password" : "Show Password"}
            >
              {showPass ? "👁️" : "👁️‍🗨️"}
            </button>
          </div>
          <button
            onClick={handleSaveCreds}
            style={{
              padding: "2px 8px",
              background: "#f59e0b",
              color: "#fff",
              border: "none",
              borderRadius: 3,
              cursor: "pointer",
              fontSize: 11,
            }}
          >
            Save
          </button>
        </div>
      )}

      {/* ── Wake-on-LAN prompt ───────────────────────────────────── */}
      {showWol && (
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            padding: "6px 12px",
            background: "#edf7ed",
            borderBottom: "1px solid #2e7d32",
            fontSize: 11,
            fontFamily: ss.fontUI,
          }}
        >
          <span style={{ color: "#1b5e20", fontSize: 10, fontWeight: 600 }}>
            Send Wake-on-LAN Packet:
          </span>
          <input
            onChange={(e) => setWolMac(e.target.value)}
            placeholder="MAC Address (e.g. AA:BB:CC:DD:EE:FF)"
            style={{
              padding: "2px 6px",
              width: 250,
              border: "1px solid #ccc",
              borderRadius: 3,
              fontSize: 11,
              fontFamily: ss.fontMono,
            }}
            value={wolMac}
          />
          <button
            disabled={wolSending}
            onClick={handleSendWol}
            style={{
              padding: "2px 8px",
              background: "#2e7d32",
              color: "#fff",
              border: "none",
              borderRadius: 3,
              cursor: "pointer",
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            {wolSending ? "Sending..." : "Send Packet"}
          </button>
          <button
            onClick={() => setShowWol(false)}
            style={{
              padding: "2px 8px",
              background: "transparent",
              border: `1px solid ${ss.border}`,
              borderRadius: 3,
              cursor: "pointer",
              fontSize: 11,
              color: ss.textMuted,
            }}
          >
            Cancel
          </button>
          {wolStatus && (
            <span
              style={{ marginLeft: 8, fontSize: 11, color: ss.textSecondary }}
            >
              {wolStatus}
            </span>
          )}
        </div>
      )}

      {/* ── Bootstrap confirmation ────────────────────────────────── */}
      {target.discovery?.Status === "AccessDenied" && !bootstrapConfirm && (
        <div
          style={{
            padding: "6px 12px",
            borderBottom: `1px solid ${ss.border}`,
            background: ss.bgSurface,
          }}
        >
          <button
            onClick={() => setBootstrapConfirm(true)}
            style={{
              padding: "4px 10px",
              background: "transparent",
              border: `1px solid ${ss.accentBlue}`,
              borderRadius: 4,
              cursor: "pointer",
              fontSize: 11,
              color: ss.accentBlue,
              whiteSpace: "nowrap",
            }}
          >
            Setup Remote
          </button>
        </div>
      )}

      {bootstrapConfirm && (
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            padding: "6px 12px",
            borderBottom: `1px solid ${ss.border}`,
            background: ss.bgSurface,
            fontSize: 11,
            color: ss.textMuted,
          }}
        >
          <span>Enable WinRM on target?</span>
          <button
            disabled={bootstrapping}
            onClick={handleBootstrap}
            style={{
              padding: "2px 8px",
              background: ss.accentBlue,
              color: "#fff",
              border: "none",
              borderRadius: 3,
              cursor: "pointer",
              fontSize: 11,
            }}
          >
            {bootstrapping ? "..." : "Yes"}
          </button>
          <button
            onClick={() => setBootstrapConfirm(false)}
            style={{
              padding: "2px 8px",
              background: "transparent",
              border: `1px solid ${ss.border}`,
              borderRadius: 3,
              cursor: "pointer",
              fontSize: 11,
              color: ss.textMuted,
            }}
          >
            No
          </button>
        </div>
      )}

      {/* ── Scan Results / Remediation Panel ──────────────────────── */}
      {(target.scanResult || (target.discovery && scanExpanded)) && (
        <div
          style={{
            background: ss.bgRaised,
            borderBottom: `1px solid ${ss.border}`,
            padding: "0 12px",
            fontFamily: ss.fontMono,
            fontSize: 11,
            color: ss.textSecondary,
            maxHeight: scanExpanded ? 600 : 0,
            overflow: "hidden",
            transition: "max-height .3s ease",
          }}
        >
          {/* Access Denied — Remediation Helper */}
          {target.discovery?.Status === "AccessDenied" && (
            <div
              style={{
                padding: "8px 0",
                borderBottom: `1px solid ${ss.border}`,
              }}
            >
              <div
                style={{
                  color: "#f59e0b",
                  fontWeight: 600,
                  fontSize: 12,
                  marginBottom: 6,
                }}
              >
                <span aria-label="warning" role="img">
                  ⚠
                </span>{" "}
                Remote Management Not Available
              </div>
              <div style={{ marginBottom: 6, lineHeight: 1.6 }}>
                {target.discovery.Message}
              </div>
              <div style={{ marginBottom: 4, color: ss.textPrimary }}>
                To prepare{" "}
                <strong style={{ color: ss.accentBlue }}>
                  {target.hostname}
                </strong>
                :
              </div>
              <div
                style={{
                  background: "#0d1117",
                  border: "1px solid #30363d",
                  borderRadius: 4,
                  padding: "8px 10px",
                  marginBottom: 6,
                  whiteSpace: "pre-wrap",
                  lineHeight: 1.5,
                  fontSize: 10,
                  color: "#e6edf3",
                }}
              >
                {BOOTSTRAP_SCRIPT_TEXT}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button
                  onClick={handleCopyBootstrap}
                  style={{
                    padding: "4px 12px",
                    background: copied ? "#22c55e" : ss.accentBlue,
                    color: "#fff",
                    border: "none",
                    borderRadius: 4,
                    cursor: "pointer",
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  {copied ? "Copied!" : "Copy to Clipboard"}
                </button>
                <span style={{ fontSize: 10, color: ss.textMuted }}>
                  Paste + run as Admin on the target PC ({target.hostname})
                </span>
              </div>
              <div
                style={{
                  marginTop: 8,
                  fontSize: 10,
                  color: ss.textMuted,
                  lineHeight: 1.6,
                }}
              >
                <strong>What this does:</strong> Enables WinRM (
                <code>Enable-PSRemoting</code>), disables UAC remote token
                filtering (<code>LocalAccountTokenFilterPolicy</code>), and sets
                the network to Private so firewall rules apply. Run once per
                target — persistent after reboot.
              </div>
            </div>
          )}

          {/* Scan Result */}
          {target.scanResult && (
            <div style={{ padding: "8px 0" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 6,
                }}
              >
                <span
                  style={{
                    color: ss.textPrimary,
                    fontWeight: 600,
                    fontSize: 12,
                  }}
                >
                  <span aria-label="scan" role="img">
                    📋
                  </span>{" "}
                  Hardware Scan: {target.hostname}
                </span>
                <button
                  onClick={() => setScanExpanded(!scanExpanded)}
                  style={{
                    background: "none",
                    border: "none",
                    color: ss.textMuted,
                    cursor: "pointer",
                    fontSize: 11,
                    fontFamily: ss.fontUI,
                  }}
                >
                  {scanExpanded ? "Collapse ▲" : "Expand ▼"}
                </button>
              </div>
              {target.scanResult.success ? (
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: "pre-wrap",
                    lineHeight: 1.6,
                    fontSize: 10,
                    color: "#e6edf3",
                  }}
                >
                  {formatScanOutput(target.scanResult)}
                </pre>
              ) : (
                <div style={{ color: "#ef4444" }}>
                  Scan failed: {target.scanResult.error || "Unknown error"}
                </div>
              )}
              {target.scanResult.error && (
                <div style={{ color: "#f59e0b", marginTop: 4, fontSize: 10 }}>
                  Stderr: {target.scanResult.error}
                </div>
              )}
            </div>
          )}

          {/* Bootstrap result */}
          {bootstrapping === false &&
            target.scanResult &&
            target.discovery?.Status === "AccessDenied" && (
              <div
                style={{
                  padding: "4px 0 8px",
                  borderTop: `1px solid ${ss.border}`,
                  marginTop: 4,
                }}
              >
                <div
                  style={{
                    color: ss.textPrimary,
                    fontWeight: 600,
                    fontSize: 12,
                    marginBottom: 4,
                  }}
                >
                  <span aria-label="setup" role="img">
                    🔧
                  </span>{" "}
                  Remote Setup Result
                </div>
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: "pre-wrap",
                    lineHeight: 1.5,
                    fontSize: 10,
                    color: "#e6edf3",
                  }}
                >
                  {target.scanResult.output}
                </pre>
              </div>
            )}
        </div>
      )}
    </div>
  );
}
