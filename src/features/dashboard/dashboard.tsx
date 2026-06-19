import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { useHealthContext } from "@/features/health-context/HealthContext";
import { useSs } from "@/features/shell/theme";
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
  const { env, pcName, recheck, checking, addLog, networkInfo } =
    useEnvironment();
  const navigate = useNavigate();
  const [stats, setStats] = useState<MachineStats | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [issuesLoading, setIssuesLoading] = useState(true);
  const [attest, setAttest] = useState<AttestResult | null>(null);
  const [hw, setHw] = useState<SysHardware | null>(null);
  const healthCtx = useHealthContext();

  /**
   * Map a Desktop Health finding to an Issue for the Active Issues card.
   * Non-passing findings become warnings/errors based on severity.
   */
  function healthFindingToIssue(f: import("@/lib/tauri-commands").HealthFinding): Issue {
    if (f.severity === "L3") {
      // L3 = needs review → purple badge
      return {
        label: `${f.title} — ${f.description.substring(0, 60)}`,
        badge: "Review",
        variant: "purple",
      };
    }
    // L1/L2 non-passing → info/blue badge (advisory, not alarming)
    return {
      label: `${f.title} — ${f.description.substring(0, 60)}`,
      badge: "Note",
      variant: "info",
    };
  }

  // Load + poll stats every 30s
  useEffect(() => {
    if (!pcName) return;
    let cancelled = false;
    async function load() {
      try {
        const r = await runPs(STATS_PS, undefined, 25);
        if (r.success && r.stdout && !cancelled) {
          setStats(JSON.parse(r.stdout.trim()));
          setLastRefreshed(new Date());
        }
      } catch {
        /* keep null */
      }
    }
    load();
    const t = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [pcName]);

  // Load full system info (hardware details)
  useEffect(() => {
    if (!pcName) return;
    getSystemInfo()
      .then((r) => setHw(r as unknown as SysHardware))
      .catch(() => {});
  }, [pcName]);

  /**
   * Merge PS-based issues with Desktop Health findings.
   * Dedup by label — only non-passing Desktop Health findings are included.
   * Passing findings ("OK") are excluded since they mean "no issue".
   */
  function mergeIssues(
    psIssues: Issue[],
    healthFindings: import("@/lib/tauri-commands").HealthFinding[],
  ): Issue[] {
    // Start with PS issues
    const merged = [...psIssues];

    // Only include NON-passing Desktop Health findings (skip passing ones)
    const psLabels = new Set(psIssues.map((i) => i.label));
    for (const f of healthFindings) {
      if (f.passed) continue; // skip — not an active issue
      const issue = healthFindingToIssue(f);
      if (!psLabels.has(issue.label)) {
        merged.push(issue);
        psLabels.add(issue.label);
      }
    }

    return merged;
  }

  // Load issues on PC change — also re-fetches when Desktop Health
  // scan completes so System Pulse always reflects latest findings.
  useEffect(() => {
    if (!pcName) return;
    let cancelled = false;
    setIssuesLoading(true);
    async function loadIssues() {
      try {
        const r = await runPs(ISSUES_PS, undefined, 20);
        if (r.success && r.stdout && !cancelled) {
          const raw = JSON.parse(r.stdout.trim());
          const psIssues = (Array.isArray(raw) ? raw : [raw]) as Issue[];
          // Merge with Desktop Health findings
          setIssues(mergeIssues(psIssues, healthCtx.findings));
        }
      } catch {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcName, healthCtx.findings]);

  // Re-merge when Desktop Health findings update — the main loadIssues
  // useEffect above also triggers on healthCtx.findings changes, so this
  // catch-all ensures even if the PS call fails we still merge health data.
  useEffect(() => {
    if (!pcName) return;
    setIssues((prev) => mergeIssues(prev, healthCtx.findings));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [healthCtx.findings, pcName]);

  function handleAnalyzeAI() {
    addLog("log-ai", "[AI] Initiating log collection and analysis…");
    navigate("/ai/diagnostics");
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
            {pcName} —{" "}
            {lastRefreshed
              ? `Refreshed ${lastRefreshed.toLocaleTimeString("en-US", { hour12: false })} · auto-updates every 30s`
              : "Loading…"}
          </div>
        </div>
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
      <div
        style={{
          marginTop: 14,
        }}
      >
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

      {/* Attestation status card */}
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