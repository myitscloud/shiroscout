// TargetBar — persistent target selection bar below navbar.
// Provides hostname input with autocomplete, discover button, status display,
// credential prompt, remediation helper, scan results panel, and quick actions.

import { useState, useEffect, useRef, useCallback } from "react";
import { ss } from "@/features/shell/theme";
import { useTarget } from "./TargetContext";
import {
  discoverTarget,
  getHostHistory,
  addHostToHistory,
  storeCredential,
  clearCredential,
  getCredentialUsername,
  runScan,
  bootstrapTarget,
  type ScanResult,
} from "@/lib/tauri-commands";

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

function formatScanOutput(result: ScanResult): string {
  try {
    const data = JSON.parse(result.output);
    const lines: string[] = [];
    if (data.Manufacturer) lines.push(`Manufacturer: ${data.Manufacturer}`);
    if (data.Model) lines.push(`Model: ${data.Model}`);
    if (data.CPU) lines.push(`CPU: ${data.CPU}`);
    if (data.TotalRAM) lines.push(`RAM: ${data.TotalRAM} GB`);
    if (data.OS) lines.push(`OS: ${data.OS}`);
    if (data.OSVersion) lines.push(`Version: ${data.OSVersion}`);
    if (data.LastBoot) lines.push(`Last Boot: ${data.LastBoot}`);
    if (data.Disks && Array.isArray(data.Disks)) {
      for (const disk of data.Disks) {
        lines.push(`Disk ${disk.Drive}: ${disk.SizeGB}GB (${disk.FreePct}% free)`);
      }
    }
    if (data.NetworkAdapters && Array.isArray(data.NetworkAdapters)) {
      for (const net of data.NetworkAdapters.slice(0, 2)) {
        lines.push(`NIC: ${net.Description} — ${net.IP}`);
      }
    }
    if (data.SoftwareNote) lines.push(`Note: ${data.SoftwareNote}`);
    if (data.Software && Array.isArray(data.Software) && data.Software.length > 0) {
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
  const [showCreds, setShowCreds] = useState(false);
  const [credsUser, setCredsUser] = useState("");
  const [credsPass, setCredsPass] = useState("");
  const [bootstrapConfirm, setBootstrapConfirm] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [scanExpanded, setScanExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Load history on mount
  useEffect(() => {
    getHostHistory().then(setHistory).catch(() => {});
  }, []);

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
        .catch(() => {});
    }
  }, [target.hostname, setCredsUsername, setHasCreds]);

  const handleDiscover = useCallback(async () => {
    const host = inputVal.trim();
    if (!host) return;
    setHostname(host);
    setLoading(true);
    setError(null);
    setDiscovery(null);
    setScanResult(null);
    setShowCreds(false);
    setBootstrapConfirm(false);
    setScanExpanded(false);
    try {
      const result = await discoverTarget(host);
      setDiscovery(result);
      addHostToHistory(host).catch(() => {});
      setHistory((prev) => {
        const next = prev.includes(host) ? prev : [host, ...prev];
        return next.slice(0, 100);
      });
      if (result.RequiresCreds) {
        setShowCreds(true);
      }
    } catch (e: unknown) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [inputVal, setHostname, setLoading, setError, setDiscovery, setScanResult]);

  const handleScan = useCallback(async () => {
    if (!target.hostname) return;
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
    if (!target.hostname) return;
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
    if (!target.hostname) return;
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
  }, [target.hostname, credsUser, credsPass, setCredsUsername, setHasCreds, setError, handleDiscover]);

  const handleClear = useCallback(() => {
    if (target.hostname) {
      clearCredential(target.hostname).catch(() => {});
    }
    reset();
    setInputVal("");
    setShowCreds(false);
    setBootstrapConfirm(false);
    setScanExpanded(false);
  }, [target.hostname, reset]);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(BOOTSTRAP_SCRIPT_TEXT).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }, []);

  const filteredHistory = inputVal
    ? history.filter((h) => h.toLowerCase().includes(inputVal.toLowerCase()))
    : history;

  const statusColor = target.discovery
    ? statusColors[target.discovery.Status] || "#6b7280"
    : "#6b7280";

  return (
    <div>
      {/* ── Target Bar ───────────────────────────────────────────── */}
      <div
        ref={barRef}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 12px",
          background: ss.bgSurface,
          borderBottom: `1px solid ${ss.border}`,
          fontFamily: ss.fontUI,
          fontSize: 12,
          flexWrap: "wrap",
        }}
      >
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
        <div style={{ position: "relative", flex: "1 1 200px", minWidth: 140 }}>
          <input
            ref={inputRef}
            value={inputVal}
            onChange={(e) => {
              setInputVal(e.target.value);
              setShowHistory(true);
            }}
            onFocus={() => setShowHistory(true)}
            onBlur={() => setTimeout(() => setShowHistory(false), 200)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleDiscover();
            }}
            placeholder="Hostname or IP..."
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
          />
          {/* History dropdown */}
          {showHistory && filteredHistory.length > 0 && (
            <ul
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 4,
                zIndex: 100,
                listStyle: "none",
                padding: 0,
                margin: "2px 0 0",
                maxHeight: 150,
                overflowY: "auto",
              }}
            >
              {filteredHistory.map((h) => (
                <li
                  key={h}
                  onMouseDown={() => {
                    setInputVal(h);
                    setShowHistory(false);
                  }}
                  style={{
                    padding: "4px 8px",
                    cursor: "pointer",
                    color: ss.textPrimary,
                    fontFamily: ss.fontMono,
                    fontSize: 11,
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = ss.bgHover)}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  {h}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Buttons */}
        <button
          onClick={handleDiscover}
          disabled={target.loading || !inputVal.trim()}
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
              onClick={handleScan}
              disabled={scanning}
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
          <span style={{ color: ss.textMuted, fontSize: 11, whiteSpace: "nowrap" }}>
            <strong style={{ color: ss.textPrimary }}>{target.discovery.TargetType}</strong>{" "}
            ({target.discovery.Status})
            {target.discovery.DomainName && ` · ${target.discovery.DomainName}`}
            {target.hasCreds && " · "}
            {target.hasCreds && <span role="img" aria-label="credentials">🔑</span>}
          </span>
        )}

        {/* Error */}
        {target.error && (
          <span style={{ color: "#ef4444", fontSize: 11 }}>{target.error}</span>
        )}

        {/* Credential prompt */}
        {showCreds && target.discovery?.RequiresCreds && (
          <div
            style={{
              display: "flex",
              gap: 6,
              alignItems: "center",
              padding: "4px 8px",
              background: "#fff9e6",
              border: "1px solid #f59e0b",
              borderRadius: 4,
              fontSize: 11,
            }}
          >
            <input
              value={credsUser}
              onChange={(e) => setCredsUser(e.target.value)}
              placeholder={`${target.hostname}\\Administrator`}
              style={{
                padding: "2px 6px",
                width: 120,
                border: "1px solid #ccc",
                borderRadius: 3,
                fontSize: 11,
              }}
            />
            <input
              type="password"
              value={credsPass}
              onChange={(e) => setCredsPass(e.target.value)}
              placeholder="Password"
              style={{
                padding: "2px 6px",
                width: 100,
                border: "1px solid #ccc",
                borderRadius: 3,
                fontSize: 11,
              }}
            />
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

        {/* Bootstrap button (for AccessDenied targets) */}
        {target.discovery?.Status === "AccessDenied" && !bootstrapConfirm && (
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
        )}

        {/* Bootstrap confirmation */}
        {bootstrapConfirm && (
          <div
            style={{
              display: "flex",
              gap: 6,
              alignItems: "center",
              fontSize: 11,
              color: ss.textMuted,
            }}
          >
            <span>Enable WinRM on target?</span>
            <button
              onClick={handleBootstrap}
              disabled={bootstrapping}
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
      </div>

      {/* ── Scan Results / Remediation Panel ──────────────────────── */}
      {(target.discovery || target.scanResult) && (
        <div
          style={{
            display: target.discovery?.Status === "AccessDenied" || target.scanResult ? "block" : "none",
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
            <div style={{ padding: "8px 0", borderBottom: `1px solid ${ss.border}` }}>
              <div style={{ color: "#f59e0b", fontWeight: 600, fontSize: 12, marginBottom: 6 }}>
                <span role="img" aria-label="warning">⚠</span> Remote Management Not Available
              </div>
              <div style={{ marginBottom: 6, lineHeight: 1.6 }}>
                {target.discovery.Message}
              </div>
              <div style={{ marginBottom: 4, color: ss.textPrimary }}>
                To prepare <strong style={{ color: ss.accentBlue }}>{target.hostname}</strong>:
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
                  onClick={handleCopy}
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
              <div style={{ marginTop: 8, fontSize: 10, color: ss.textMuted, lineHeight: 1.6 }}>
                <strong>What this does:</strong> Enables WinRM (<code>Enable-PSRemoting</code>), disables UAC
                remote token filtering (<code>LocalAccountTokenFilterPolicy</code>), and sets the network to
                Private so firewall rules apply. Run once per target — persistent after reboot.
              </div>
            </div>
          )}

          {/* Scan Result */}
          {target.scanResult && (
            <div style={{ padding: "8px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ color: ss.textPrimary, fontWeight: 600, fontSize: 12 }}>
                  <span role="img" aria-label="scan">📋</span> Hardware Scan: {target.hostname}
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
          {bootstrapping === false && target.scanResult && target.discovery?.Status === "AccessDenied" && (
            <div style={{ padding: "4px 0 8px", borderTop: `1px solid ${ss.border}`, marginTop: 4 }}>
              <div style={{ color: ss.textPrimary, fontWeight: 600, fontSize: 12, marginBottom: 4 }}>
                <span role="img" aria-label="setup">🔧</span> Remote Setup Result
              </div>
              <pre style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.5, fontSize: 10, color: "#e6edf3" }}>
                {target.scanResult.output}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}