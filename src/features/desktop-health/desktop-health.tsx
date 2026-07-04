// src/features/desktop-health/desktop-health.tsx
//
// Proactive Desktop Health page — runs 14 health checks via the
// native Rust backend (sysinfo + winreg for 6 checks, single PS
// invocation for 8 checks) for ~3s total vs ~15-25s previously.
// Faster, more reliable, zero inline PowerShell in the frontend.
//
// Architecture:
//   React → runHealthSnapshotNative() → Rust native engine → React UI

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useSessionContext } from "@/components/session/SessionContext";
import { useEnvironment } from "@/features/environment/use-environment";
import { useHealthContext } from "@/features/health-context/HealthContext";
import { useSs } from "@/features/shell/theme";
import {
  executeFix,
  type HealthFinding,
  runHealthSnapshotNative,
} from "@/lib/tauri-commands";

// ─── Category icon SVGs ───────────────────────────────────────
const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  SECURITY: (
    <svg
      fill="none"
      height="14"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="14"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  ),
  MAINTENANCE: (
    <svg
      fill="none"
      height="14"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="14"
    >
      <path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />
    </svg>
  ),
  STORAGE: (
    <svg
      fill="none"
      height="14"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="14"
    >
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
    </svg>
  ),
  SYSTEM: (
    <svg
      fill="none"
      height="14"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="14"
    >
      <rect height="14" rx="2" width="20" x="2" y="3" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  ),
};

// ─── Severity colors
const SEVERITY_STYLES: Record<
  string,
  { bg: string; color: string; label: string }
> = {
  L1: { bg: "rgba(63,185,80,.15)", color: "#3fb950", label: "SAFE" },
  L2: { bg: "rgba(88,166,255,.12)", color: "#58a6ff", label: "INFO" },
  L3: { bg: "rgba(168,113,247,.12)", color: "#a371f7", label: "REVIEW" },
};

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
  const ss = useSs();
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
          ? hov
            ? "#1f4a75"
            : "#1a3a5c"
          : isChecking
            ? ss.accentBlueBg
            : hov
              ? ss.bgActive
              : ss.bgRaised,
        color: isPrimary
          ? ss.accentBlue
          : isChecking
            ? ss.accentBlue
            : hov
              ? ss.textPrimary
              : ss.textSecondary,
        animation: isChecking
          ? "recheck-pulse 1s ease-in-out infinite"
          : "none",
      }}
    >
      {children}
    </button>
  );
}

function categoryColor(cat: string, ss: ReturnType<typeof useSs>): string {
  switch (cat) {
    case "SECURITY":
      return ss.accentBlue;
    case "MAINTENANCE":
      return ss.badgePurple;
    case "STORAGE":
      return ss.ledRed;
    case "SYSTEM":
      return ss.textSecondary;
    default:
      return ss.textMuted;
  }
}

// ─── Main Page ──────────────────────────────────────────────────
export default function DesktopHealth() {
  const ss = useSs();
  const { pcName, addLog } = useEnvironment();
  const navigate = useNavigate();
  const healthCtx = useHealthContext();
  const [findings, setFindings] = useState<HealthFinding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fixing, setFixing] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [autoScan, setAutoScan] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem("shiroscout-health-autoscan");
      return stored === null ? true : stored === "true";
    } catch {
      return true;
    }
  });
  const mountedRef = useRef(true);

  // Session recorder
  let sessionCtx: ReturnType<typeof useSessionContext> | null = null;
  try {
    sessionCtx = useSessionContext();
  } catch {
    /* session not available */
  }

  // ─── Load health snapshot via native Rust backend ──────────
  async function load() {
    setLoading(true);
    setError(null);

    const timeoutId = setTimeout(() => {
      if (mountedRef.current) {
        setLoading(false);
        setError("Scan timed out after 35 seconds. Try again.");
      }
    }, 35_000);

    try {
      const allFindings = await runHealthSnapshotNative();

      clearTimeout(timeoutId);

      if (mountedRef.current) {
        setFindings(allFindings);

        // Share findings with Dashboard via HealthContext
        healthCtx.updateFindings(allFindings);

        // Session recording
        if (sessionCtx?.started && allFindings.length > 0) {
          const passed = allFindings.filter((f) => f.passed).length;
          const failed = allFindings.length - passed;
          sessionCtx
            .recordHealthSnapshot({
              totalChecks: allFindings.length,
              passed,
              failed,
              findings: allFindings.map((x) => ({
                category: x.category,
                title: x.title,
                description: x.description,
                severity: x.severity,
                currentValue: x.currentValue,
                recommendedValue: x.recommendedValue,
                passed: x.passed,
              })),
            })
            .catch(() => {
              /* non-blocking */
            });
        }
      }
    } catch (e) {
      clearTimeout(timeoutId);
      if (mountedRef.current) {
        const msg = String(e);
        setError(msg.length > 200 ? msg.substring(0, 200) + "…" : msg);
      }
    } finally {
      clearTimeout(timeoutId);
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }

  // ─── Placeholder on mount ─────────────────────────────────
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ─── Auto-scan ────────────────────────────────────────────
  useEffect(() => {
    if (!autoScan) {
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => load(), 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcName, autoScan]);

  // ─── Handle fix ──────────────────────────────────────────
  async function handleFix(fixId: string) {
    const startedAt = Date.now();
    setFixing(fixId);
    let success = false;
    let outputSummary = "";
    try {
      await executeFix(fixId);
      success = true;
      outputSummary = `Fix ${fixId} completed successfully`;
      addLog("log-ok", `[Health] Applied fix: ${fixId}`);
      await load();
    } catch (e) {
      outputSummary = `Fix failed: ${String(e).substring(0, 200)}`;
      addLog("log-err", `[Health] Fix failed: ${fixId} — ${e}`);
    } finally {
      setFixing(null);
      if (sessionCtx?.started) {
        const durationMs = Date.now() - startedAt;
        const finding = findings.find((f) => f.fixId === fixId);
        sessionCtx
          .recordFixApplied({
            fixId,
            command: finding?.command ?? fixId,
            description: finding?.title ?? fixId,
            success,
            durationMs,
            outputSummary,
          })
          .catch(() => {
            /* non-blocking */
          });
      }
    }
  }

  // ─── Group by category ─────────────────────────────────────
  const grouped: Record<string, HealthFinding[]> = {};
  for (const f of findings) {
    (grouped[f.category] ||= []).push(f);
  }
  for (const cat of Object.keys(grouped)) {
    grouped[cat].sort((a, b) => {
      if (a.passed !== b.passed) {
        return a.passed ? 1 : -1;
      }
      return 0;
    });
  }

  const total = findings.length;
  const passed = findings.filter((f) => f.passed).length;
  const needsAttention = total - passed;

  const categoryLabels: Record<string, string> = {
    SECURITY: "Security",
    MAINTENANCE: "Maintenance",
    STORAGE: "Storage",
    SYSTEM: "System",
  };

  // ─── Render ──────────────────────────────────────────────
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
              stroke={ss.ledGreen}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="18"
            >
              <path d="M22 11.08V12a10 10 0 11-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            Desktop Health
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Local PC —{" "}
            {loading
              ? "Running checks…"
              : error
                ? "Scan failed"
                : `${passed}/${total} passing`}
            {!(loading || error) && needsAttention > 0 && (
              <span style={{ color: ss.accentBlue }}>
                {" "}
                — {needsAttention} need review
              </span>
            )}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 2,
            }}
          >
            <div style={{ fontSize: 10, color: ss.textMuted }}>
              🟢 SAFE = Read-only / no changes &nbsp;|&nbsp; 🔵 INFO = Needs
              review &nbsp;|&nbsp; 🟣 REVIEW = Requires attention
            </div>
            {/* Auto-scan toggle */}
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                cursor: "pointer",
                fontSize: 10,
                color: ss.textMuted,
                userSelect: "none",
              }}
              title={
                autoScan
                  ? "Auto-scan on page visit — click to disable"
                  : "Manual scan only — click to enable auto-scan"
              }
            >
              <span>Auto</span>
              <div
                aria-checked={autoScan}
                aria-label="Toggle auto-scan"
                onClick={() => {
                  const next = !autoScan;
                  setAutoScan(next);
                  try {
                    localStorage.setItem(
                      "shiroscout-health-autoscan",
                      String(next)
                    );
                  } catch {
                    /* ignore */
                  }
                  if (next && findings.length === 0) {
                    load();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setAutoScan((prev) => {
                      const next = !prev;
                      try {
                        localStorage.setItem(
                          "shiroscout-health-autoscan",
                          String(next)
                        );
                      } catch {
                        /* ignore */
                      }
                      return next;
                    });
                  }
                }}
                role="switch"
                style={{
                  width: 28,
                  height: 15,
                  borderRadius: 8,
                  background: autoScan ? ss.accentBlue : "rgba(139,148,158,.3)",
                  position: "relative",
                  transition: "background .15s",
                  flexShrink: 0,
                }}
                tabIndex={0}
              >
                <div
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    background: "#fff",
                    position: "absolute",
                    top: 1.5,
                    left: autoScan ? 14 : 2,
                    transition: "left .15s",
                    boxShadow: "0 1px 2px rgba(0,0,0,.3)",
                  }}
                />
              </div>
            </label>
          </div>
        </div>
        <ActionBtn onClick={load} variant={loading ? "checking" : "ghost"}>
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            style={{
              animation: loading ? "ss-spin .8s linear infinite" : "none",
            }}
            viewBox="0 0 24 24"
            width="12"
          >
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          {loading ? "Checking…" : "Refresh"}
        </ActionBtn>
      </div>

      {/* Risk level badges row */}
      <div
        style={{
          display: "flex",
          gap: 14,
          marginBottom: 12,
          paddingLeft: 2,
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            fontSize: 10,
            color: ss.textMuted,
          }}
        >
          <span
            style={{
              width: 3,
              height: 14,
              borderRadius: 2,
              background: ss.ledGreen,
              flexShrink: 0,
            }}
          />
          <span style={{ color: ss.ledGreen, fontWeight: 600 }}>SAFE</span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            fontSize: 10,
            color: ss.textMuted,
          }}
        >
          <span
            style={{
              width: 3,
              height: 14,
              borderRadius: 2,
              background: ss.accentBlue,
              flexShrink: 0,
            }}
          />
          <span style={{ color: ss.accentBlue, fontWeight: 600 }}>INFO</span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            fontSize: 10,
            color: ss.textMuted,
          }}
        >
          <span
            style={{
              width: 3,
              height: 14,
              borderRadius: 2,
              background: ss.badgePurple,
              flexShrink: 0,
            }}
          />
          <span style={{ color: ss.badgePurple, fontWeight: 600 }}>REVIEW</span>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.accentBlueBorder}`,
            borderRadius: 8,
            padding: "10px 14px",
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span style={{ fontSize: 16, color: ss.accentBlue }}>ℹ️</span>
          <div style={{ flex: 1 }}>
            <div
              style={{ fontSize: 12, fontWeight: 600, color: ss.accentBlue }}
            >
              Scan failed — {error}
            </div>
            <div style={{ fontSize: 10, color: ss.textMuted, marginTop: 1 }}>
              Click Retry to run the health scan again.
            </div>
          </div>
          <ActionBtn onClick={load} variant="primary">
            Retry
          </ActionBtn>
        </div>
      )}

      {/* Summary banner */}
      {!error && total > 0 && (
        <div
          style={{
            background:
              needsAttention > 0 ? ss.bgSurface : "rgba(40,167,69,.12)",
            border: `1px solid ${needsAttention > 0 ? ss.accentBlueBorder : "rgba(40,167,69,.25)"}`,
            borderRadius: 8,
            padding: "10px 14px",
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span style={{ fontSize: 20 }}>
            {needsAttention > 0 ? "ℹ️" : "✅"}
          </span>
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: needsAttention > 0 ? ss.accentBlue : ss.ledGreen,
              }}
            >
              {needsAttention > 0
                ? `${needsAttention} item(s) need review`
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
              <ActionBtn
                onClick={() => navigate("/ai/diagnostics")}
                variant="primary"
              >
                Analyze with AI
              </ActionBtn>
            </div>
          )}
        </div>
      )}

      {/* Category sections */}
      {!error &&
        Object.entries(grouped).map(([cat, items]) => {
          const catPassed = items.filter((f) => f.passed).length;
          return (
            <div key={cat} style={{ marginBottom: 14 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 8,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: categoryColor(cat, ss),
                    textTransform: "uppercase",
                    letterSpacing: ".05em",
                    fontFamily: ss.fontUI,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {CATEGORY_ICONS[cat] || null}
                  {categoryLabels[cat] || cat}
                </div>
                <span style={{ fontSize: 10, color: ss.textMuted }}>
                  {catPassed}/{items.length} passing
                </span>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
                  gap: 8,
                }}
              >
                {items.map((f, i) => {
                  const isExpanded = expanded === `${cat}-${i}`;
                  const sevStyle =
                    SEVERITY_STYLES[f.severity] || SEVERITY_STYLES.L3;
                  return (
                    <div
                      key={i}
                      onClick={() =>
                        setExpanded(isExpanded ? null : `${cat}-${i}`)
                      }
                      style={{
                        background: ss.bgSurface,
                        border: `1px solid ${ss.border}`,
                        borderRadius: 8,
                        padding: "12px 14px",
                        cursor: "pointer",
                        transition: "border-color .2s, background .2s",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <span style={{ fontSize: 14, flexShrink: 0 }}>
                          {f.passed ? "🟢" : f.fixId ? "🔵" : "🟣"}
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              color: ss.textPrimary,
                            }}
                          >
                            {f.title}
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: 9,
                            fontWeight: 600,
                            fontFamily: ss.fontMono,
                            padding: "1px 6px",
                            borderRadius: 4,
                            background: sevStyle.bg,
                            color: sevStyle.color,
                            flexShrink: 0,
                          }}
                        >
                          {sevStyle.label}
                        </span>
                        {f.fixId && !f.passed && (
                          <button
                            disabled={fixing === f.fixId}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleFix(f.fixId);
                            }}
                            style={{
                              flexShrink: 0,
                              fontSize: 9,
                              padding: "3px 10px",
                              borderRadius: 4,
                              background:
                                fixing === f.fixId
                                  ? ss.bgActive
                                  : ss.accentBlueBg,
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

                      {isExpanded && (
                        <div
                          style={{
                            marginTop: 8,
                            paddingTop: 8,
                            borderTop: `1px solid ${ss.borderSubtle}`,
                            fontSize: 10,
                            color: ss.textSecondary,
                            lineHeight: 1.6,
                          }}
                        >
                          <div>
                            <span style={{ color: ss.textMuted }}>
                              Current:
                            </span>{" "}
                            {f.currentValue}
                          </div>
                          <div>
                            <span style={{ color: ss.textMuted }}>
                              Recommended:
                            </span>{" "}
                            {f.recommendedValue}
                          </div>
                          {f.description && (
                            <div
                              style={{
                                marginTop: 4,
                                color: ss.textMuted,
                                fontStyle: "italic",
                              }}
                            >
                              {f.description}
                            </div>
                          )}
                        </div>
                      )}

                      {!isExpanded && f.currentValue !== f.recommendedValue && (
                        <div
                          style={{
                            fontSize: 9,
                            color: ss.textMuted,
                            marginTop: 4,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {f.currentValue} → {f.recommendedValue}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

      {/* Loading state */}
      {loading && (
        <div
          style={{
            color: ss.textMuted,
            fontSize: 12,
            padding: "20px 0",
            display: "flex",
            alignItems: "center",
            gap: 8,
            justifyContent: "center",
          }}
        >
          <svg
            fill="none"
            height="14"
            stroke={ss.accentBlue}
            strokeWidth="2"
            style={{ animation: "ss-spin .8s linear infinite" }}
            viewBox="0 0 24 24"
            width="14"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          Scanning firewall, BitLocker, Defender, disk health, updates, and
          more…
        </div>
      )}
    </div>
  );
}
