import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  runHealthSnapshot,
  executeFix,
  type HealthFinding,
} from "@/lib/tauri-commands";

// ─── Micro-components ──────────────────────────────────────────

function ActionBtn({
  children,
  onClick,
  variant = "ghost",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "checking";
}) {
  const [hov, setHov] = useState(false);
  const isPrimary = variant === "primary";
  const isChecking = variant === "checking";

  return (
    <button
      disabled={isChecking}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "6px 12px",
        borderRadius: 6,
        fontSize: 11,
        cursor: isChecking ? "default" : "pointer",
        fontFamily: ss.fontUI,
        transition: "all .12s",
        border: `1px solid ${isPrimary ? ss.accentBlueBorder : isChecking ? ss.accentBlueBorder : ss.border}`,
        background: isPrimary
          ? hov ? "#1f4a75" : "#1a3a5c"
          : isChecking
            ? ss.accentBlueBg
            : hov ? ss.bgActive : ss.bgRaised,
        color: isPrimary
          ? ss.accentBlue
          : isChecking
            ? ss.accentBlue
            : hov ? ss.textPrimary : ss.textSecondary,
        animation: isChecking ? "recheck-pulse 1s ease-in-out infinite" : "none",
      }}
    >
      {children}
    </button>
  );
}

// ─── Category colors ──────────────────────────────────────────
function categoryColor(cat: string): string {
  switch (cat) {
    case "SECURITY": return ss.ledRed;
    case "MAINTENANCE": return ss.accentBlue;
    case "STORAGE": return ss.badgePurple;
    case "SYSTEM": return ss.textSecondary;
    default: return ss.textMuted;
  }
}

// ─── Main Page ──────────────────────────────────────────────────
export default function DesktopHealth() {
  const { pcName, addLog } = useEnvironment();
  const navigate = useNavigate();
  const [findings, setFindings] = useState<HealthFinding[]>([]);
  const [loading, setLoading] = useState(true);
  const [fixing, setFixing] = useState<string | null>(null);
  const [firstLoad, setFirstLoad] = useState(true);

  // Hardcoded card order so the grid renders immediately with
  // placeholder cards — LEDs update in-place as results stream back.
  const PLACEHOLDER_ORDER = [
    "firewall", "bitlocker", "defender", "disk_space", "smart",
    "uac", "windows_update", "system_restore", "secure_boot",
    "tpm", "network_profile", "rdp", "pending_reboot", "activation",
  ];

  useEffect(() => {
    // Build placeholder map keyed by fixId category
    const placeholders = PLACEHOLDER_ORDER.map((key, i) => ({
      category:
        key === "disk_space" || key === "smart" ? "STORAGE" :
        key === "windows_update" || key === "system_restore" || key === "pending_reboot" ? "MAINTENANCE" :
        key === "activation" ? "SYSTEM" : "SECURITY",
      title: "Checking…",
      description: `Health check #${i + 1} in progress`,
      severity: "L1" as const,
      fix_id: "",
      current_value: "Checking…",
      recommended_value: "—",
      passed: false,
    }));
    setFindings(placeholders);
  }, []);

  async function load() {
    setLoading(true);
    try {
      const f = await runHealthSnapshot();
      setFindings(f);
      setFirstLoad(false);
    } catch {
      // keep placeholders on error
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => load(), 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcName]);

  async function handleFix(fixId: string) {
    setFixing(fixId);
    try {
      await executeFix(fixId);
      addLog("log-ok", `[Health] Applied fix: ${fixId}`);
      await load();
    } catch (e) {
      addLog("log-err", `[Health] Fix failed: ${fixId} — ${e}`);
    } finally {
      setFixing(null);
    }
  }

  const grouped: Record<string, HealthFinding[]> = {};
  for (const f of findings) {
    (grouped[f.category] ||= []).push(f);
  }

  const total = findings.length;
  const passed = findings.filter((f) => f.passed).length;
  const needsAttention = total - passed;

  const categoryLabels: Record<string, string> = {
    SECURITY: "🔒 Security",
    MAINTENANCE: "🛠 Maintenance",
    STORAGE: "💾 Storage",
    SYSTEM: "⚙ System",
  };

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
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 14,
      }}>
        <div>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 15,
            fontWeight: 600,
            color: ss.textPrimary,
          }}>
            <svg fill="none" height="18" stroke={ss.ledGreen} strokeWidth="2" viewBox="0 0 24 24" width="18">
              <path d="M22 11.08V12a10 10 0 11-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            Desktop Health
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            {pcName} — {loading ? "Running checks…" : `${passed}/${total} passing`}
            {needsAttention > 0 && <span style={{ color: ss.ledRed }}> — {needsAttention} need attention</span>}
          </div>
        </div>
        <ActionBtn onClick={load} variant={loading ? "checking" : "ghost"}>
          <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" style={{
            animation: loading ? "ss-spin .8s linear infinite" : "none",
          }} viewBox="0 0 24 24" width="12">
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          {loading ? "Checking…" : "Refresh"}
        </ActionBtn>
      </div>

      {/* Summary banner */}
      {total > 0 && (
        <div style={{
          background: needsAttention > 0 ? ss.badgeWarnBg : "rgba(40,167,69,.12)",
          border: `1px solid ${needsAttention > 0 ? "rgba(210,153,34,.3)" : "rgba(40,167,69,.25)"}`,
          borderRadius: 8,
          padding: "10px 14px",
          marginBottom: 14,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}>
          <span style={{ fontSize: 20 }}>{needsAttention > 0 ? "⚠️" : "✅"}</span>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: needsAttention > 0 ? ss.ledYellow : ss.ledGreen }}>
              {needsAttention > 0
                ? `${needsAttention} item(s) need attention`
                : "All health checks passed"}
            </div>
            <div style={{ fontSize: 10, color: ss.textMuted, marginTop: 1 }}>
              {needsAttention > 0
                ? "Review items below and apply fixes where available"
                : "System meets all baseline security and maintenance standards"}
            </div>
          </div>
          {needsAttention > 0 && (
            <div style={{ marginLeft: "auto" }}>
              <ActionBtn onClick={() => navigate("/ai/diagnostics")} variant="primary">
                Analyze with AI
              </ActionBtn>
            </div>
          )}
        </div>
      )}

      {/* Category sections */}
      {Object.entries(grouped).map(([cat, items]) => {
        const catPassed = items.filter((f) => f.passed).length;
        return (
          <div key={cat} style={{ marginBottom: 14 }}>
            <div style={{
              fontSize: 12,
              fontWeight: 600,
              color: categoryColor(cat),
              textTransform: "uppercase",
              letterSpacing: ".05em",
              marginBottom: 8,
              fontFamily: ss.fontUI,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}>
              {categoryLabels[cat] || cat}
              <span style={{ fontSize: 10, fontWeight: 400, color: ss.textMuted }}>
                {catPassed}/{items.length} passing
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 8 }}>
              {items.map((f, i) => (
                <div
                  key={i}
                  style={{
                    background: ss.bgSurface,
                    border: `1px solid ${f.passed ? "rgba(63,185,80,.2)" : f.fixId ? "rgba(220,53,69,.3)" : "rgba(210,153,34,.3)"}`,
                    borderRadius: 8,
                    padding: "10px 14px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    transition: "border-color .2s",
                  }}
                >
                  <span style={{ fontSize: 16, flexShrink: 0 }}>
                    {f.passed ? "🟢" : f.fixId ? "🔴" : "🟡"}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: f.passed ? ss.ledGreen : f.fixId ? ss.badgeErr : ss.ledYellow,
                    }}>
                      {f.title}
                    </div>
                    <div style={{
                      fontSize: 9,
                      color: ss.textMuted,
                      marginTop: 2,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}>
                      {f.currentValue !== f.recommendedValue
                        ? `${f.currentValue} → ${f.recommendedValue}`
                        : f.description}
                    </div>
                  </div>
                  {f.fixId && !f.passed && (
                    <button
                      disabled={fixing === f.fixId}
                      onClick={() => handleFix(f.fixId)}
                      style={{
                        flexShrink: 0,
                        fontSize: 9,
                        padding: "3px 10px",
                        borderRadius: 4,
                        background: fixing === f.fixId ? ss.bgActive : ss.accentBlueBg,
                        border: `1px solid ${ss.accentBlueBorder}`,
                        color: ss.accentBlue,
                        cursor: fixing === f.fixId ? "wait" : "pointer",
                        fontFamily: ss.fontUI,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {fixing === f.fixId ? "…" : "Fix Now"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {/* Loading state */}
      {loading && (
        <div style={{
          color: ss.textMuted,
          fontSize: 12,
          padding: "20px 0",
          display: "flex",
          alignItems: "center",
          gap: 8,
          justifyContent: "center",
        }}>
          <svg fill="none" height="14" stroke={ss.accentBlue} strokeWidth="2" style={{ animation: "ss-spin .8s linear infinite" }} viewBox="0 0 24 24" width="14">
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" /><polyline points="21 3 21 9 15 9" />
          </svg>
          Scanning firewall, BitLocker, Defender, disk health, updates, and more — this should only take a moment…
        </div>
      )}
    </div>
  );
}