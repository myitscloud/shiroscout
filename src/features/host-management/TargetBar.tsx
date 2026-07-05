import { useCallback, useState } from "react";
import { useSs } from "@/features/shell/theme";
import {
  bootstrapTarget,
  checkReadiness,
  clearCredential,
  discoverTarget,
  runScan,
  sendWol,
  storeCredential,
} from "@/lib/tauri-commands";
import { useTarget } from "./TargetContext";
import { TargetInput } from "./TargetInput";
import { TargetActions } from "./TargetActions";
import { TargetReadiness } from "./TargetReadiness";
import { TargetBarModals } from "./TargetBarModals";
import { statusColors } from "./types";
import type { ReadinessResult } from "./types";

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

  const ss = useSs();

  const [inputVal, setInputVal] = useState("");

  const [showCreds, setShowCreds] = useState(false);
  const [credsUser, setCredsUser] = useState("");
  const [credsPass, setCredsPass] = useState("");
  const [showPass, setShowPass] = useState(false);

  const [bootstrapConfirm, setBootstrapConfirm] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [scanExpanded, setScanExpanded] = useState(false);

  // ── Wake-on-LAN state ───────────────────────────────────────
  const [showWol, setShowWol] = useState(false);
  const [wolMac, setWolMac] = useState("");
  const [wolSending, setWolSending] = useState(false);
  const [wolStatus, setWolStatus] = useState("");

  // ── Readiness state ─────────────────────────────────────────
  const [readiness, setReadiness] = useState<ReadinessResult | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);
  const [selectedCheck, setSelectedCheck] = useState<string | null>(null);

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
        if (result.RequiresCreds) {
          setShowCreds(true);
        }

        // Also run full readiness check
        try {
          const readinessResult = await checkReadiness(host);
          setReadiness(readinessResult);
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

  const handleRecheckReadiness = useCallback(async () => {
    if (!target.hostname) {
      return;
    }
    setReadinessLoading(true);
    try {
      const result = await checkReadiness(target.hostname);
      setReadiness(result);
    } catch {
      // keep current
    } finally {
      setReadinessLoading(false);
    }
  }, [target.hostname]);

  const statusColor = target.discovery
    ? statusColors[target.discovery.Status] || "#6b7280"
    : "#6b7280";

  return (
    <div>
      {/* ── Target Bar ───────────────────────────────────────────── */}
      <div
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

          <TargetInput
            inputVal={inputVal}
            setInputVal={setInputVal}
            onDiscover={handleDiscover}
          />

          <TargetActions
            scanning={scanning}
            onScan={handleScan}
            showWol={showWol}
            onWakeClick={handleWakeClick}
            onClear={handleClear}
          />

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
                  color: ss.textMuted,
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
          <TargetReadiness
            readiness={readiness}
            readinessLoading={readinessLoading}
            selectedCheck={selectedCheck}
            setSelectedCheck={setSelectedCheck}
            onRecheck={handleRecheckReadiness}
          />
        </div>
      </div>

      <TargetBarModals
        showCreds={showCreds}
        credsUser={credsUser}
        setCredsUser={setCredsUser}
        credsPass={credsPass}
        setCredsPass={setCredsPass}
        showPass={showPass}
        setShowPass={setShowPass}
        onSaveCreds={handleSaveCreds}
        showWol={showWol}
        setShowWol={setShowWol}
        wolMac={wolMac}
        setWolMac={setWolMac}
        wolSending={wolSending}
        wolStatus={wolStatus}
        onSendWol={handleSendWol}
        bootstrapConfirm={bootstrapConfirm}
        setBootstrapConfirm={setBootstrapConfirm}
        bootstrapping={bootstrapping}
        onBootstrap={handleBootstrap}
        scanExpanded={scanExpanded}
        setScanExpanded={setScanExpanded}
      />
    </div>
  );
}
