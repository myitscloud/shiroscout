/**
 * AgentDashboard — Remote Control AI Agent Status Dashboard
 *
 * Phase 18.5 — GUI: Agent Status Dashboard
 * Items 18.5.1 → 18.5.6
 *
 * Displays the lifecycle states of a remote control agent:
 *   Spawning → Diagnosing → Fixing → Validating → Handoff → Error
 *
 * WCAG 2.2 AA compliance:
 *   - role="status" / role="log" for live regions
 *   - aria-live="polite" on audit trail
 *   - aria-atomic="true" on phase announcements
 *   - Focus management on state changes
 *   - Sufficient color contrast on all badges and indicators
 *   - Loading skeletons with aria-label="Loading"
 */

import { useEffect, useRef, useState } from "react";
import { ss } from "@/features/shell/theme";

// ─── Types ─────────────────────────────────────────────────────────────────

export type AgentPhase =
  | "Spawning"
  | "Diagnosing"
  | "Fixing"
  | "Validating"
  | "Handoff"
  | "Error"
  | "Idle";

export interface AuditEntry {
  timestamp: string;
  phase: AgentPhase;
  message: string;
  detail?: string;
}

export interface AgentDashboardProps {
  /** Unique session ID for this agent run. */
  sessionId: string;
  /** Current phase of the agent lifecycle. */
  phase: AgentPhase;
  /** Estimated TTL seconds for this session. */
  ttlSeconds: number;
  /** Elapsed seconds since session started. */
  elapsedSeconds: number;
  /** Array of audit trail entries (live). */
  auditEntries: AuditEntry[];
  /** Called when user clicks the Cancel button. */
  onCancel: () => void;
  /** Whether a phase transition is currently in progress. */
  transitioning?: boolean;
  /** Error message if phase === "Error". */
  errorMessage?: string;
  /** Number of diagnostic actions planned. */
  diagnosticCount?: number;
  /** Number of fix actions planned. */
  fixCount?: number;
}

// ─── Phase Metadata ────────────────────────────────────────────────────────

interface PhaseMeta {
  label: string;
  color: string;
  bg: string;
  border: string;
  icon: "spawn" | "diagnose" | "fix" | "validate" | "handoff" | "error" | "idle";
  description: string;
}

const PHASE_META: Record<AgentPhase, PhaseMeta> = {
  Spawning: {
    label: "Spawning Agent",
    color: ss.badgeInfo,
    bg: ss.badgeInfoBg,
    border: "rgba(56,132,255,.35)",
    icon: "spawn",
    description: "Initializing agent and loading policy context…",
  },
  Diagnosing: {
    label: "Diagnosing System",
    color: ss.accentBlue,
    bg: ss.accentBlueBg,
    border: "rgba(99,102,241,.35)",
    icon: "diagnose",
    description: "Analyzing event logs, health snapshot, and system state…",
  },
  Fixing: {
    label: "Applying Fixes",
    color: ss.badgeWarn,
    bg: ss.badgeWarnBg,
    border: "rgba(210,153,34,.35)",
    icon: "fix",
    description: "Executing approved remediation actions…",
  },
  Validating: {
    label: "Validating Results",
    color: ss.badgeOk,
    bg: ss.badgeOkBg,
    border: "rgba(63,185,80,.35)",
    icon: "validate",
    description: "Verifying that applied fixes resolved the issues…",
  },
  Handoff: {
    label: "Handoff Complete",
    color: ss.badgeOk,
    bg: ss.badgeOkBg,
    border: "rgba(63,185,80,.35)",
    icon: "handoff",
    description: "Agent completed its work. Results are ready for review.",
  },
  Error: {
    label: "Error",
    color: ss.badgeErr,
    bg: ss.badgeErrBg,
    border: "rgba(248,81,73,.35)",
    icon: "error",
    description: "The agent encountered an unrecoverable error.",
  },
  Idle: {
    label: "Idle",
    color: ss.textMuted,
    bg: ss.bgRaised,
    border: ss.border,
    icon: "idle",
    description: "Agent is idle, awaiting instructions.",
  },
};

// ─── Phase Icon ────────────────────────────────────────────────────────────

function PhaseIcon({ phase, size = 14 }: { phase: AgentPhase; size?: number }) {
  const meta = PHASE_META[phase];
  const common = {
    fill: "none",
    height: size,
    stroke: meta.color,
    strokeWidth: 2,
    viewBox: "0 0 24 24",
    width: size,
    "aria-hidden": true as const,
  };

  switch (meta.icon) {
    case "spawn":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10" />
          <line x1="12" x2="12" y1="8" y2="16" />
          <line x1="8" x2="16" y1="12" y2="12" />
        </svg>
      );
    case "diagnose":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" x2="16.65" y1="21" y2="16.65" />
        </svg>
      );
    case "fix":
      return (
        <svg {...common}>
          <path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />
        </svg>
      );
    case "validate":
      return (
        <svg {...common}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    case "handoff":
      return (
        <svg {...common}>
          <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
      );
    case "error":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10" />
          <line x1="15" x2="9" y1="9" y2="15" />
          <line x1="9" x2="15" y1="9" y2="15" />
        </svg>
      );
    case "idle":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      );
  }
}

// ─── Loading Skeleton ──────────────────────────────────────────────────────

function SkeletonBar({ width = "60%", height = 12 }: { width?: string; height?: number }) {
  return (
    <div
      aria-label="Loading"
      role="status"
      style={{
        width,
        height,
        borderRadius: 4,
        background: `linear-gradient(90deg, ${ss.bgRaised} 25%, ${ss.bgHover} 50%, ${ss.bgRaised} 75%)`,
        backgroundSize: "200% 100%",
        animation: "ss-shimmer 1.5s ease-in-out infinite",
        marginBottom: 6,
      }}
    />
  );
}

function LoadingSkeleton() {
  return (
    <div style={{ padding: 16 }} role="region" aria-label="Dashboard loading">
      <SkeletonBar width="40%" height={16} />
      <SkeletonBar width="80%" height={12} />
      <div style={{ height: 8 }} />
      <SkeletonBar width="90%" height={10} />
      <SkeletonBar width="75%" height={10} />
      <SkeletonBar width="60%" height={10} />
      <div style={{ height: 8 }} />
      <SkeletonBar width="50%" height={12} />
    </div>
  );
}

// ─── TTL Countdown ─────────────────────────────────────────────────────────

function TtlCountdown({ remainingSeconds }: { remainingSeconds: number }) {
  const isLow = remainingSeconds < 60;
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;

  const color = isLow ? ss.badgeErr : remainingSeconds < 300 ? ss.badgeWarn : ss.textMuted;

  return (
    <span
      style={{
        fontSize: 10,
        fontFamily: ss.fontMono,
        color,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
      }}
      aria-label={`TTL remaining: ${minutes}m ${seconds}s`}
    >
      <svg
        fill="none"
        height="10"
        stroke={color}
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="10"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
      {minutes}:{seconds.toString().padStart(2, "0")}
    </span>
  );
}

// ─── Phase Indicator ───────────────────────────────────────────────────────

function PhaseIndicator({
  phase,
  transitioning,
}: {
  phase: AgentPhase;
  transitioning?: boolean;
}) {
  const meta = PHASE_META[phase];
  const isTerminal = phase === "Handoff" || phase === "Error";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "12px 16px",
        borderRadius: 8,
        background: meta.bg,
        border: `1px solid ${meta.border}`,
        transition: "all .3s ease",
      }}
    >
      {/* Animated spinner for non-terminal phases */}
      {!isTerminal && (
        <div
          style={{
            width: 14,
            height: 14,
            border: `2px solid ${meta.color}33`,
            borderTopColor: meta.color,
            borderRadius: "50%",
            animation: "ss-spin 0.8s linear infinite",
            flexShrink: 0,
          }}
        />
      )}
      {/* Static icon for terminal phases */}
      {isTerminal && <PhaseIcon phase={phase} size={16} />}

      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: meta.color,
            fontFamily: ss.fontUI,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          {meta.label}
          {transitioning && (
            <span
              style={{
                fontSize: 9,
                color: ss.textMuted,
                fontFamily: ss.fontMono,
                fontWeight: 400,
              }}
            >
              (transitioning…)
            </span>
          )}
        </div>
        <div
          style={{
            fontSize: 10,
            color: meta.color,
            opacity: 0.8,
            marginTop: 2,
            lineHeight: 1.4,
          }}
        >
          {meta.description}
        </div>
      </div>
    </div>
  );
}

// ─── Audit Trail Entry ─────────────────────────────────────────────────────

function AuditEntryRow({
  entry,
  isLatest,
}: {
  entry: AuditEntry;
  isLatest: boolean;
}) {
  const meta = PHASE_META[entry.phase];
  return (
    <div
      role={isLatest ? "status" : undefined}
      aria-live={isLatest ? "polite" : undefined}
      style={{
        display: "flex",
        gap: 8,
        padding: "5px 10px",
        borderRadius: 4,
        background: isLatest ? `${meta.bg}40` : "transparent",
        fontSize: 10,
        fontFamily: ss.fontMono,
        lineHeight: 1.6,
        transition: "background .2s",
      }}
    >
      {/* Timestamp */}
      <span
        style={{
          color: ss.textMuted,
          flexShrink: 0,
          width: 64,
          fontSize: 9,
        }}
      >
        {entry.timestamp}
      </span>

      {/* Phase badge */}
      <span
        style={{
          flexShrink: 0,
          padding: "0 5px",
          borderRadius: 3,
          background: meta.bg,
          color: meta.color,
          fontSize: 8,
          fontWeight: 700,
          fontFamily: ss.fontMono,
          height: 16,
          lineHeight: "16px",
        }}
      >
        {entry.phase.toUpperCase()}
      </span>

      {/* Message */}
      <span style={{ color: ss.textSecondary, flex: 1 }}>{entry.message}</span>

      {/* Detail tooltip on hover */}
      {entry.detail && (
        <span
          title={entry.detail}
          style={{
            color: ss.textMuted,
            cursor: "help",
            fontSize: 9,
            flexShrink: 0,
          }}
        >
          ⓘ
        </span>
      )}
    </div>
  );
}

// ─── Data Bar (Stats Row) ──────────────────────────────────────────────────

function DataBar({
  diagnosticCount,
  fixCount,
  elapsedSeconds,
  ttlSeconds,
}: {
  diagnosticCount?: number;
  fixCount?: number;
  elapsedSeconds: number;
  ttlSeconds: number;
}) {
  const remaining = Math.max(0, ttlSeconds - elapsedSeconds);
  const progressPct =
    ttlSeconds > 0 ? Math.min(100, (elapsedSeconds / ttlSeconds) * 100) : 0;

  const items: { label: string; value: string | number; color?: string }[] = [];

  if (diagnosticCount !== undefined) {
    items.push({ label: "Diagnostics", value: diagnosticCount, color: ss.accentBlue });
  }
  if (fixCount !== undefined) {
    items.push({ label: "Fixes", value: fixCount, color: ss.badgeWarn });
  }
  items.push({
    label: "Elapsed",
    value: `${Math.floor(elapsedSeconds / 60)}m ${elapsedSeconds % 60}s`,
    color: ss.textSecondary,
  });

  return (
    <div
      style={{
        padding: "8px 16px",
        borderTop: `1px solid ${ss.borderSubtle}`,
        borderBottom: `1px solid ${ss.borderSubtle}`,
        background: ss.bgBase,
      }}
    >
      {/* Stats row */}
      <div
        style={{
          display: "flex",
          gap: 16,
          flexWrap: "wrap",
          marginBottom: 6,
        }}
      >
        {items.map((item) => (
          <div key={item.label} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 9, color: ss.textMuted }}>{item.label}:</span>
            <span
              style={{
                fontSize: 10,
                fontFamily: ss.fontMono,
                fontWeight: 600,
                color: item.color ?? ss.textPrimary,
              }}
            >
              {item.value}
            </span>
          </div>
        ))}
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center" }}>
          <TtlCountdown remainingSeconds={remaining} />
        </div>
      </div>

      {/* TTL progress bar */}
      <div
        role="progressbar"
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Session TTL progress"
        style={{
          width: "100%",
          height: 3,
          borderRadius: 2,
          background: ss.borderSubtle,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: "100%",
            borderRadius: 2,
            background: remaining < 60 ? ss.ledRed : remaining < 300 ? ss.ledYellow : ss.accentBlue,
            transition: "width 1s linear, background .3s",
          }}
        />
      </div>
    </div>
  );
}

// ─── Error Panel ───────────────────────────────────────────────────────────

function ErrorPanel({ message, onCancel }: { message: string; onCancel: () => void }) {
  return (
    <div
      role="alert"
      style={{
        margin: "12px 16px",
        padding: "12px 16px",
        borderRadius: 8,
        background: ss.badgeErrBg,
        border: `1px solid ${ss.ledRed}44`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 6,
        }}
      >
        <PhaseIcon phase="Error" size={16} />
        <span style={{ fontSize: 12, fontWeight: 700, color: ss.badgeErr }}>
          Agent Error
        </span>
      </div>
      <p
        style={{
          fontSize: 10.5,
          color: ss.textSecondary,
          lineHeight: 1.5,
          margin: 0,
          fontFamily: ss.fontMono,
        }}
      >
        {message}
      </p>
      <button
        onClick={onCancel}
        style={{
          marginTop: 10,
          padding: "6px 14px",
          borderRadius: 6,
          background: ss.bgRaised,
          border: `1px solid ${ss.border}`,
          color: ss.textPrimary,
          fontSize: 10,
          cursor: "pointer",
          fontFamily: ss.fontUI,
          fontWeight: 600,
        }}
      >
        Dismiss & Return
      </button>
    </div>
  );
}

// ─── Cancel Button ─────────────────────────────────────────────────────────

function CancelButton({ onCancel, phase }: { onCancel: () => void; phase: AgentPhase }) {
  const isTerminal = phase === "Handoff" || phase === "Error";
  if (isTerminal) return null;

  return (
    <button
      onClick={onCancel}
      style={{
        padding: "6px 12px",
        borderRadius: 6,
        background: ss.badgeErrBg,
        border: `1px solid ${ss.ledRed}33`,
        color: ss.badgeErr,
        fontSize: 10,
        cursor: "pointer",
        fontFamily: ss.fontUI,
        fontWeight: 600,
        display: "flex",
        alignItems: "center",
        gap: 5,
        transition: "all .15s",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.opacity = "0.8"; }}
      onMouseLeave={(e) => { e.currentTarget.style.opacity = "1"; }}
      aria-label="Cancel agent execution"
    >
      <svg
        fill="none"
        height="10"
        stroke="currentColor"
        strokeWidth="2.5"
        viewBox="0 0 24 24"
        width="10"
        aria-hidden="true"
      >
        <line x1="18" x2="6" y1="6" y2="18" />
        <line x1="6" x2="18" y1="6" y2="18" />
      </svg>
      Cancel
    </button>
  );
}

// ─── Empty State ───────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 32,
        gap: 12,
        color: ss.textMuted,
      }}
      role="status"
      aria-label="No active agent session"
    >
      <svg
        fill="none"
        height="36"
        stroke="currentColor"
        strokeWidth="1.2"
        viewBox="0 0 24 24"
        width="36"
        aria-hidden="true"
        style={{ opacity: 0.35 }}
      >
        <rect height="14" rx="2" width="20" x="2" y="3" />
        <path d="M8 21h8M12 17v4" />
        <path d="M9 8l2 2-2 2M13 10h3" />
      </svg>
      <span style={{ fontSize: 12, fontWeight: 600 }}>No Active Agent</span>
      <span style={{ fontSize: 10, textAlign: "center", lineHeight: 1.5, maxWidth: 260 }}>
        Launch a remote support session from the AI Diagnostics page to see agent status here.
      </span>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────

export default function AgentDashboard({
  sessionId,
  phase,
  ttlSeconds,
  elapsedSeconds,
  auditEntries,
  onCancel,
  transitioning,
  errorMessage,
  diagnosticCount,
  fixCount,
}: AgentDashboardProps) {
  const [loading, setLoading] = useState(true);
  const auditEndRef = useRef<HTMLDivElement>(null);

  // Simulate initial loading state
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 300);
    return () => clearTimeout(timer);
  }, [sessionId]);

  // Auto-scroll audit trail to the latest entry
  useEffect(() => {
    auditEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [auditEntries]);

  if (loading) {
    return <LoadingSkeleton />;
  }

  const isTerminal = phase === "Handoff" || phase === "Error";
  const isIdle = phase === "Idle";

  if (isIdle && auditEntries.length === 0) {
    return <EmptyState />;
  }

  return (
    <div
      role="region"
      aria-label="Remote Agent Dashboard"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: ss.bgSurface,
        borderRadius: 8,
        border: `1px solid ${ss.border}`,
        overflow: "hidden",
        fontFamily: ss.fontUI,
        minHeight: 320,
      }}
    >
      {/* ─── Header ─────────────────────────────────────────── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 16px",
          borderBottom: `1px solid ${ss.border}`,
          background: ss.bgSurface,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg
            fill="none"
            height="14"
            stroke="#a371f7"
            strokeWidth="1.5"
            viewBox="0 0 24 24"
            width="14"
            aria-hidden="true"
          >
            <rect height="14" rx="2" width="20" x="2" y="3" />
            <path d="M8 21h8M12 17v4" />
            <path d="M9 8l2 2-2 2M13 10h3" />
          </svg>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: ss.textPrimary,
            }}
          >
            Remote Agent Status
          </span>
          <span
            style={{
              fontSize: 8,
              color: ss.textMuted,
              fontFamily: ss.fontMono,
            }}
          >
            [{sessionId.substring(0, 8)}…]
          </span>
        </div>

        <CancelButton onCancel={onCancel} phase={phase} />
      </div>

      {/* ─── Phase Indicator ───────────────────────────────── */}
      <div style={{ padding: "10px 16px", flexShrink: 0 }}>
        <PhaseIndicator phase={phase} transitioning={transitioning} />
      </div>

      {/* ─── Data Bar ───────────────────────────────────────── */}
      <div style={{ flexShrink: 0 }}>
        <DataBar
          diagnosticCount={diagnosticCount}
          fixCount={fixCount}
          elapsedSeconds={elapsedSeconds}
          ttlSeconds={ttlSeconds}
        />
      </div>

      {/* ─── Audit Trail ────────────────────────────────────── */}
      <div
        role="log"
        aria-live="polite"
        aria-label="Agent audit trail"
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "4px 0",
          background: ss.bgBase,
        }}
      >
        {auditEntries.length === 0 && !isTerminal && (
          <div
            style={{
              fontSize: 10,
              color: ss.textMuted,
              textAlign: "center",
              padding: 20,
            }}
          >
            Waiting for agent activity…
          </div>
        )}

        {auditEntries.map((entry, idx) => (
          <AuditEntryRow
            key={idx}
            entry={entry}
            isLatest={idx === auditEntries.length - 1}
          />
        ))}

        {/* Inline loading indicator for active phases */}
        {!isTerminal && auditEntries.length > 0 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "5px 10px",
              fontSize: 9,
              color: ss.textMuted,
              fontFamily: ss.fontMono,
            }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                border: "1.5px solid currentColor",
                borderTopColor: "transparent",
                borderRadius: "50%",
                animation: "ss-spin 0.8s linear infinite",
              }}
            />
            {phase === "Diagnosing"
              ? "Analyzing system…"
              : phase === "Fixing"
                ? "Applying fix…"
                : "Processing…"}
          </div>
        )}

        <div ref={auditEndRef} />
      </div>

      {/* ─── Error Panel ────────────────────────────────────── */}
      {phase === "Error" && errorMessage && (
        <ErrorPanel message={errorMessage} onCancel={onCancel} />
      )}

      {/* ─── Handoff Summary ────────────────────────────────── */}
      {phase === "Handoff" && (
        <div
          role="status"
          style={{
            padding: "10px 16px",
            borderTop: `1px solid ${ss.borderSubtle}`,
            background: ss.badgeOkBg,
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 10.5,
            color: ss.badgeOk,
            fontWeight: 600,
          }}
        >
          <PhaseIcon phase="Handoff" size={14} />
          Agent session completed successfully. Results have been handed off.
        </div>
      )}
    </div>
  );
}