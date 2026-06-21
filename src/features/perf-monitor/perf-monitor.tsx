// src/features/perf-monitor/perf-monitor.tsx
//
// Performance Monitor Dashboard — Item 7 of Phase 2 roadmap.
// View system stats: RAM, disk, uptime, OS info, logged user.

import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  type DashboardIssue,
  type DashboardStats,
  getDashboardIssues,
  getDashboardStats,
} from "@/lib/tauri-commands";

// ─── Micro-components ─────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: ss.textMuted,
        textTransform: "uppercase",
        letterSpacing: ".08em",
        marginBottom: 8,
        fontFamily: ss.fontUI,
      }}
    >
      {children}
    </div>
  );
}

function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 16,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Gauge({
  label,
  value,
  max,
  unit,
  color,
}: {
  label: string;
  value: number;
  max: number;
  unit: string;
  color: string;
}) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  const barColor = pct > 90 ? ss.badgeErr : pct > 75 ? ss.badgeWarn : color;

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: 4,
        }}
      >
        <span
          style={{ fontSize: 10, color: ss.textMuted, fontFamily: ss.fontUI }}
        >
          {label}
        </span>
        <span
          style={{
            fontSize: 10,
            fontFamily: ss.fontMono,
            color: ss.textPrimary,
          }}
        >
          {value.toFixed(1)} / {max.toFixed(0)} {unit}
        </span>
      </div>
      <div
        style={{
          height: 8,
          background: ss.bgActive,
          borderRadius: 4,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            background: barColor,
            borderRadius: 4,
            transition: "width .5s ease",
          }}
        />
      </div>
      <div
        style={{
          fontSize: 9,
          color: ss.textMuted,
          marginTop: 2,
          textAlign: "right",
        }}
      >
        {pct.toFixed(0)}% used
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        padding: "4px 0",
        borderBottom: `1px solid ${ss.border}`,
        fontSize: 11,
      }}
    >
      <span style={{ color: ss.textMuted, fontFamily: ss.fontUI }}>
        {label}
      </span>
      <span
        style={{
          color: ss.textPrimary,
          fontFamily: ss.fontMono,
          textAlign: "right",
          maxWidth: "60%",
        }}
      >
        {value}
      </span>
    </div>
  );
}

function IssueBadge({ variant, label }: { variant: string; label: string }) {
  const colorMap: Record<string, string> = {
    error: ss.badgeErr,
    warning: ss.badgeWarn,
    info: ss.badgeInfo,
    ok: ss.badgeOk,
  };
  const bgMap: Record<string, string> = {
    error: ss.badgeErrBg,
    warning: ss.badgeWarnBg,
    info: ss.badgeInfoBg,
    ok: ss.badgeOkBg,
  };
  const c = colorMap[variant] || ss.textSecondary;
  const bg = bgMap[variant] || ss.bgActive;

  return (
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
        background: bg,
        color: c,
      }}
    >
      <div
        style={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          background: c,
          flexShrink: 0,
        }}
      />
      {label}
    </span>
  );
}

// ─── Main Component ───────────────────────────────────────────

export default function PerfMonitorPage() {
  const { addLog } = useEnvironment();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [issues, setIssues] = useState<DashboardIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, i] = await Promise.all([
        getDashboardStats(),
        getDashboardIssues(),
      ]);
      setStats(s);
      setIssues(i);
      addLog("log-info", "Performance Monitor data loaded");
    } catch (err) {
      const msg = String(err);
      setError(msg);
      addLog("log-err", `Performance Monitor failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── Derived ────────────────────────────────────────────────

  // ── Render ─────────────────────────────────────────────────

  return (
    <div
      style={{
        padding: 20,
        fontFamily: ss.fontUI,
        color: ss.textPrimary,
        maxWidth: 1200,
        margin: "0 auto",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 20,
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
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
        <span style={{ fontSize: 15, fontWeight: 600, color: ss.textPrimary }}>
          Performance Monitor
        </span>
        <div style={{ flex: 1 }} />
        <button
          onClick={loadData}
          style={{
            padding: "4px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
          }}
        >
          Refresh
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div
          style={{
            padding: "10px 14px",
            background: ss.badgeErrBg,
            border: `1px solid ${ss.badgeErr}`,
            borderRadius: 6,
            fontSize: 11,
            color: ss.badgeErr,
            fontFamily: ss.fontMono,
            marginBottom: 12,
          }}
        >
          {error}
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div
          style={{
            textAlign: "center",
            padding: "40px 0",
            fontSize: 11,
            color: ss.textMuted,
          }}
        >
          Loading performance data...
        </div>
      )}

      {!loading && stats && (
        <>
          {/* Gauges row */}
          <div
            style={{
              display: "flex",
              gap: 16,
              marginBottom: 16,
              flexWrap: "wrap",
            }}
          >
            <Card style={{ flex: 1, minWidth: 280 }}>
              <SectionTitle>Memory</SectionTitle>
              <Gauge
                color={ss.accentBlue}
                label="RAM Usage"
                max={stats.totalRAM}
                unit="GB"
                value={stats.usedRAM}
              />
            </Card>
            <Card style={{ flex: 1, minWidth: 280 }}>
              <SectionTitle>Disk</SectionTitle>
              <Gauge
                color={ss.badgeInfo}
                label="Disk Usage"
                max={stats.diskTotalGB}
                unit="GB"
                value={stats.diskUsedGB}
              />
            </Card>
          </div>

          {/* System info + Issues side by side */}
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            {/* System Info */}
            <Card style={{ flex: 2, minWidth: 350 }}>
              <SectionTitle>System Information</SectionTitle>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <InfoRow label="Operating System" value={stats.osCaption} />
                <InfoRow label="Manufacturer" value={stats.manufacturer} />
                <InfoRow label="Model" value={stats.model} />
                <InfoRow label="Serial Number" value={stats.serialNum} />
                <InfoRow label="BIOS Version" value={stats.biosVer} />
                <InfoRow label="BIOS Date" value={stats.biosDate} />
                <InfoRow label="IP Address" value={stats.ipAddress} />
                <InfoRow label="Logged User" value={stats.loggedUser} />
                <InfoRow
                  label="Last Logon"
                  value={
                    stats.lastLogon
                      ? new Date(stats.lastLogon).toLocaleString()
                      : "N/A"
                  }
                />
                <InfoRow
                  label="Last Boot"
                  value={
                    stats.lastBoot
                      ? new Date(stats.lastBoot).toLocaleString()
                      : "N/A"
                  }
                />
                <InfoRow
                  label="Uptime"
                  value={`${stats.uptimeDays}d ${stats.uptimeHours}h`}
                />
              </div>
            </Card>

            {/* Issues */}
            <Card style={{ flex: 1, minWidth: 250 }}>
              <SectionTitle>Issues & Alerts</SectionTitle>
              {issues.length === 0 ? (
                <div
                  style={{
                    fontSize: 11,
                    color: ss.textMuted,
                    textAlign: "center",
                    padding: "20px 0",
                  }}
                >
                  No issues detected.
                </div>
              ) : (
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 6 }}
                >
                  {issues.map((issue, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "6px 8px",
                        background: ss.bgSurface,
                        borderRadius: 5,
                        border: `1px solid ${ss.border}`,
                      }}
                    >
                      <IssueBadge label={issue.badge} variant={issue.variant} />
                      <span
                        style={{
                          fontSize: 11,
                          color: ss.textPrimary,
                          fontFamily: ss.fontUI,
                        }}
                      >
                        {issue.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
