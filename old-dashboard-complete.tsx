import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { useHealthContext } from "@/features/health-context/HealthContext";
import { useSs } from "@/features/shell/theme";
import { useTarget } from "@/features/host-management/TargetContext";
import {
  runPs,
  getAttestationStatus,
  runAttestation,
  getSystemInfo,
  type AttestResult,
} from "@/lib/tauri-commands";
import type { MachineStats, Issue, SysHardware } from "./types";
import { issueNavPath } from "./dashboard-utils";
import { STATS_PS, ISSUES_PS } from "./dashboard-scripts";
import { Badge } from "./components/Badge";
import { Card } from "./components/Card";
import { CardTitle } from "./components/CardTitle";
import { SectionTitle } from "./components/SectionTitle";
import { InfoRow } from "./components/InfoRow";
import { HwRow } from "./components/HwRow";
import { HwProgressBar } from "./components/HwProgressBar";
import { ActionBtn } from "./components/ActionBtn";
import { StatCard } from "./components/StatCard";

// ─── Main Dashboard ───────────────────────────────────────────
export default function Dashboard() {
  const ss = useSs();
  const { env, pcName, recheck, checking, addLog, networkInfo, setPcName } =
    useEnvironment();
  const navigate = useNavigate();
  const { reset: resetTarget } = useTarget();
  const [stats, setStats] = useState<MachineStats | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [rawPsIssues, setRawPsIssues] = useState<Issue[]>([]);
  const [issuesLoading, setIssuesLoading] = useState(true);
  const [attest, setAttest] = useState<AttestResult | null>(null);
  const [hw, setHw] = useState<SysHardware | null>(null);
  const [hwLoading, setHwLoading] = useState(true);
  const healthCtx = useHealthContext();

  /** True when we're connected to the remote target (or local). False while connecting or when offline. */
  const isOnline = env.online === "online" || env.online === "slow";
  const isChecking = checking || env.online === "checking";
  const isOffline = !isChecking && env.online === "offline";
  const isConnecting = isChecking && !stats && !hw;
  const connectError = isOffline
    ? `Connection Failed: Target PC Configuration Required

To accept this connection, the remote computer must be configured to allow PowerShell Remoting. Please open PowerShell as Administrator on the Target PC and complete these steps in order:

1. Set Network to Private:
Public profiles block remote management.
Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Private

2. Enable PSRemoting:
Starts the service and configures the firewall.
Enable-PSRemoting -Force

3. Restart the WinRM Service:
Ensures the new configuration is active.
Restart-Service WinRM

4. Verify Administrator Rights:
Standard users cannot connect via WinRM.
Ensure the username and password you are using in this app belong to a local Administrator on the target PC.`
    : null;
  const connectTarget = networkInfo.is_localhost ? undefined : pcName;

  /**
   * Compute the final merged issues list during render.
   * Merges raw PS issues with non-passing Desktop Health findings.
   * React re-runs this on every render, so it always reflects latest data
   * from BOTH sources — no timing issues with effects.
   */
  const issues: Issue[] = (() => {
    // Start with raw PS issues
    const merged = [...rawPsIssues];

    // Dedup by label, then append non-passing Desktop Health findings
    const psLabels = new Set(merged.map((i) => i.label));
    for (const f of healthCtx.findings) {
      if (f.passed) continue; // only non-passing findings
      const label = `${f.title} — ${f.description.substring(0, 60)}`;
      if (!psLabels.has(label)) {
        const isReview = f.severity === "L3";
        merged.push({
          label,
          badge: isReview ? "Review" : "Note",
          variant: isReview ? "purple" : "info",
        });
        psLabels.add(label);
      }
    }

    return merged;
  })();

  // ── Clear stale data when target PC changes ──────────────────
  useEffect(() => {
    setStats(null);
    setLastRefreshed(null);
    setHw(null);
    setRawPsIssues([]);
    setIssuesLoading(true);
    setHwLoading(true);
  }, [pcName]);

  // Load stats on mount + PC change (manual only — no auto-polling)
  useEffect(() => {
    if (!pcName) return;
    if (!isOnline && isOffline) return; // skip loading if target is offline
    let cancelled = false;
    async function load() {
      try {
        addLog("log-info", `[DASH] Loading machine stats${connectTarget ? " via " + connectTarget : ""}…`);
        const r = await runPs(STATS_PS, connectTarget, 25);
        if (r.success && r.stdout && !cancelled) {
          setStats(JSON.parse(r.stdout.trim()));
          setLastRefreshed(new Date());
          addLog("log-ok", `[DASH] Stats loaded${connectTarget ? " from " + connectTarget : ""}`);
        }
      } catch {
        addLog("log-err", `[DASH] Failed to load stats${connectTarget ? " from " + connectTarget : ""}`);
        /* keep null */
      }
    }
    load();
    return () => { cancelled = true; };
  }, [pcName, isOnline, isOffline, connectTarget, addLog]);

  // Load full system info (hardware details)
  useEffect(() => {
    if (!pcName) return;
    if (!isOnline && isOffline) return;
    setHwLoading(true);
    getSystemInfo()
      .then((r) => {
        setHw(r as unknown as SysHardware);
        setHwLoading(false);
      })
      .catch(() => setHwLoading(false));
  }, [pcName, isOnline, isOffline]);

  // Load raw PS issues on PC change.
  // The `issues` variable is computed during render (see above), merging
  // rawPsIssues with healthCtx.findings — no effect-based merge needed.
  useEffect(() => {
    if (!pcName) return;
    if (!isOnline && isOffline) return;
    let cancelled = false;
    setIssuesLoading(true);
    async function loadIssues() {
      try {
        addLog("log-info", `[DASH] Loading system issues${connectTarget ? " via " + connectTarget : ""}…`);
        const r = await runPs(ISSUES_PS, connectTarget, 20);
        if (r.success && r.stdout && !cancelled) {
          const raw = JSON.parse(r.stdout.trim());
          setRawPsIssues((Array.isArray(raw) ? raw : [raw]) as Issue[]);
          addLog("log-ok", `[DASH] ${(Array.isArray(raw) ? raw : [raw]).length} issues loaded`);
        }
      } catch {
        addLog("log-err", "[DASH] Failed to load issues");
        /* keep empty */
      }
      if (!cancelled) setIssuesLoading(false);
    }
    loadIssues();
    // Load attestation status on mount
    getAttestationStatus()
      .then(setAttest)
      .catch(() => setAttest(null));
    return () => { cancelled = true; };
  }, [pcName, isOnline, isOffline, connectTarget, addLog]);

  function handleAnalyzeAI() {
    addLog("log-ai", "[AI] Initiating log collection and analysis…");
    navigate("/ai/diagnostics");
  }

  function handleStartNewSession() {
    addLog("log-info", "[DASH] Starting new session — clearing all data");
    // Clear dashboard state
    setStats(null);
    setLastRefreshed(null);
    setHw(null);
    setRawPsIssues([]);
    setIssuesLoading(true);
    setHwLoading(true);
    setAttest(null);
    // Clear target context (hostname, discovery, creds, scan)
    resetTarget();
    // Clear environment (pcName, networkInfo)
    setPcName("");
    // Clear health context findings
    healthCtx.clearFindings();
  }

  const ramPct = stats ? Math.round((stats.usedRAM / stats.totalRAM) * 100) : 0;
  const diskPct = stats
    ? Math.round((stats.diskUsedGB / stats.diskTotalGB) * 100)
    : 0;
  const diskColor =
    diskPct > 90 ? ss.ledRed : diskPct > 75 ? ss.ledYellow : ss.ledGreen;
  const ramColor =
    ramPct > 90 ? ss.ledRed : ramPct > 80 ? ss.ledYellow : ss.ledGreen;

  const hardware = stats ? `${stats.manufacturer} ${stats.model}`.trim() : "—";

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

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{`
        @keyframes ss-spin { to { transform: rotate(360deg) } }
        @keyframes recheck-pulse {
          0%,100% { box-shadow: 0 0 0 0 rgba(88,166,255,0); border-color: rgba(88,166,255,.4); }
          50%     { box-shadow: 0 0 0 3px rgba(88,166,255,.2); border-color: rgba(88,166,255,.9); }
        }
      `}</style>

      {/* Page header */}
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
              ? `${pcName} — ${
                  lastRefreshed
                    ? `Refreshed ${lastRefreshed.toLocaleTimeString("en-US", { hour12: false })}`
                    : "Click Refresh to load"
                }`
              : "No target selected — enter a hostname in the bar above"}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <ActionBtn
            onClick={handleStartNewSession}
            variant="ghost"
            title="Clear all dashboard data and start fresh"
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
            onClick={checking ? undefined : () => recheck()}
            variant={checking ? "checking" : "ghost"}
          >
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              style={{
                animation: checking ? "ss-spin .8s linear infinite" : "none",
              }}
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

      {/* Connecting banner — shown during initial environment detection after target switch */}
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
          <svg
            fill="none"
            height="14"
            stroke={ss.accentBlue}
            strokeWidth="2"
            style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}
            viewBox="0 0 24 24"
            width="14"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.accentBlue }}>
              Connecting to {pcName}…
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Running environment detection — ping, domain check, SCCM status
            </div>
          </div>
        </div>
      )}

      {/* Error banner — shown when target PC is unreachable */}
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
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: ss.ledRed,
                boxShadow: `0 0 6px ${ss.ledRed}`,
                flexShrink: 0,
              }}
            />
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledRed }}>
              Could not connect to {pcName}
            </div>
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginLeft: 20, lineHeight: 1.5 }}>
            {connectError}
          </div>
          <div style={{ marginTop: 10, marginLeft: 20 }}>
            <ActionBtn onClick={() => recheck()} variant="ghost">
              <svg
                fill="none"
                height="10"
                stroke="currentColor"
                strokeWidth="2.5"
                style={{ marginRight: 4 }}
                viewBox="0 0 24 24"
                width="10"
              >
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
              </svg>
              Retry
            </ActionBtn>
          </div>
        </div>
      )}

      {/* Main dashboard content — visible only when connected (or still loading) */}
      {!connectError && (
        <>
          {/* Stat cards — Memory, Disk, Uptime */}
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
                stats ? `${ramPct}% used of ${stats.totalRAM} GB total` : "Loading…"
              }
              value={stats ? `${stats.usedRAM} GB` : "…"}
            />
            <StatCard
              alert={diskPct > 75}
              color={diskColor}
              label="Disk C:"
              progress={diskPct}
              sub={
                stats
                  ? `${stats.diskUsedGB} GB / ${stats.diskTotalGB} GB used`
                  : "Loading…"
              }
              value={stats ? `${diskPct}%` : "…"}
            />
            <StatCard
              color={ss.textSecondary}
              label="Uptime"
              progress={0}
              sub={stats ? `Last boot: ${stats.lastBoot}` : "Loading…"}
              value={stats ? `${stats.uptimeDays}d ${stats.uptimeHours}h` : "…"}
            />
          </div>

          {/* Motherboard / BIOS + Machine Info + Active Issues */}
          <div style={{ display: "grid", gridTemplateColumns: "2fr 2fr 2.5fr", gap: 12 }}>
            {/* Motherboard / BIOS */}
            <Card>
              <CardTitle color={ss.badgeWarn}>
                <svg
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <rect height="18" rx="2" width="20" x="2" y="3" />
                  <path d="M8 3v18M16 3v18M2 12h20" />
                </svg>
                Motherboard / BIOS
              </CardTitle>
              <InfoRow label="Manufacturer" value={stats?.manufacturer || "—"} />
              <InfoRow label="Model" value={stats?.model || "—"} />
              <InfoRow label="BIOS Version" value={stats?.biosVer || "—"} />
              <InfoRow label="BIOS Date" value={stats?.biosDate || "—"} />
              <InfoRow label="Serial" value={stats?.serialNum || "—"} />
            </Card>

            {/* Machine Info */}
            <Card>
              <CardTitle>
                <svg
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <rect height="14" rx="2" width="20" x="2" y="3" />
                  <path d="M8 21h8M12 17v4" />
                </svg>
                Machine Info
              </CardTitle>
              <InfoRow label="Hostname" value={pcName || "—"} />
              <InfoRow label="Hardware" value={hardware} />
              <InfoRow label="Serial No." value={stats?.serialNum || "—"} />
              <InfoRow label="OS" value={stats?.osCaption || "—"} />
              <InfoRow label="Logged-in user" value={stats?.loggedUser || "—"} />
              <InfoRow label="Last logon" value={stats?.lastLogon || "—"} />
              <InfoRow
                label="IP Address"
                value={stats?.ipAddress || networkInfo.ipv4 || "—"}
              />
              <InfoRow label="Domain" value={env.domainName || "—"} />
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
              <CardTitle color={ss.accentBlue}>
                <svg
                  fill="none"
                  height="13"
                  stroke={ss.accentBlue}
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="13"
                >
                  <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                </svg>
                System Pulse
              </CardTitle>

              {issuesLoading ? (
                <div
                  style={{
                    color: ss.textMuted,
                    fontSize: 11,
                    padding: "8px 0",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <svg
                    fill="none"
                    height="11"
                    stroke={ss.accentBlue}
                    strokeWidth="2"
                    style={{ animation: "ss-spin .8s linear infinite" }}
                    viewBox="0 0 24 24"
                    width="11"
                  >
                    <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                    <polyline points="21 3 21 9 15 9" />
                  </svg>
                  Checking system…
                </div>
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
                  <svg
                    fill="none"
                    height="12"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="12"
                  >
                    <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
                  </svg>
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
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 10,
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: ss.textSecondary,
                  textTransform: "uppercase",
                  letterSpacing: ".05em",
                  fontFamily: ss.fontUI,
                }}
              >
                Hardware Details
              </span>
              {hwLoading && (
                <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <svg
                    fill="none"
                    height="11"
                    stroke={ss.accentBlue}
                    strokeWidth="2"
                    style={{ animation: "ss-spin .8s linear infinite" }}
                    viewBox="0 0 24 24"
                    width="11"
                  >
                    <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                    <polyline points="21 3 21 9 15 9" />
                  </svg>
                  <span style={{ fontSize: 10, color: ss.textMuted }}>
                    Detecting…
                  </span>
                </div>
              )}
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
                <SectionTitle
                  color={ss.accentBlue}
                  icon={
                    <svg
                      fill="none"
                      height="12"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="12"
                    >
                      <rect height="14" rx="2" width="20" x="2" y="3" />
                      <path d="M8 21h8M12 17v4" />
                    </svg>
                  }
                >
                  Operating System
                </SectionTitle>
                <HwRow label="OS Name" value={hw?.osName || "…"} />
                <HwRow label="Version" value={hw?.osVersion || "…"} />
                <HwRow label="Architecture" value={hw?.osArch || "…"} />
                <HwRow label="Install Date" value={hw?.osInstall || "…"} />
                <HwRow label="Last Boot" value={hw?.lastBoot || "…"} />
                <HwRow label="Uptime" value={hw?.uptime || "…"} />
                <HwRow label="License" value={hw?.license || "…"} />
              </Card>

              {/* Processor (CPU) */}
              <Card>
                <SectionTitle
                  color={ss.accentBlue}
                  icon={
                    <svg
                      fill="none"
                      height="12"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="12"
                    >
                      <rect height="16" rx="2" width="16" x="4" y="4" />
                      <rect height="6" width="6" x="9" y="9" />
                    </svg>
                  }
                >
                  Processor (CPU)
                </SectionTitle>
                <HwRow label="Model" value={hw?.cpuName || "…"} />
                <HwRow label="Cores" value={hw ? String(hw.cpuCores) : "…"} />
                <HwRow label="Threads" value={hw ? String(hw.cpuThreads) : "…"} />
                <HwRow
                  label="Base Speed"
                  value={hw ? `${(hw.cpuBaseMHz / 1000).toFixed(2)} GHz` : "…"}
                />
                <HwRow
                  label="Max Speed"
                  value={hw ? `${(hw.cpuMaxMHz / 1000).toFixed(2)} GHz` : "…"}
                />
                <HwProgressBar
                  color={ss.accentBlue}
                  label="Current Usage"
                  value={hw?.cpuUsePct ?? 0}
                />
              </Card>

              {/* Memory (RAM) */}
              <Card>
                <SectionTitle
                  color={ss.ledGreen}
                  icon={
                    <svg
                      fill="none"
                      height="12"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="12"
                    >
                      <path d="M6 19v-3M10 19v-3M14 19v-3M18 19v-3M8 11V9M16 11V9M12 11V9M20 21H4a2 2 0 01-2-2V5a2 2 0 012-2h3.9a1 1 0 01.7.3l2.71 2.7a1 1 0 00.7.3H20a2 2 0 012 2v9a2 2 0 01-2 2z" />
                    </svg>
                  }
                >
                  Memory (RAM)
                </SectionTitle>
                <HwRow label="Total RAM" value={hw ? `${hw.totalRAMGB} GB` : "…"} />
                <HwRow label="In Use" value={hw ? `${hw.usedRAMGB} GB` : "…"} />
                <HwRow
                  label="Available"
                  value={hw ? `${(hw.totalRAMGB - hw.usedRAMGB).toFixed(1)} GB` : "…"}
                />
                <HwRow
                  label="Speed"
                  value={hw ? `${hw.ramSpeed} MHz DDR` : "…"}
                />
                <HwRow label="Slots Used" value={hw ? String(hw.ramSlots) : "…"} />
                <HwProgressBar
                  color={ss.ledGreen}
                  label="Memory Usage"
                  value={hw ? Math.round((hw.usedRAMGB / hw.totalRAMGB) * 100) : 0}
                />
              </Card>

              {/* Graphics (GPU) */}
              <Card>
                <SectionTitle
                  color={ss.badgePurple}
                  icon={
                    <svg
                      fill="none"
                      height="12"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="12"
                    >
                      <rect height="15" rx="2" width="20" x="2" y="7" />
                      <path d="M16 2v5M8 2v5M2 12h20" />
                    </svg>
                  }
                >
                  Graphics (GPU)
                </SectionTitle>
                <HwRow label="GPU Model" value={hw?.gpuName || "…"} />
                <HwRow
                  label="VRAM"
                  value={
                    hw
                      ? hw.gpuVRAMMB >= 1024
                        ? `${(hw.gpuVRAMMB / 1024).toFixed(1)} GB`
                        : `${hw.gpuVRAMMB} MB`
                      : "…"
                  }
                />
                <HwRow label="Driver" value={hw?.gpuDriver || "…"} />
              </Card>
            </div>
          </div>
        </>
      )}

      {/* Attestation status card — visible always */}
      {attest && (
        <div
          style={{
            marginTop: 14,
            background: attest.authorized
              ? "rgba(40,167,69,.12)"
              : ss.badgeWarnBg,
            border: attest.authorized
              ? "1px solid rgba(40,167,69,.25)"
              : "1px solid rgba(210,153,34,.25)",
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
              {attest.fingerprint &&
                ` · Fingerprint: ${attest.fingerprint}`}
            </div>
          </div>
          {!attest.authorized && (
            <ActionBtn
              onClick={async () => {
                try {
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
      {env.envType === "workgroup" && (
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
      {env.sccm === "stopped" && env.envType !== "workgroup" && (
        <div
          style={{
            marginTop: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.3)",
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