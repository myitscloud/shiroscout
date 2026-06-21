import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { useHealthContext } from "@/features/health-context/HealthContext";
import { useTarget } from "@/features/host-management/TargetContext";
import { useSs } from "@/features/shell/theme";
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
  const { reset: resetTarget } = useTarget();
  const [dashData, setDashData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [attest, setAttest] = useState<AttestResult | null>(null);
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
      if (f.passed) continue;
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
    if (!pcName) return;
    if (!isOnline && isOffline) return;
    let cancelled = false;
    async function load() {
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
      if (!cancelled) setLoading(false);
    }
    load();
    getAttestationStatus().then(setAttest).catch(() => {});
    return () => { cancelled = true; };
  }, [pcName, isOnline, isOffline, addLog]);

  function handleAnalyzeAI() {
    addLog("log-ai", "[AI] Initiating log collection and analysis…");
    navigate("/ai/diagnostics");
  }

  function handleStartNewSession() {
    setDashData(null);
    setAttest(null);
    resetTarget();
    setPcName("");
    healthCtx.clearFindings();
  }

  const ramPct = dashData ? Math.round((dashData.ramInUseGb / dashData.ramTotalGb) * 100) : 0;
  const ramColor = ramPct > 90 ? ss.ledRed : ramPct > 80 ? ss.ledYellow : ss.ledGreen;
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
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600, color: ss.textPrimary }}>
            <svg fill="none" height="18" stroke={ss.accentBlue} strokeWidth="2" viewBox="0 0 24 24" width="18">
              <rect height="7" width="7" x="3" y="3" /><rect height="7" width="7" x="14" y="3" />
              <rect height="7" width="7" x="14" y="14" /><rect height="7" width="7" x="3" y="14" />
            </svg>
            Dashboard
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            {pcName ? `${pcName}` : "No target selected"}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <ActionBtn onClick={handleStartNewSession} title="Clear all data and start fresh" variant="ghost">
            <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
              <path d="M3 12a9 9 0 119 9M3 3v6h6" />
            </svg>
            Start New Session
          </ActionBtn>
          <ActionBtn onClick={checking ? undefined : () => recheck()} variant={checking ? "checking" : "ghost"}>
            <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
              <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            {checking ? "Checking…" : "Refresh"}
          </ActionBtn>
        </div>
      </div>

      {isConnecting && !connectError && (
        <div style={{ marginBottom: 14, background: "rgba(88,166,255,.1)", border: "1px solid rgba(88,166,255,.25)", borderRadius: 8, padding: "12px 14px", display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: ss.accentBlue }}>Connecting to {pcName}…</div>
        </div>
      )}

      {connectError && (
        <div style={{ marginBottom: 14, background: "rgba(248,81,73,.1)", border: "1px solid rgba(248,81,73,.25)", borderRadius: 8, padding: "14px" }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledRed }}>Could not connect to {pcName}</div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>{connectError}</div>
          <div style={{ marginTop: 8 }}><ActionBtn onClick={() => recheck()} variant="ghost">Retry</ActionBtn></div>
        </div>
      )}

      {!connectError && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 14 }}>
            <StatCard alert={ramPct > 80} color={ramColor} label="Memory" progress={ramPct}
              sub={dashData ? `${ramPct}% used of ${dashData.ramTotalGb} GB total` : "Loading…"}
              value={dashData ? `${dashData.ramInUseGb} GB` : "…"} />
            <StatCard alert={false} color={ss.textSecondary} label="Disk C:" progress={0}
              sub={dashData ? dashData.diskCText : "Loading…"}
              value={dashData ? dashData.diskCText.split(" ")[0] : "…"} />
            <StatCard color={ss.textSecondary} label="Uptime" progress={0}
              sub={dashData ? dashData.uptimeText : "Loading…"}
              value={dashData ? dashData.uptimeText : "…"} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "2fr 2fr 2.5fr", gap: 12 }}>
            <Card>
              <CardTitle color={ss.accentBlue}>Machine Info</CardTitle>
              <InfoRow label="Hostname" value={dashData?.hostname || pcName || "—"} />
              <InfoRow label="OS" value={dashData?.osFriendlyName || "—"} />
              <InfoRow label="CPU" value={dashData?.cpuModel || "—"} />
              <InfoRow label="Cores" value={dashData ? String(dashData.cpuCores) : "—"} />
              <InfoRow label="Threads" value={dashData ? String(dashData.cpuThreads) : "—"} />
              <InfoRow label="IP Address" value={dashData?.ipAddress || networkInfo.ipv4 || "—"} />
              <InfoRow label="Domain" value={dashData?.domainOrWorkgroup || env.domainName || "—"} />
              <div style={{ padding: "5px 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: ss.textSecondary, fontSize: 11 }}>Environment</span>
                <Badge text={envLabel} variant={envBadgeVariant} />
              </div>
            </Card>

            <Card>
              <CardTitle>System Resources</CardTitle>
              <HwRow label="CPU Usage" value={dashData ? `${dashData.cpuUsagePercent.toFixed(1)}%` : "…"} />
              <HwProgressBar color={ss.accentBlue} label="CPU" value={dashData ? Math.round(dashData.cpuUsagePercent) : 0} />
              <HwRow label="RAM Total" value={dashData ? `${dashData.ramTotalGb} GB` : "…"} />
              <HwRow label="RAM In Use" value={dashData ? `${dashData.ramInUseGb} GB` : "…"} />
              <HwRow label="RAM Available" value={dashData ? `${dashData.ramAvailableGb} GB` : "…"} />
              <HwProgressBar color={ss.ledGreen} label="Memory" value={ramPct} />
            </Card>

            <Card>
              <CardTitle color={ss.accentBlue}>System Pulse</CardTitle>
              {loading ? (
                <div style={{ color: ss.textMuted, fontSize: 11, padding: "8px 0" }}>Loading…</div>
              ) : issues.length === 0 ? (
                <InfoRow label="No active issues" value="" />
              ) : (
                issues.map((issue) => {
                  const path = issueNavPath(issue.label);
                  return (
                    <InfoRow badge={{ text: issue.badge, variant: issue.variant }} key={issue.label}
                      label={issue.label} onNav={path ? () => navigate(path) : undefined} />
                  );
                })
              )}
              <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
                <ActionBtn onClick={handleAnalyzeAI} variant="primary">Analyze with AI</ActionBtn>
                <ActionBtn onClick={() => navigate("/fix/quick-fixes")} variant="ghost">Quick Fix</ActionBtn>
              </div>
            </Card>
          </div>
        </>
      )}

      {attest && (
        <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: 8, display: "flex", alignItems: "center", gap: 10,
          background: attest.authorized ? "rgba(40,167,69,.12)" : ss.badgeWarnBg,
          border: attest.authorized ? "1px solid rgba(40,167,69,.25)" : "1px solid rgba(210,153,34,.25)" }}>
          <div style={{ width: 10, height: 10, borderRadius: "50%", background: attest.authorized ? ss.ledGreen : ss.ledYellow,
            boxShadow: attest.authorized ? `0 0 6px ${ss.ledGreen}` : `0 0 6px ${ss.ledYellowGlow}`, flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: attest.authorized ? ss.ledGreen : ss.ledYellow }}>
              {attest.authorized ? "Machine Authenticated ✅" : "Machine Not Authenticated ⚠️"}
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>{attest.reason}</div>
          </div>
        </div>
      )}
    </div>
  );
}