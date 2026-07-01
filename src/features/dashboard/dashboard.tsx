import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { useHealthContext } from "@/features/health-context/HealthContext";
import { useTarget } from "@/features/host-management/TargetContext";
import { useSs } from "@/features/shell/theme";
import { PageSkeleton } from "@/components/common/LoadingSkeleton";
import {
  type AttestResult,
  type DashboardData,
  fetchLocalDashboard,
  getAttestationStatus,
} from "@/lib/tauri-commands";
import { ActionBtn } from "./components/ActionBtn";
import { Badge } from "./components/Badge";
import { Card } from "./components/Card";
import { CardTitle } from "./components/CardTitle";
import { HwProgressBar } from "./components/HwProgressBar";
import { HwRow } from "./components/HwRow";
import { InfoRow } from "./components/InfoRow";
import { StatCard } from "./components/StatCard";
import { issueNavPath } from "./dashboard-utils";
import type { Issue } from "./types";

// ─── Main Dashboard (native only — no PowerShell fallback) ────
export default function Dashboard() {
  const ss = useSs();
  const { env, pcName, recheck, checking, addLog, networkInfo, setPcName } =
    useEnvironment();
  const navigate = useNavigate();
  const { target, reset: resetTarget } = useTarget();
  const [dashData, setDashData] = useState<DashboardData | null>(null);
  const [attest, setAttest] = useState<AttestResult | null>(null);
  const [cmdbError, setCmdbError] = useState<string | null>(null);
  const [syncingCmdb, setSyncingCmdb] = useState(false);
  const [copiedSysInfo, setCopiedSysInfo] = useState(false);
  const [loading, setLoading] = useState(true);
  const healthCtx = useHealthContext();

  const isOnline = env.online === "online" || env.online === "slow";
  const isChecking = checking || env.online === "checking";
  const isOffline = !isChecking && env.online === "offline";
  const isConnecting = isChecking && !dashData;
  const connectError = isOffline
    ? "Connection Failed: Target PC is offline."
    : null;

  const issues: Issue[] = (() => {
    const merged: Issue[] = [];
    for (const f of healthCtx.findings) {
      if (f.passed) {
        continue;
      }
      const label = `${f.title} — ${f.description.substring(0, 60)}`;
      const isReview = f.severity === "L3";
      merged.push({
        label,
        badge: isReview ? "Review" : "Note",
        variant: isReview ? "purple" : "info",
      });
    }
    return merged;
  })();

  useEffect(() => {
    setDashData(null);
    setLoading(true);
  }, [pcName]);

  useEffect(() => {
    if (!pcName && !target.hostname) {
      return;
    }
    if (!isOnline && isOffline) {
      return;
    }

    let cancelled = false;

    async function load() {
      // If we have a remote target and a scan result, map it to dashboard data
      if (target.hostname && target.scanResult?.success) {
        try {
          const remoteData = JSON.parse(target.scanResult.output);
          if (!cancelled) {
            setDashData({
              hostname: target.hostname,
              osFriendlyName: remoteData.OS || "—",
              osVersion: remoteData.OSVersion || "—",
              osArchitecture: remoteData.Architecture || "—",
              osInstallDate: remoteData.InstallDate || "—",
              osLicense: "—",
              lastBootText: remoteData.LastBoot || "—",
              uptimeText: remoteData.Uptime || "—",
              loggedInUser: remoteData.LoggedInUser || "—",
              lastLogon: "—",
              cpuModel: remoteData.CPU || "—",
              cpuCores: remoteData.CPUCores || 0,
              cpuThreads: remoteData.CPUThreads || 0,
              cpuBaseSpeedGhz: remoteData.CPUBaseSpeed ? (remoteData.CPUBaseSpeed / 1000) : 0,
              cpuUsagePercent: remoteData.CPUUsage || 0,
              ramTotalGb: remoteData.TotalRAM || 0,
              ramInUseGb: remoteData.UsedRAM || 0,
              ramAvailableGb: remoteData.FreeRAM ? (remoteData.FreeRAM / 1024) : 0,
              ramSpeedMhz: remoteData.RAMSpeed || 0,
              ramSlotsUsed: remoteData.RAMSlots || 0,
              mbManufacturer: remoteData.Manufacturer || "—",
              mbModel: remoteData.Model || "—",
              assetTag: "—",
              machineSerial: remoteData.Serial || "—",
              biosVersion: remoteData.BIOSVersion || "—",
              biosDate: remoteData.BIOSDate || "—",
              gpuName: remoteData.GPUName || "—",
              gpuVramMb: remoteData.GPUVramMB || 0,
              gpuDriver: remoteData.GPUDriver || "—",
              diskCText: remoteData.Disks && remoteData.Disks.length > 0 ? `${remoteData.Disks[0].FreePct}% free` : "—",
              ipAddress: remoteData.NetworkAdapters && remoteData.NetworkAdapters.length > 0 ? remoteData.NetworkAdapters[0].IP : "—",
              domainOrWorkgroup: remoteData.Domain || (remoteData.PartOfDomain ? "Domain" : "Workgroup"),
              hardwareSummary: `${remoteData.Manufacturer || ""} ${remoteData.Model || ""}`.trim(),
              memory_text: "—",
              memory_subtext: "—",
              memory_percentage: 0,
              disk_c_text: remoteData.Disks && remoteData.Disks.length > 0 ? `${remoteData.Disks[0].FreePct}% free` : "—",
              disk_c_subtext: "—",
              disk_c_percentage: remoteData.Disks && remoteData.Disks.length > 0 ? 100 - remoteData.Disks[0].FreePct : 0,
              mb_serial: "—",
            } as unknown as DashboardData);
            setLoading(false);
          }
        } catch (e) {
          // parse failed
        }
        return;
      }

      // Otherwise fetch local native dashboard
      if (pcName) {
        try {
          addLog("log-info", "[DASH] Loading native metrics…");
          const data = await fetchLocalDashboard();
          if (!cancelled) {
            setDashData(data);
            addLog("log-ok", "[DASH] Dashboard loaded (<1ms)");
          }
        } catch (err) {
          addLog("log-err", `[DASH] Native metrics failed: ${err}`);
        }
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    getAttestationStatus()
      .then(setAttest)
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [pcName, target.hostname, target.scanResult, isOnline, isOffline, addLog, checking]);
  
    async function handleCmdbSync() {
      setCmdbError(null);
      setSyncingCmdb(true);
      addLog("log-info", "[CMDB] Initiating workstation asset sync…");
      try {
        const { cmdbSyncWorkstation } = await import("@/lib/tauri-commands");
        const result = await cmdbSyncWorkstation();
        if (result.success) {
          addLog("log-ok", `[CMDB] Sync succeeded: ${result.message}`);
        } else {
          addLog("log-err", `[CMDB] Sync failed: ${result.message}`);
          if (result.message.includes("disabled") || result.message.includes("none")) {
            setCmdbError("CMDB integration is disabled or not configured. Please set it up in the Integrations tab.");
          }
        }
      } catch (err) {
        const errStr = String(err);
        addLog("log-err", `[CMDB] Sync request failed: ${errStr}`);
        if (errStr.includes("disabled") || errStr.includes("none") || errStr.includes("not configured")) {
          setCmdbError("CMDB integration is not configured. Please set it up in the Integrations tab.");
        }
      } finally {
        setSyncingCmdb(false);
      }
    }

  function handleAnalyzeAI() {
    addLog("log-ai", "[AI] Initiating log collection and analysis…");
    navigate("/ai/diagnostics");
  }

  function handleCopySystemInfo() {
    if (!dashData) {
      return;
    }
    const lines = [
      "ShiroScout System Report",
      "━━━━━━━━━━━━━━━━━━━━",
      `Generated: ${new Date().toLocaleString()}`,
      "",
      `Hostname: ${dashData.hostname || pcName || "—"}`,
      `OS: ${dashData.osFriendlyName || "—"} ${dashData.osVersion || ""}`,
      `CPU: ${dashData.cpuModel || "—"} (${dashData.cpuCores || "?"} cores)`,
      `RAM: ${dashData.ramInUseGb} / ${dashData.ramTotalGb} GB`,
      `Disk C: ${dashData.diskCText || "—"}`,
      `Serial: ${dashData.machineSerial || "—"}`,
      `IP: ${dashData.ipAddress || networkInfo.ipv4 || "—"}`,
      `Uptime: ${dashData.uptimeText || "—"}`,
      `Logged-in User: ${dashData.loggedInUser || "—"}`,
      `GPU: ${dashData.gpuName || "—"}`,
      `BIOS: ${dashData.biosVersion || "—"}`,
      `Manufacturer: ${dashData.mbManufacturer || "—"} ${dashData.mbModel || ""}`,
    ];
    navigator.clipboard.writeText(lines.join("\n")).catch(() => {});
    setCopiedSysInfo(true);
    setTimeout(() => setCopiedSysInfo(false), 2000);
  }

  function handleStartNewSession() {
    setDashData(null);
    setAttest(null);
    setCmdbError(null);
    resetTarget();
    setPcName("");
    healthCtx.clearFindings();
    addLog("log-info", "Started new session. Enter a new local or remote hostname to find.");
  }

  const ramPct = dashData
    ? Math.round((dashData.ramInUseGb / dashData.ramTotalGb) * 100)
    : 0;
  const ramColor =
    ramPct > 90 ? ss.ledRed : ramPct > 80 ? ss.ledYellow : ss.ledGreen;
  const envLabel = {
    checking: "Checking…",
    workgroup: "Workgroup",
    domain: `AD Domain — ${env.domainName}`,
    azure: `Azure AD — ${env.domainName}`,
  }[env.envType];
  const envBadgeVariant: "ok" | "warn" | "err" | "info" = {
    checking: "info",
    workgroup: "warn",
    domain: "ok",
    azure: "ok",
  }[env.envType] as "ok" | "warn" | "err" | "info";

  if (loading && !dashData) {
    return (
      <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary, padding: 20 }}>
        <PageSkeleton />
      </div>
    );
  }

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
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
              color: ss.textPrimary,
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
              <rect height="7" width="7" x="3" y="3" />
              <rect height="7" width="7" x="14" y="3" />
              <rect height="7" width="7" x="14" y="14" />
              <rect height="7" width="7" x="3" y="14" />
            </svg>
            Dashboard
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            {pcName
              ? `Connected to: ${pcName}`
              : target.hostname
                ? `Remote target: ${target.hostname}`
                : "No target selected"}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <ActionBtn
            onClick={dashData ? handleCopySystemInfo : undefined}
            title="Copy system info to clipboard"
            variant={copiedSysInfo ? "checking" : "ghost"}
          >
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <rect height="14" rx="2" width="14" x="8" y="3" />
              <path d="M16 21H5a2 2 0 01-2-2V7" />
              <line x1="18" x2="18" y1="12" y2="12" />
            </svg>
            {copiedSysInfo ? "Copied!" : "Copy Info"}
          </ActionBtn>
            <ActionBtn
              onClick={handleStartNewSession}
              title="Clear all data and start fresh"
              variant="ghost"
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <path d="M3 12a9 9 0 119 9M3 3v6h6" />
              </svg>
              Start New Session
            </ActionBtn>
            <ActionBtn
              onClick={syncingCmdb ? undefined : handleCmdbSync}
              variant={syncingCmdb ? "checking" : "ghost"}
              title="Sync workstation hardware discoveries to corporate CMDB"
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <circle cx="18" cy="18" r="3" />
                <circle cx="6" cy="6" r="3" />
                <path d="M13 6h3a2 2 0 012 2v7" />
                <line x1="6" x2="6" y1="9" y2="21" />
              </svg>
              {syncingCmdb ? "Syncing?" : "Sync to CMDB"}
            </ActionBtn>
            <ActionBtn
            onClick={checking ? undefined : () => recheck()}
            variant={checking ? "checking" : "ghost"}
          >
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            {checking ? "Checking…" : "Refresh"}
          </ActionBtn>
        </div>
      </div>

      {isConnecting && !connectError && (
        <div
          style={{
            marginBottom: 14,
            background: "rgba(88,166,255,.1)",
            border: "1px solid rgba(88,166,255,.25)",
            borderRadius: 8,
            padding: "12px 14px",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: ss.accentBlue }}>
            Connecting to {pcName}…
          </div>
        </div>
      )}

      {connectError && (
        <div
          style={{
            marginBottom: 14,
            background: "rgba(248,81,73,.1)",
            border: "1px solid rgba(248,81,73,.25)",
            borderRadius: 8,
            padding: "14px",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledRed }}>
            Could not connect to {pcName}
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
            {connectError}
          </div>
          <div style={{ marginTop: 8 }}>
            <ActionBtn onClick={() => recheck()} variant="ghost">
              Retry
            </ActionBtn>
          </div>
        </div>
      )}

      {cmdbError && (
        <div
          style={{
            marginBottom: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 8,
            padding: "14px",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledYellow }}>
            CMDB Configuration Required
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
            {cmdbError}
          </div>
          <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
            <ActionBtn onClick={() => navigate("/settings")} variant="ghost">
              Open Settings
            </ActionBtn>
            <ActionBtn onClick={() => setCmdbError(null)} variant="ghost">
              Dismiss
            </ActionBtn>
          </div>
        </div>
      )}

      {!pcName && !target.hostname && (
        <div
          style={{
            marginTop: 60,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            color: ss.textMuted,
          }}
        >
          <svg
            fill="none"
            height="48"
            stroke="currentColor"
            strokeWidth="1.5"
            viewBox="0 0 24 24"
            width="48"
            style={{ marginBottom: 16, opacity: 0.5 }}
          >
            <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <div style={{ fontSize: 16, fontWeight: 600, color: ss.textPrimary }}>
            Ready for a new session
          </div>
          <div style={{ fontSize: 13, marginTop: 8 }}>
            Enter a local or remote hostname in the top bar to begin finding issues.
          </div>
        </div>
      )}

      {!pcName && target.hostname && !dashData && (
        <div
          style={{
            marginTop: 60,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            color: ss.textMuted,
          }}
        >
          <svg
            fill="none"
            height="48"
            stroke="currentColor"
            strokeWidth="1.5"
            viewBox="0 0 24 24"
            width="48"
            style={{ marginBottom: 16, opacity: 0.5, color: ss.accentBlue }}
          >
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
          <div style={{ fontSize: 16, fontWeight: 600, color: ss.accentBlue }}>
            Remote Target: {target.hostname}
          </div>
          <div style={{ fontSize: 13, marginTop: 8 }}>
            Run a Scan via the Target Bar to populate the dashboard, or select a diagnostic tool from the sidebar.
          </div>
        </div>
      )}

      {(pcName || target.hostname) && dashData && !connectError && (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3,1fr)",
              gap: 12,
              marginBottom: 14,
            }}
          >
            <StatCard
              alert={ramPct > 80}
              color={ramColor}
              label="Memory"
              progress={ramPct}
              sub={
                dashData
                  ? `${ramPct}% used of ${dashData.ramTotalGb} GB total`
                  : "Loading…"
              }
              value={dashData ? `${dashData.ramInUseGb} GB` : "…"}
            />
            <StatCard
              alert={false}
              color={ss.textSecondary}
              label="Disk C:"
              progress={0}
              sub={dashData?.diskCText ?? "Loading…"}
              value={(dashData?.diskCText ?? "").split(" ")[0] || "…"}
            />
            <StatCard
              color={ss.textSecondary}
              label="Uptime"
              progress={0}
              sub={dashData ? dashData.uptimeText : "Loading…"}
              value={dashData ? dashData.uptimeText : "…"}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "2fr 2fr 2.5fr",
              gap: 12,
            }}
          >
            {/* Motherboard / BIOS */}
            <Card>
              <CardTitle color={ss.badgeWarn}>Motherboard / BIOS</CardTitle>
              <InfoRow
                label="Manufacturer"
                value={dashData?.mbManufacturer || "—"}
              />
              <InfoRow label="Model" value={dashData?.mbModel || "—"} />
              <InfoRow label="Asset Tag" value={dashData?.assetTag || "—"} />
              <InfoRow label="Serial" value={dashData?.machineSerial || "—"} />
              <InfoRow
                label="BIOS Version"
                value={dashData?.biosVersion || "—"}
              />
              <InfoRow label="BIOS Date" value={dashData?.biosDate || "—"} />
            </Card>

            {/* Machine Info */}
            <Card>
              <CardTitle>Machine Info</CardTitle>
              <InfoRow
                label="Hostname"
                value={dashData?.hostname || pcName || "—"}
              />
              <InfoRow
                label="Hardware"
                value={dashData?.hardwareSummary || "—"}
              />
              <InfoRow
                label="Serial No."
                value={dashData?.machineSerial || "—"}
              />
              <InfoRow label="OS" value={dashData?.osFriendlyName || "—"} />
              <InfoRow
                label="Logged-in User"
                value={dashData?.loggedInUser || "—"}
              />
              <InfoRow label="Last Logon" value={dashData?.lastLogon || "—"} />
              <InfoRow
                label="IP Address"
                value={dashData?.ipAddress || networkInfo.ipv4 || "—"}
              />
              <InfoRow
                label="Domain"
                value={dashData?.domainOrWorkgroup || env.domainName || "—"}
              />
              <div
                style={{
                  padding: "5px 0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ color: ss.textSecondary, fontSize: 11 }}>
                  Environment
                </span>
                <Badge text={envLabel} variant={envBadgeVariant} />
              </div>
            </Card>

            {/* System Pulse */}
            <Card>
              <CardTitle color={ss.accentBlue}>System Pulse</CardTitle>
              {loading ? (
                <div
                  style={{
                    color: ss.textMuted,
                    fontSize: 11,
                    padding: "8px 0",
                  }}
                >
                  Loading…
                </div>
              ) : issues.length === 0 ? (
                <InfoRow label="No active issues" value="" />
              ) : (
                issues.map((issue) => {
                  const path = issueNavPath(issue.label);
                  return (
                    <InfoRow
                      badge={{ text: issue.badge, variant: issue.variant }}
                      key={issue.label}
                      label={issue.label}
                      onNav={path ? () => navigate(path) : undefined}
                    />
                  );
                })
              )}
              <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
                <ActionBtn onClick={handleAnalyzeAI} variant="primary">
                  Analyze with AI
                </ActionBtn>
                <ActionBtn
                  onClick={() => navigate("/fix/quick-fixes")}
                  variant="ghost"
                >
                  Quick Fix
                </ActionBtn>
              </div>
            </Card>
          </div>

          {/* Hardware Details — OS, CPU, RAM, GPU */}
          <div style={{ marginTop: 14 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: ss.textSecondary,
                textTransform: "uppercase",
                letterSpacing: ".05em",
                marginBottom: 10,
                fontFamily: ss.fontUI,
              }}
            >
              Hardware Details
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4,1fr)",
                gap: 12,
              }}
            >
              {/* Operating System */}
              <Card>
                <CardTitle color={ss.accentBlue}>Operating System</CardTitle>
                <InfoRow
                  label="OS Name"
                  value={dashData?.osFriendlyName || "—"}
                />
                <InfoRow label="Version" value={dashData?.osVersion || "—"} />
                <InfoRow
                  label="Architecture"
                  value={dashData?.osArchitecture || "—"}
                />
                <InfoRow
                  label="Install Date"
                  value={dashData?.osInstallDate || "—"}
                />
                <InfoRow
                  label="Last Boot"
                  value={dashData?.lastBootText || "—"}
                />
                <InfoRow label="Uptime" value={dashData?.uptimeText || "—"} />
                <InfoRow label="License" value={dashData?.osLicense || "—"} />
              </Card>

              {/* Processor (CPU) */}
              <Card>
                <CardTitle color={ss.accentBlue}>Processor (CPU)</CardTitle>
                <HwRow label="Model" value={dashData?.cpuModel || "—"} />
                <HwRow
                  label="Cores"
                  value={dashData ? String(dashData.cpuCores) : "—"}
                />
                <HwRow
                  label="Threads"
                  value={dashData ? String(dashData.cpuThreads) : "—"}
                />
                <HwRow
                  label="Base Speed"
                  value={
                    dashData?.cpuBaseSpeedGhz
                      ? `${dashData.cpuBaseSpeedGhz.toFixed(2)} GHz`
                      : "—"
                  }
                />
                <HwProgressBar
                  color={ss.accentBlue}
                  label="Current Usage"
                  value={
                    dashData?.cpuUsagePercent == null
                      ? 0
                      : Math.round(dashData.cpuUsagePercent)
                  }
                />
              </Card>

              {/* Memory (RAM) */}
              <Card>
                <CardTitle color={ss.ledGreen}>Memory (RAM)</CardTitle>
                <HwRow
                  label="Total RAM"
                  value={dashData ? `${dashData.ramTotalGb} GB` : "—"}
                />
                <HwRow
                  label="In Use"
                  value={dashData ? `${dashData.ramInUseGb} GB` : "—"}
                />
                <HwRow
                  label="Available"
                  value={dashData ? `${dashData.ramAvailableGb} GB` : "—"}
                />
                <HwRow
                  label="Speed"
                  value={
                    dashData?.ramSpeedMhz
                      ? `${dashData.ramSpeedMhz} MHz DDR`
                      : "—"
                  }
                />
                <HwRow
                  label="Slots Used"
                  value={dashData ? String(dashData.ramSlotsUsed || 0) : "—"}
                />
                <HwProgressBar
                  color={ss.ledGreen}
                  label="Memory Usage"
                  value={ramPct}
                />
              </Card>

              {/* Graphics (GPU) */}
              <Card>
                <CardTitle color={ss.badgePurple}>Graphics (GPU)</CardTitle>
                <InfoRow label="GPU Model" value={dashData?.gpuName || "—"} />
                <InfoRow
                  label="VRAM"
                  value={
                    dashData?.gpuVramMb
                      ? `${(dashData.gpuVramMb / 1024 / 1024 / 1024).toFixed(1)} GB`
                      : "—"
                  }
                />
                <InfoRow label="Driver" value={dashData?.gpuDriver || "—"} />
              </Card>
            </div>
          </div>
        </>
      )}

      {(pcName || target.hostname) && attest && (
        <div
          style={{
            marginTop: 14,
            padding: "12px 14px",
            borderRadius: 8,
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: attest.authorized
              ? "rgba(40,167,69,.12)"
              : ss.badgeWarnBg,
            border: attest.authorized
              ? "1px solid rgba(40,167,69,.25)"
              : "1px solid rgba(210,153,34,.25)",
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: attest.authorized ? ss.ledGreen : ss.ledYellow,
              boxShadow: attest.authorized
                ? `0 0 6px ${ss.ledGreen}`
                : `0 0 6px ${ss.ledYellowGlow}`,
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: attest.authorized ? ss.ledGreen : ss.ledYellow,
              }}
            >
              {attest.authorized
                ? "Machine Authenticated ✅"
                : "Machine Not Authenticated ⚠️"}
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              {attest.reason}
            </div>
          </div>
          {!attest.authorized && (
            <ActionBtn
              onClick={async () => {
                try {
                  const { runAttestation } = await import(
                    "@/lib/tauri-commands"
                  );
                  const r = await runAttestation();
                  setAttest(r);
                } catch {
                  /* keep current */
                }
              }}
              variant="ghost"
            >
              Re-check
            </ActionBtn>
          )}
        </div>
      )}

      {/* Workgroup warning banner */}
      {pcName && env.envType === "workgroup" && (
        <div
          style={{
            marginTop: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 8,
            padding: "12px 14px",
            display: "flex",
            alignItems: "center",
            gap: 10,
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
              Workgroup detected — domain-only tools are locked
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Group Policy, AD Users, and SCCM features require an Active
              Directory or Azure AD environment.
            </div>
          </div>
        </div>
      )}

      {/* SCCM degraded banner */}
      {pcName && env.sccm === "stopped" && env.envType !== "workgroup" && (
        <div
          style={{
            marginTop: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 8,
            padding: "12px 14px",
            display: "flex",
            alignItems: "center",
            gap: 10,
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
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledYellow }}>
              CcmExec service installed but not running — SCCM tools degraded
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Start the service to restore full ConfigMgr access.
            </div>
          </div>
          <ActionBtn onClick={() => navigate("/fix/services")} variant="ghost">
            Fix Now
          </ActionBtn>
        </div>
      )}
    </div>
  );
}
