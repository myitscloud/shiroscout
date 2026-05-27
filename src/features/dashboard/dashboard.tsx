import { useState } from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

// ─── Shared micro-components ──────────────────────────────────
function Badge({ text, variant }: { text: string; variant: "ok" | "warn" | "err" | "info" | "purple" }) {
  const map = {
    ok:     { bg: ss.badgeOkBg,     color: ss.badgeOk     },
    warn:   { bg: ss.badgeWarnBg,   color: ss.badgeWarn   },
    err:    { bg: ss.badgeErrBg,    color: ss.badgeErr     },
    info:   { bg: ss.badgeInfoBg,   color: ss.badgeInfo   },
    purple: { bg: ss.badgePurpleBg, color: ss.badgePurple },
  }[variant];

  return (
    <span style={{
      display: "inline-flex", alignItems: "center",
      padding: "2px 8px", borderRadius: 20,
      fontSize: 10, fontWeight: 600,
      fontFamily: ss.fontMono,
      background: map.bg, color: map.color,
    }}>
      {text}
    </span>
  );
}

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      background: ss.bgSurface,
      border: `1px solid ${ss.border}`,
      borderRadius: 8, padding: 14,
      ...style,
    }}>
      {children}
    </div>
  );
}

function CardTitle({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <div style={{
      fontSize: 12, fontWeight: 600,
      color: color ?? ss.textSecondary,
      marginBottom: 10,
      display: "flex", alignItems: "center", gap: 6,
      textTransform: "uppercase", letterSpacing: ".05em",
      fontFamily: ss.fontUI,
    }}>
      {children}
    </div>
  );
}

function InfoRow({ label, value, badge }: {
  label: string;
  value?: string;
  badge?: { text: string; variant: "ok" | "warn" | "err" | "info" | "purple" };
}) {
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "5px 0",
      borderBottom: `1px solid ${ss.borderSubtle}`,
    }}>
      <span style={{ color: ss.textSecondary, fontSize: 11 }}>{label}</span>
      {badge
        ? <Badge text={badge.text} variant={badge.variant} />
        : <span style={{ fontFamily: ss.fontMono, fontSize: 11, color: ss.textPrimary }}>{value}</span>
      }
    </div>
  );
}

function ProgressBar({ value, color }: { value: number; color: string }) {
  return (
    <div style={{ height: 3, background: ss.bgActive, borderRadius: 2, marginTop: 8, overflow: "hidden" }}>
      <div style={{ height: "100%", width: `${value}%`, background: color, borderRadius: 2 }} />
    </div>
  );
}

function ActionBtn({
  children, onClick, variant = "ghost",
}: { children: React.ReactNode; onClick?: () => void; variant?: "primary" | "ghost" }) {
  const [hov, setHov] = useState(false);
  const isPrimary = variant === "primary";

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "inline-flex", alignItems: "center", gap: 5,
        padding: "6px 12px", borderRadius: 6,
        fontSize: 11, cursor: "pointer",
        fontFamily: ss.fontUI, transition: "all .12s",
        border: `1px solid ${isPrimary ? ss.accentBlueBorder : ss.border}`,
        background: isPrimary
          ? hov ? "#1f4a75" : "#1a3a5c"
          : hov ? ss.bgActive : ss.bgRaised,
        color: isPrimary ? ss.accentBlue : hov ? ss.textPrimary : ss.textSecondary,
      }}
    >
      {children}
    </button>
  );
}

// ─── Stat card ────────────────────────────────────────────────
function StatCard({
  label, value, sub, color, progress,
}: { label: string; value: string; sub: string; color: string; progress: number }) {
  return (
    <div style={{
      background: ss.bgSurface,
      border: `1px solid ${ss.border}`,
      borderRadius: 8, padding: "12px 14px",
    }}>
      <div style={{ fontSize: 10, color: ss.textMuted, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 6 }}>
        {label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 600, fontFamily: ss.fontMono, color }}>
        {value}
      </div>
      <ProgressBar value={progress} color={color} />
      <div style={{ fontSize: 10, color: ss.textMuted, marginTop: 3 }}>{sub}</div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────
export default function Dashboard() {
  const { env, pcName, recheck, addLog } = useEnvironment();
  const navigate = useNavigate();

  function handleAnalyzeAI() {
    addLog("log-ai", "[AI] Initiating log collection and analysis…");
    navigate("/ai/diagnostics");
  }

  function handleQuickFix() {
    navigate("/fix/quick-fixes");
  }

  const envLabel = {
    checking:  "Checking…",
    workgroup: "Workgroup",
    domain:    `AD Domain — ${env.domainName}`,
    azure:     `Azure AD — ${env.domainName}`,
  }[env.envType];

  const envBadgeVariant: "ok" | "warn" | "err" | "info" = {
    checking:  "info",
    workgroup: "err",
    domain:    "ok",
    azure:     "ok",
  }[env.envType] as "ok" | "warn" | "err" | "info";

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>

      {/* Page header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2">
              <rect x="3" y="3" width="7" height="7"/>
              <rect x="14" y="3" width="7" height="7"/>
              <rect x="14" y="14" width="7" height="7"/>
              <rect x="3" y="14" width="7" height="7"/>
            </svg>
            Dashboard
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            {pcName} — Last refreshed just now
          </div>
        </div>
        <ActionBtn variant="ghost" onClick={recheck}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="23 4 23 10 17 10"/>
            <polyline points="1 20 1 14 7 14"/>
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
          </svg>
          Refresh
        </ActionBtn>
      </div>

      {/* Stat cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: 14 }}>
        <StatCard label="CPU"    value="34%"     color={ss.accentBlue}  progress={34} sub="Intel i7-12700 · 12 cores" />
        <StatCard label="Memory" value="11.2 GB"  color={ss.ledGreen}    progress={70} sub="Used of 16 GB total"       />
        <StatCard label="Disk C:" value="81%"    color={ss.ledYellow}   progress={81} sub="407 GB / 500 GB used"      />
        <StatCard label="Uptime" value="4d 12h"  color={ss.textSecondary} progress={0} sub="Last boot: May 21"        />
      </div>

      {/* Two-column section */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>

        {/* Active Issues */}
        <Card>
          <CardTitle color={ss.ledRed}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            Active Issues
          </CardTitle>

          <InfoRow label="Print Spooler stopped"     badge={{ text: "Error",   variant: "err"  }} />
          <InfoRow label="High disk usage (C:)"      badge={{ text: "Warning", variant: "warn" }} />
          <InfoRow label="Windows Update pending"    badge={{ text: "Pending", variant: "warn" }} />
          <InfoRow label="Security: 2 failed logons" badge={{ text: "Alert",   variant: "err"  }} />
          <InfoRow label="Defender definitions"      badge={{ text: "Current", variant: "ok"   }} />

          <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
            <ActionBtn variant="primary" onClick={handleAnalyzeAI}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
              </svg>
              Analyze with AI
            </ActionBtn>
            <ActionBtn variant="ghost" onClick={handleQuickFix}>
              Quick Fix
            </ActionBtn>
          </div>
        </Card>

        {/* Machine Info */}
        <Card>
          <CardTitle>Machine Info</CardTitle>
          <InfoRow label="Hostname"     value={pcName} />
          <InfoRow label="OS"           value="Windows 11 Pro 23H2" />
          <InfoRow label="Domain"       value={env.domainName || "—"} />
          <InfoRow label="Logged-in user" value="jsmith (Admin)" />
          <InfoRow label="IP Address"   value="192.168.1.42" />
          <InfoRow label="Serial No."   value="5CG2241KXP" />
          <div style={{ padding: "5px 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ color: ss.textSecondary, fontSize: 11 }}>Environment</span>
            <Badge text={envLabel} variant={envBadgeVariant} />
          </div>
        </Card>
      </div>

      {/* Workgroup warning banner */}
      {env.envType === "workgroup" && (
        <div style={{
          marginTop: 14,
          background: ss.badgeErrBg,
          border: `1px solid rgba(248,81,73,.25)`,
          borderRadius: 8, padding: "12px 14px",
          display: "flex", alignItems: "center", gap: 10,
        }}>
          <div style={{
            width: 10, height: 10, borderRadius: "50%",
            background: ss.ledRed,
            boxShadow: `0 0 6px ${ss.ledRedGlow}`,
            flexShrink: 0,
          }} />
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledRed }}>
              Workgroup detected — domain-only tools are locked
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Group Policy, AD Users, and SCCM features require an Active Directory or Azure AD environment.
              Re-check after joining a domain.
            </div>
          </div>
        </div>
      )}

      {/* SCCM degraded banner */}
      {env.sccm === "stopped" && env.envType !== "workgroup" && (
        <div style={{
          marginTop: 14,
          background: ss.badgeWarnBg,
          border: `1px solid rgba(210,153,34,.3)`,
          borderRadius: 8, padding: "12px 14px",
          display: "flex", alignItems: "center", gap: 10,
        }}>
          <div style={{
            width: 10, height: 10, borderRadius: "50%",
            background: ss.ledYellow,
            boxShadow: `0 0 6px ${ss.ledYellowGlow}`,
            flexShrink: 0,
          }} />
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledYellow }}>
              CcmExec service installed but not running — SCCM tools degraded
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Start the service to restore full ConfigMgr access. Go to Quick Fixes → Services to restart.
            </div>
          </div>
          <ActionBtn variant="ghost" onClick={() => navigate("/fix/services")}>
            Fix Now
          </ActionBtn>
        </div>
      )}

    </div>
  );
}
