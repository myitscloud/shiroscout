import { invoke } from "@tauri-apps/api/core";
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

// ─── Types ────────────────────────────────────────────────────
type FixLevel = "L1" | "L2" | "L3" | "L4";
type ApproveState =
  | "pending"
  | "approved"
  | "denied"
  | "running"
  | "done"
  | "error";
type Severity = "Critical" | "High" | "Medium" | "Low" | "None";

interface AiFinding {
  approveState: ApproveState;
  command: string;
  confidence: number; // 0-100
  eventIds: number[];
  id: string;
  level: FixLevel;
  result?: string;
  summary: string;
  title: string;
}

interface ChatMessage {
  content: string;
  role: "user" | "assistant" | "system";
  ts: string;
}

// Analysis result from ai_analyze_session
interface AnalysisResult {
  issues_found: number;
  recommended_fixes: RecommendedFix[];
  severity: Severity;
  summary: string;
}

interface RecommendedFix {
  command?: string;
  description: string;
  level: string;
  title: string;
}

// ─── Level definitions ────────────────────────────────────────
const LEVEL_META: Record<
  FixLevel,
  {
    color: string;
    bg: string;
    border: string;
    label: string;
    desc: string;
    autoRun: boolean;
  }
> = {
  L1: {
    color: ss.badgeOk,
    bg: ss.badgeOkBg,
    border: "rgba(63,185,80,.3)",
    label: "L1 — Safe Auto-Fix",
    desc: "Low-risk, well-known fix. Can be auto-run without approval.",
    autoRun: true,
  },
  L2: {
    color: ss.badgeWarn,
    bg: ss.badgeWarnBg,
    border: "rgba(210,153,34,.3)",
    label: "L2 — Needs Review",
    desc: "Moderate impact. Technician must review and approve before running.",
    autoRun: false,
  },
  L3: {
    color: ss.badgeErr,
    bg: ss.badgeErrBg,
    border: "rgba(248,81,73,.3)",
    label: "L3 — High Impact",
    desc: "Significant system change. Senior tech approval required.",
    autoRun: false,
  },
  L4: {
    color: "#ff6b6b",
    bg: "#3d0f0f",
    border: "rgba(255,107,107,.3)",
    label: "L4 — Critical / Destructive",
    desc: "Potentially destructive. Requires explicit documented approval.",
    autoRun: false,
  },
};

const SEVERITY_STYLE: Record<Severity, { color: string; bg: string }> = {
  Critical: { color: ss.badgeErr, bg: ss.badgeErrBg },
  High: { color: ss.badgeErr, bg: ss.badgeErrBg },
  Medium: { color: ss.badgeWarn, bg: ss.badgeWarnBg },
  Low: { color: ss.badgeInfo, bg: ss.badgeInfoBg },
  None: { color: ss.badgeOk, bg: ss.badgeOkBg },
};

// ─── Helper: finding card border color ───────────────────────
function findingBorderColor(state: ApproveState, metaBorder: string): string {
  if (state === "done") {
    return "rgba(63,185,80,.3)";
  }
  if (state === "denied") {
    return ss.border;
  }
  return metaBorder;
}

// ─── Helper: map raw level string to FixLevel ─────────────────
function toFixLevel(raw: string): FixLevel {
  const up = raw.toUpperCase();
  if (up === "L1") {
    return "L1";
  }
  if (up === "L2") {
    return "L2";
  }
  if (up === "L3") {
    return "L3";
  }
  if (up === "L4") {
    return "L4";
  }
  return "L2"; // safe default
}

// ─── PS Command preview box ───────────────────────────────────
function PsPreview({ cmd }: { cmd: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div
      style={{
        background: "#090c10",
        border: "1px solid #1f2937",
        borderRadius: 6,
        padding: "8px 10px",
        marginTop: 8,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 4,
        }}
      >
        <span
          style={{
            fontSize: 9,
            color: ss.textMuted,
            fontFamily: ss.fontMono,
            textTransform: "uppercase",
            letterSpacing: ".06em",
          }}
        >
          PowerShell Command
        </span>
        <button
          onClick={() => {
            navigator.clipboard.writeText(cmd);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            fontSize: 9,
            color: copied ? ss.ledGreen : ss.textMuted,
            fontFamily: ss.fontUI,
          }}
          type="button"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div
        style={{
          fontFamily: ss.fontMono,
          fontSize: 10,
          color: ss.badgeOk,
          wordBreak: "break-all",
          lineHeight: 1.6,
          userSelect: "text",
        }}
      >
        <span style={{ color: ss.accentBlue }}>PS&gt; </span>
        {cmd}
      </div>
    </div>
  );
}

// ─── Confidence bar ───────────────────────────────────────────
function ConfidenceBar({ value, level }: { value: number; level: FixLevel }) {
  const meta = LEVEL_META[level];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div
        style={{
          flex: 1,
          height: 4,
          background: ss.bgActive,
          borderRadius: 2,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${value}%`,
            background: meta.color,
            borderRadius: 2,
            transition: "width .5s",
          }}
        />
      </div>
      <span
        style={{
          fontFamily: ss.fontMono,
          fontSize: 11,
          fontWeight: 600,
          color: meta.color,
          flexShrink: 0,
        }}
      >
        {value}%
      </span>
    </div>
  );
}

// ─── Finding status badge ─────────────────────────────────────
function FindingStatusBadge({ state }: { state: ApproveState }) {
  if (state === "done") {
    return (
      <span
        style={{
          fontSize: 9,
          padding: "2px 7px",
          borderRadius: 8,
          background: ss.badgeOkBg,
          color: ss.badgeOk,
          fontFamily: ss.fontMono,
          fontWeight: 600,
          flexShrink: 0,
        }}
      >
        DONE
      </span>
    );
  }
  if (state === "denied") {
    return (
      <span
        style={{
          fontSize: 9,
          padding: "2px 7px",
          borderRadius: 8,
          background: ss.bgRaised,
          color: ss.textMuted,
          fontFamily: ss.fontMono,
          fontWeight: 600,
          flexShrink: 0,
        }}
      >
        SKIPPED
      </span>
    );
  }
  if (state === "running") {
    return (
      <span
        style={{
          fontSize: 9,
          padding: "2px 7px",
          borderRadius: 8,
          background: ss.badgeInfoBg,
          color: ss.badgeInfo,
          fontFamily: ss.fontMono,
          fontWeight: 600,
          flexShrink: 0,
        }}
      >
        RUNNING
      </span>
    );
  }
  if (state === "error") {
    return (
      <span
        style={{
          fontSize: 9,
          padding: "2px 7px",
          borderRadius: 8,
          background: ss.badgeErrBg,
          color: ss.badgeErr,
          fontFamily: ss.fontMono,
          fontWeight: 600,
          flexShrink: 0,
        }}
      >
        ERROR
      </span>
    );
  }
  return null;
}

// ─── Finding action buttons ───────────────────────────────────
function FindingActions({
  finding,
  meta,
  onApprove,
  onDeny,
  onRun,
}: {
  finding: AiFinding;
  meta: typeof LEVEL_META.L1;
  onApprove: (id: string) => void;
  onDeny: (id: string) => void;
  onRun: (id: string) => void;
}) {
  const { id, level, approveState } = finding;
  if (approveState === "pending") {
    if (meta.autoRun) {
      return (
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button
            onClick={() => onRun(id)}
            style={{
              flex: 1,
              padding: "7px",
              borderRadius: 6,
              background: ss.badgeOkBg,
              border: "1px solid rgba(63,185,80,.35)",
              color: ss.badgeOk,
              fontSize: 11,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
            type="button"
          >
            <svg
              aria-hidden="true"
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2.5"
              viewBox="0 0 24 24"
              width="12"
            >
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            Run Fix (L1 — Auto-Safe)
          </button>
        </div>
      );
    }
    return (
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <div
          style={{
            flex: 1,
            padding: "6px 10px",
            background: meta.bg,
            border: `1px solid ${meta.border}`,
            borderRadius: 6,
            fontSize: 10,
            color: meta.color,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <svg
            aria-hidden="true"
            fill="none"
            height="11"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="11"
          >
            <rect height="11" rx="2" width="18" x="3" y="11" />
            <path d="M7 11V7a5 5 0 0110 0v4" />
          </svg>
          {level} — Technician approval required
        </div>
        <button
          onClick={() => onApprove(id)}
          style={{
            padding: "7px 14px",
            borderRadius: 6,
            background: ss.badgeOkBg,
            border: "1px solid rgba(63,185,80,.35)",
            color: ss.badgeOk,
            fontSize: 11,
            cursor: "pointer",
            fontFamily: ss.fontUI,
            fontWeight: 600,
          }}
          type="button"
        >
          Approve
        </button>
        <button
          onClick={() => onDeny(id)}
          style={{
            padding: "7px 14px",
            borderRadius: 6,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            color: ss.textMuted,
            fontSize: 11,
            cursor: "pointer",
            fontFamily: ss.fontUI,
          }}
          type="button"
        >
          Skip
        </button>
      </div>
    );
  }
  if (approveState === "approved") {
    return (
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button
          onClick={() => onRun(id)}
          style={{
            flex: 1,
            padding: "7px",
            borderRadius: 6,
            background: ss.badgeOkBg,
            border: "1px solid rgba(63,185,80,.35)",
            color: ss.badgeOk,
            fontSize: 11,
            cursor: "pointer",
            fontFamily: ss.fontUI,
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
          type="button"
        >
          <svg
            aria-hidden="true"
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="12"
          >
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
          Run Approved Fix
        </button>
      </div>
    );
  }
  return null;
}

// ─── Finding card ─────────────────────────────────────────────
function FindingCard({
  finding,
  onApprove,
  onDeny,
  onRun,
}: {
  finding: AiFinding;
  onApprove: (id: string) => void;
  onDeny: (id: string) => void;
  onRun: (id: string) => void;
}) {
  const meta = LEVEL_META[finding.level];
  const state = finding.approveState;
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${findingBorderColor(state, meta.border)}`,
        borderRadius: 8,
        padding: 12,
        marginBottom: 10,
        opacity: state === "denied" ? 0.5 : 1,
        transition: "all .2s",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <span
          style={{
            fontSize: 9,
            padding: "2px 7px",
            borderRadius: 8,
            fontWeight: 700,
            fontFamily: ss.fontMono,
            flexShrink: 0,
            background: meta.bg,
            color: meta.color,
            border: `1px solid ${meta.border}`,
          }}
        >
          {finding.level}
        </span>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: ss.textPrimary,
              marginBottom: 3,
            }}
          >
            {finding.title}
          </div>
          <div
            style={{ fontSize: 11, color: ss.textSecondary, lineHeight: 1.5 }}
          >
            {finding.summary}
          </div>
        </div>
        <FindingStatusBadge state={state} />
      </div>

      {/* Confidence */}
      <div style={{ marginBottom: 8 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: 4,
          }}
        >
          <span style={{ fontSize: 10, color: ss.textMuted }}>Confidence</span>
          <span
            style={{
              fontSize: 10,
              color: ss.textMuted,
              fontFamily: ss.fontMono,
            }}
          >
            {meta.label}
          </span>
        </div>
        <ConfidenceBar level={finding.level} value={finding.confidence} />
      </div>

      {/* Event IDs */}
      {finding.eventIds.length > 0 && (
        <div
          style={{ display: "flex", gap: 4, marginBottom: 8, flexWrap: "wrap" }}
        >
          <span style={{ fontSize: 10, color: ss.textMuted, marginRight: 2 }}>
            Event IDs:
          </span>
          {finding.eventIds.map((id) => (
            <span
              key={id}
              style={{
                fontSize: 9,
                padding: "1px 6px",
                borderRadius: 8,
                background: ss.badgeInfoBg,
                color: ss.badgeInfo,
                fontFamily: ss.fontMono,
                fontWeight: 600,
              }}
            >
              {id}
            </span>
          ))}
        </div>
      )}

      {/* PS command toggle */}
      {finding.command && (
        <>
          <button
            onClick={() => setExpanded((p) => !p)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: 10,
              color: ss.accentBlue,
              fontFamily: ss.fontUI,
              padding: 0,
              marginBottom: expanded ? 0 : 4,
            }}
            type="button"
          >
            <svg
              aria-hidden="true"
              fill="none"
              height="10"
              stroke="currentColor"
              strokeWidth="2"
              style={{
                transform: expanded ? "rotate(90deg)" : "rotate(0)",
                transition: "transform .15s",
              }}
              viewBox="0 0 24 24"
              width="10"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
            {expanded ? "Hide" : "Show"} PowerShell Command
          </button>
          {expanded && <PsPreview cmd={finding.command} />}
        </>
      )}

      {/* Action buttons */}
      <FindingActions
        finding={finding}
        meta={meta}
        onApprove={onApprove}
        onDeny={onDeny}
        onRun={onRun}
      />

      {/* Result text on done/error */}
      {(state === "done" || state === "error") && finding.result && (
        <div
          style={{
            marginTop: 8,
            fontSize: 10,
            color: state === "done" ? ss.badgeOk : ss.badgeErr,
            fontFamily: ss.fontMono,
            padding: "4px 8px",
            background: state === "done" ? ss.badgeOkBg : ss.badgeErrBg,
            borderRadius: 4,
            userSelect: "text",
          }}
        >
          {finding.result}
        </div>
      )}
    </div>
  );
}

// ─── No API key banner ────────────────────────────────────────
function NoKeyBanner({ onNavigate }: { onNavigate: () => void }) {
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.badgeWarnBg}`,
        borderRadius: 8,
        padding: "32px 24px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 14,
        textAlign: "center",
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: "50%",
          background: ss.badgeWarnBg,
          border: "1px solid rgba(210,153,34,.3)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg
          aria-label="API key"
          fill="none"
          height="22"
          role="img"
          stroke={ss.badgeWarn}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="22"
        >
          <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 11-7.778 7.778 5.5 5.5 0 017.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
        </svg>
      </div>
      <div>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: ss.textPrimary,
            marginBottom: 6,
          }}
        >
          AI API Key Required
        </div>
        <div
          style={{
            fontSize: 12,
            color: ss.textMuted,
            maxWidth: 400,
            lineHeight: 1.7,
          }}
        >
          To use AI Diagnostics, you need to configure an OpenRouter API key. Go
          to{" "}
          <strong style={{ color: ss.accentBlue }}>Settings &rarr; AI</strong>{" "}
          to add your key.
        </div>
      </div>
      <button
        onClick={onNavigate}
        style={{
          padding: "8px 20px",
          borderRadius: 6,
          background: ss.accentBlueBg,
          border: `1px solid ${ss.accentBlueBorder}`,
          color: ss.accentBlue,
          fontSize: 12,
          cursor: "pointer",
          fontFamily: ss.fontUI,
          fontWeight: 600,
        }}
        type="button"
      >
        Go to Settings &rarr; AI
      </button>
    </div>
  );
}

// ─── Session Analysis result card ─────────────────────────────
function AnalysisCard({ result }: { result: AnalysisResult }) {
  const sev = SEVERITY_STYLE[result.severity] ?? SEVERITY_STYLE.None;
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 14,
        marginBottom: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <span
          style={{
            fontSize: 11,
            padding: "3px 10px",
            borderRadius: 10,
            fontWeight: 700,
            fontFamily: ss.fontMono,
            background: sev.bg,
            color: sev.color,
            border: `1px solid ${sev.color}33`,
          }}
        >
          {result.severity}
        </span>
        <span style={{ fontSize: 12, color: ss.textSecondary }}>
          {result.issues_found} issue{result.issues_found === 1 ? "" : "s"}{" "}
          found
        </span>
      </div>
      <div
        style={{
          fontSize: 12,
          color: ss.textPrimary,
          lineHeight: 1.6,
          marginBottom: 10,
          userSelect: "text",
        }}
      >
        {result.summary}
      </div>
      {result.recommended_fixes.length > 0 && (
        <div>
          <div
            style={{
              fontSize: 10,
              color: ss.textMuted,
              textTransform: "uppercase",
              letterSpacing: ".06em",
              marginBottom: 6,
            }}
          >
            Recommended Fixes
          </div>
          {result.recommended_fixes.map((fix) => (
            <div
              key={fix.title}
              style={{
                background: ss.bgRaised,
                borderRadius: 6,
                padding: "8px 10px",
                marginBottom: 6,
                border: `1px solid ${ss.borderSubtle}`,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: ss.textPrimary,
                  marginBottom: 3,
                }}
              >
                {fix.title}
              </div>
              <div
                style={{
                  fontSize: 10,
                  color: ss.textSecondary,
                  lineHeight: 1.5,
                  userSelect: "text",
                }}
              >
                {fix.description}
              </div>
              {fix.command && (
                <div
                  style={{
                    fontSize: 10,
                    fontFamily: ss.fontMono,
                    color: ss.badgeOk,
                    marginTop: 4,
                    userSelect: "text",
                  }}
                >
                  <span style={{ color: ss.accentBlue }}>PS&gt; </span>
                  {fix.command}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Spinner inline ───────────────────────────────────────────
function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeWidth="2.5"
      style={{ animation: "ss-spin .8s linear infinite" }}
      viewBox="0 0 24 24"
      width={size}
    >
      <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
      <polyline points="21 3 21 9 15 9" />
    </svg>
  );
}

// ─── System prompt builder (module-level to avoid closure complexity) ──────────
function buildSystemPrompt(
  pcName: string,
  env: {
    envType: string;
    online: string;
    latency: number;
    domainName: string;
    sccm: string;
  }
): string {
  const envLabel =
    env.envType === "checking"
      ? "Unknown"
      : env.envType.charAt(0).toUpperCase() + env.envType.slice(1);
  const onlineLabel = env.online === "checking" ? "Unknown" : env.online;
  return [
    "You are ShiroAI, an expert Windows IT support assistant embedded in ShiroScout.",
    "Current session context:",
    `- PC Name: ${pcName || "Unknown"}`,
    `- Environment: ${envLabel} (${onlineLabel}, latency: ${env.latency}ms)`,
    env.domainName ? `- Domain: ${env.domainName}` : "",
    `- SCCM: ${env.sccm}`,
    "",
    "Answer concisely. When you suggest PowerShell commands, format them on a new line starting with PS> ",
    "Focus on actionable IT support advice for Windows technicians.",
  ]
    .filter(Boolean)
    .join("\n");
}

// ─── Chat panel sub-component ─────────────────────────────────
interface ChatPanelProps {
  chatBusy: boolean;
  chatError: string | null;
  inputText: string;
  messages: ChatMessage[];
  messagesEndRef: RefObject<HTMLDivElement | null>;
  onInputChange: (v: string) => void;
  onSend: () => void;
  pcName: string;
}

function ChatPanel({
  messages,
  inputText,
  chatBusy,
  chatError,
  pcName,
  messagesEndRef,
  onInputChange,
  onSend,
}: ChatPanelProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: ss.textSecondary,
          marginBottom: 10,
          textTransform: "uppercase",
          letterSpacing: ".06em",
        }}
      >
        AI Chat — Ask about {pcName}
      </div>
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          display: "flex",
          flexDirection: "column",
          height: "calc(100vh - 340px)",
        }}
      >
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {messages.length === 0 && (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                textAlign: "center",
                padding: 20,
              }}
            >
              <svg
                aria-hidden="true"
                fill="none"
                height="32"
                stroke={ss.badgePurple}
                strokeWidth="1.5"
                viewBox="0 0 24 24"
                width="32"
              >
                <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
              </svg>
              <div
                style={{ fontSize: 12, color: ss.textMuted, lineHeight: 1.6 }}
              >
                Ask me anything about {pcName}.<br />
                Use{" "}
                <strong style={{ color: ss.accentBlue }}>
                  Analyze Session
                </strong>{" "}
                first for AI-driven findings.
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={`${msg.role}-${msg.ts}`}
              style={{
                maxWidth: "92%",
                alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
              }}
            >
              <div
                style={{
                  fontSize: 9,
                  color: ss.textMuted,
                  marginBottom: 3,
                  fontFamily: ss.fontMono,
                  textAlign: msg.role === "user" ? "right" : "left",
                }}
              >
                {chatRoleLabel(msg.role)} &middot; {msg.ts}
              </div>
              <div
                style={{
                  padding: "8px 11px",
                  borderRadius: 8,
                  background:
                    msg.role === "user" ? ss.accentBlueBg : ss.bgRaised,
                  border: `1px solid ${msg.role === "user" ? ss.accentBlueBorder : ss.border}`,
                  color: msg.role === "user" ? "#c9d1d9" : ss.textPrimary,
                  fontSize: 12,
                  lineHeight: 1.55,
                  userSelect: "text",
                  whiteSpace: "pre-wrap",
                }}
              >
                {msg.content}
              </div>
            </div>
          ))}

          {chatBusy && (
            <div
              style={{
                alignSelf: "flex-start",
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 12px",
                background: ss.bgRaised,
                borderRadius: 8,
                border: `1px solid ${ss.border}`,
              }}
            >
              <Spinner size={12} />
              <span style={{ fontSize: 11, color: ss.textMuted }}>
                ShiroAI is thinking…
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {chatError && (
          <div
            style={{
              padding: "6px 12px",
              background: ss.badgeErrBg,
              borderTop: "1px solid rgba(248,81,73,.2)",
              fontSize: 11,
              color: ss.badgeErr,
            }}
          >
            {chatError}
          </div>
        )}

        <div
          style={{
            display: "flex",
            gap: 8,
            padding: 10,
            borderTop: `1px solid ${ss.border}`,
          }}
        >
          <input
            disabled={chatBusy}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
            placeholder={`Ask about ${pcName}…`}
            style={{
              flex: 1,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              borderRadius: 6,
              padding: "7px 10px",
              fontSize: 12,
              color: ss.textPrimary,
              fontFamily: ss.fontUI,
              outline: "none",
            }}
            value={inputText}
          />
          <button
            disabled={chatBusy || !inputText.trim()}
            onClick={onSend}
            style={{
              padding: "0 14px",
              borderRadius: 6,
              background: ss.accentBlueBg,
              border: `1px solid ${ss.accentBlueBorder}`,
              color: ss.accentBlue,
              cursor: chatBusy || !inputText.trim() ? "not-allowed" : "pointer",
              opacity: chatBusy || !inputText.trim() ? 0.5 : 1,
              display: "flex",
              alignItems: "center",
            }}
            type="button"
          >
            <svg
              aria-label="Send message"
              fill="none"
              height="14"
              role="img"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="14"
            >
              <line x1="22" x2="11" y1="2" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

function getTimestamp(): string {
  return new Date().toLocaleTimeString("en-US", { hour12: false });
}

function chatRoleLabel(role: "user" | "assistant" | "system"): string {
  if (role === "user") {
    return "You";
  }
  if (role === "system") {
    return "System";
  }
  return "ShiroAI";
}

// ─── Main AI Diagnostics page ─────────────────────────────────
export function AiDiagnostics() {
  const { env, pcName, addLog } = useEnvironment();
  const navigate = useNavigate();

  // API key state
  const [apiKeyOk, setApiKeyOk] = useState<boolean | null>(null); // null = checking

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Findings from run/approve flow
  const [findings, setFindings] = useState<AiFinding[]>([]);

  // Session analysis
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(
    null
  );
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Check API key on mount
  useEffect(() => {
    invoke<boolean>("get_api_key_status")
      .then((ok) => setApiKeyOk(ok))
      .catch(() => setApiKeyOk(false));
  }, []);

  // Auto-scroll chat — no messages dep needed, fires on every render which is correct
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  });

  // Send chat message
  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!text || chatBusy) {
      return;
    }

    setInputText("");
    setChatError(null);
    setMessages((p) => [
      ...p,
      { role: "user", content: text, ts: getTimestamp() },
    ]);
    setChatBusy(true);
    addLog("log-ai", `[AI] Query: "${text.slice(0, 60)}"`);

    try {
      const response = await invoke<string>("ai_chat", {
        systemPrompt: buildSystemPrompt(pcName, env),
        userMessage: text,
      });
      setMessages((p) => [
        ...p,
        { role: "assistant", content: response, ts: getTimestamp() },
      ]);
    } catch (err) {
      const msg = String(err);
      setChatError(msg);
      addLog("log-err", `[AI] Chat error: ${msg}`);
    } finally {
      setChatBusy(false);
    }
  }, [inputText, chatBusy, addLog, env, pcName]);

  // Session analysis
  async function handleAnalyzeSession() {
    setAnalyzing(true);
    setAnalysisResult(null);
    setAnalysisError(null);
    addLog("log-ai", `[AI] Running session analysis on ${pcName}…`);

    try {
      const raw = await invoke<unknown>("ai_analyze_session", {
        computerName: pcName || "Unknown",
        osVersion: "",
        events: [],
      });

      // Normalize the returned value
      const parsed = raw as {
        severity?: string;
        issues_found?: number;
        summary?: string;
        recommended_fixes?: RecommendedFix[];
      };

      const result: AnalysisResult = {
        severity: (parsed.severity as Severity) ?? "None",
        issues_found: parsed.issues_found ?? 0,
        summary: parsed.summary ?? "Analysis complete.",
        recommended_fixes: parsed.recommended_fixes ?? [],
      };

      setAnalysisResult(result);
      addLog(
        "log-ok",
        `[AI] Session analysis complete — severity: ${result.severity}`
      );

      // Inject analysis into findings list
      if (result.recommended_fixes.length > 0) {
        const newFindings: AiFinding[] = result.recommended_fixes.map(
          (fix, i) => ({
            id: `analysis-${i}`,
            level: toFixLevel(fix.level),
            confidence: 85,
            title: fix.title,
            summary: fix.description,
            command: fix.command ?? "",
            eventIds: [],
            approveState: "pending",
          })
        );
        setFindings(newFindings);
      }
    } catch (err) {
      const msg = String(err);
      setAnalysisError(msg);
      addLog("log-err", `[AI] Analysis error: ${msg}`);
    } finally {
      setAnalyzing(false);
    }
  }

  // Approve / deny / run findings
  const handleApprove = useCallback(
    (id: string) => {
      setFindings((p) =>
        p.map((f) => (f.id === id ? { ...f, approveState: "approved" } : f))
      );
      const f = findings.find((f) => f.id === id);
      if (f) {
        addLog("log-warn", `[AI] ${f.level} fix approved: ${f.title}`);
      }
    },
    [findings, addLog]
  );

  const handleDeny = useCallback(
    (id: string) => {
      setFindings((p) =>
        p.map((f) => (f.id === id ? { ...f, approveState: "denied" } : f))
      );
      const f = findings.find((f) => f.id === id);
      if (f) {
        addLog("log-info", `[AI] Fix skipped: ${f.title}`);
      }
    },
    [findings, addLog]
  );

  const handleRun = useCallback(
    async (id: string) => {
      const finding = findings.find((f) => f.id === id);
      if (!finding?.command) {
        return;
      }

      setFindings((p) =>
        p.map((f) => (f.id === id ? { ...f, approveState: "running" } : f))
      );
      addLog("log-info", `[AI] Running fix: ${finding.title}`);

      try {
        const { invoke: tauriInvoke } = await import("@tauri-apps/api/core");
        const result = await tauriInvoke<{ success: boolean; stderr: string }>(
          "run_ps",
          {
            cmd: finding.command,
            target: undefined,
            timeoutSecs: 60,
          }
        );
        if (!result.success) {
          throw new Error(result.stderr?.split("\n")[0] || "Command failed");
        }

        setFindings((p) =>
          p.map((f) =>
            f.id === id
              ? { ...f, approveState: "done", result: "Completed successfully" }
              : f
          )
        );
        addLog("log-ok", `[AI] Fix completed: ${finding.title}`);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `Fix applied: ${finding.title}. Command ran successfully.`,
            ts: getTimestamp(),
          },
        ]);
      } catch (err) {
        const msg = String(err);
        setFindings((p) =>
          p.map((f) =>
            f.id === id ? { ...f, approveState: "error", result: msg } : f
          )
        );
        addLog("log-err", `[AI] Fix failed: ${msg}`);
      }
    },
    [findings, addLog]
  );

  // Stats
  const doneCount = findings.filter((f) => f.approveState === "done").length;
  const pendingCount = findings.filter(
    (f) => f.approveState === "pending"
  ).length;
  const l1Count = findings.filter((f) => f.level === "L1").length;
  const l2PlusCount = findings.filter((f) => f.level !== "L1").length;

  // ── Render ─────────────────────────────────────────────────
  return (
    <div
      style={{ fontFamily: ss.fontUI, color: ss.textPrimary, height: "100%" }}
    >
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Header */}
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
            }}
          >
            <svg
              aria-hidden="true"
              fill="none"
              height="18"
              stroke={ss.badgePurple}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="18"
            >
              <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
              <circle cx="9" cy="10" fill={ss.badgePurple} r="1" />
              <circle cx="12" cy="10" fill={ss.badgePurple} r="1" />
              <circle cx="15" cy="10" fill={ss.badgePurple} r="1" />
            </svg>
            AI Diagnostics
            <span
              style={{
                fontSize: 10,
                padding: "2px 7px",
                borderRadius: 10,
                background: ss.badgePurpleBg,
                color: ss.badgePurple,
                fontFamily: ss.fontMono,
                fontWeight: 600,
              }}
            >
              LLM
            </span>
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            AI-powered diagnostics and fix recommendations for {pcName}
          </div>
        </div>

        {/* Analyze session button */}
        <button
          disabled={analyzing || apiKeyOk === false || apiKeyOk === null}
          onClick={handleAnalyzeSession}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 16px",
            borderRadius: 6,
            background: analyzing ? ss.bgActive : ss.accentBlueBg,
            border: `1px solid ${ss.accentBlueBorder}`,
            color: ss.accentBlue,
            fontSize: 12,
            cursor: analyzing ? "wait" : "pointer",
            fontFamily: ss.fontUI,
            fontWeight: 600,
            opacity: apiKeyOk === false ? 0.4 : 1,
          }}
          type="button"
        >
          {analyzing ? (
            <Spinner size={13} />
          ) : (
            <svg
              aria-hidden="true"
              fill="none"
              height="13"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="13"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
              <path d="M11 8v6M8 11h6" />
            </svg>
          )}
          {analyzing ? "Analyzing…" : "Analyze Session"}
        </button>
      </div>

      {/* API key checking */}
      {apiKeyOk === null && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 14px",
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 7,
            marginBottom: 12,
            fontSize: 12,
            color: ss.textMuted,
          }}
        >
          <Spinner size={12} /> Checking AI configuration…
        </div>
      )}

      {/* No API key */}
      {apiKeyOk === false && (
        <div style={{ marginBottom: 12 }}>
          <NoKeyBanner onNavigate={() => navigate("/settings")} />
        </div>
      )}

      {/* API key OK — main content */}
      {apiKeyOk === true && (
        <>
          {/* Analysis result */}
          {analysisError && (
            <div
              style={{
                marginBottom: 12,
                padding: "10px 14px",
                background: ss.badgeErrBg,
                border: "1px solid rgba(248,81,73,.25)",
                borderRadius: 7,
                fontSize: 12,
                color: ss.badgeErr,
              }}
            >
              Analysis error: {analysisError}
            </div>
          )}

          {analysisResult && (
            <div style={{ marginBottom: 12 }}>
              <AnalysisCard result={analysisResult} />
            </div>
          )}

          {/* Stats strip */}
          {findings.length > 0 && (
            <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
              {[
                {
                  label: "Findings",
                  value: findings.length,
                  color: ss.badgePurple,
                  bg: ss.badgePurpleBg,
                },
                {
                  label: "L1 Safe",
                  value: l1Count,
                  color: ss.badgeOk,
                  bg: ss.badgeOkBg,
                },
                {
                  label: "L2+ Review",
                  value: l2PlusCount,
                  color: ss.badgeWarn,
                  bg: ss.badgeWarnBg,
                },
                {
                  label: "Resolved",
                  value: doneCount,
                  color: ss.ledGreen,
                  bg: ss.badgeOkBg,
                },
                {
                  label: "Pending",
                  value: pendingCount,
                  color: ss.badgeInfo,
                  bg: ss.badgeInfoBg,
                },
              ].map(({ label, value, color, bg }) => (
                <div
                  key={label}
                  style={{
                    background: ss.bgSurface,
                    border: `1px solid ${ss.border}`,
                    borderRadius: 7,
                    padding: "7px 12px",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: color,
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ fontSize: 11, color: ss.textSecondary }}>
                    {label}
                  </span>
                  <span
                    style={{
                      fontFamily: ss.fontMono,
                      fontSize: 12,
                      fontWeight: 600,
                      color,
                      background: bg,
                      padding: "0 6px",
                      borderRadius: 10,
                    }}
                  >
                    {value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Two-panel layout — findings + chat */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                findings.length > 0 ? "1fr 380px" : "0px 1fr",
              gap: 12,
            }}
          >
            {/* LEFT — Findings panel */}
            {findings.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: ss.textSecondary,
                    marginBottom: 10,
                    textTransform: "uppercase",
                    letterSpacing: ".06em",
                  }}
                >
                  Recommended Fixes — {findings.length} item
                  {findings.length === 1 ? "" : "s"}
                </div>
                <div
                  style={{
                    maxHeight: "calc(100vh - 340px)",
                    overflowY: "auto",
                    paddingRight: 4,
                  }}
                >
                  {findings.map((f) => (
                    <FindingCard
                      finding={f}
                      key={f.id}
                      onApprove={handleApprove}
                      onDeny={handleDeny}
                      onRun={handleRun}
                    />
                  ))}
                </div>

                {/* Ticket button */}
                {doneCount > 0 && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: "10px 12px",
                      background: ss.badgeOkBg,
                      border: "1px solid rgba(63,185,80,.25)",
                      borderRadius: 8,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: 11, color: ss.badgeOk }}>
                      {doneCount} fix{doneCount > 1 ? "es" : ""} applied — ready
                      to create ticket
                    </div>
                    <button
                      onClick={() =>
                        addLog(
                          "log-info",
                          "[TICKET] Creating ticket from AI fix log…"
                        )
                      }
                      style={{
                        padding: "5px 12px",
                        borderRadius: 5,
                        background: ss.badgeOkBg,
                        border: "1px solid rgba(63,185,80,.35)",
                        color: ss.badgeOk,
                        fontSize: 11,
                        cursor: "pointer",
                        fontFamily: ss.fontUI,
                        flexShrink: 0,
                      }}
                      type="button"
                    >
                      Create Ticket
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* RIGHT — Chat panel */}
            <ChatPanel
              chatBusy={chatBusy}
              chatError={chatError}
              inputText={inputText}
              messages={messages}
              messagesEndRef={messagesEndRef}
              onInputChange={setInputText}
              onSend={handleSend}
              pcName={pcName}
            />
          </div>
        </>
      )}
    </div>
  );
}

export default AiDiagnostics;
