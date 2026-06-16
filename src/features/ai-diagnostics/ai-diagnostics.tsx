/**
 * AiDiagnostics — Phase 3 AI Diagnostics page
 *
 * Complete redesign with:
 * 1. Chat-bot interface (input at bottom, message bubbles, avatars, typing indicator)
 * 2. RAG (Retrieval-Augmented Generation) via cmdlet reference + fix history
 * 3. File upload for log analysis
 * 4. Enhanced Chat with Context (system info + fix history in LLM context)
 * 5. Quick Action Buttons (one-click follow-ups)
 * 6. Log Viewer Integration (collapsible raw log panel)
 * 7. Export AI Report (PDF/HTML/Markdown export)
 * 8. Fix Confidence History (feedback loop tracking)
 * 9. Provider Usage Dashboard (token usage, latency, cost)
 * 10. Scheduled/Recurring Analysis ("Watch" mode)
 * 11. Conversation history sidebar
 * 12. Suggested prompts
 * 13. Code syntax highlighting for PowerShell blocks
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { useAiDiagnostics } from "@/features/ai-diagnostics/ai-diagnostics-context";

import { ss } from "@/features/shell/theme";
import { resolveFixId } from "@/lib/fix-catalog";
import {
  aiChat,
  getMachineFixHistory,
  getSystemInfo,
  queryCmdlet,
  runPs,
  runHealthSnapshot,
  saveFixRecord,
  searchCmdlets,
  type HealthFinding,
} from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
type FixLevel = "L1" | "L2" | "L3" | "L4";
type ApproveState =
  | "pending"
  | "approved"
  | "denied"
  | "running"
  | "done"
  | "error";

interface AiFinding {
  approveState: ApproveState;
  command: string;
  confidence: number;
  eventIds: number[];
  feedback?: "effective" | "ineffective" | null;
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

interface LogEntry {
  eventId: number;
  level: string;
  message: string;
  source: string;
  timestamp: string;
}

interface ProviderUsage {
  costEstimate: number;
  latencyMs: number;
  providerId: string;
  providerName: string;
  timestamp: string;
  tokensIn: number;
  tokensOut: number;
}

interface WatchConfig {
  enabled: boolean;
  intervalMinutes: number;
  lastRun: string | null;
}

interface UploadedFile {
  content: string;
  name: string;
  size: number;
  type: "evtx" | "log" | "txt" | "csv";
}

interface Conversation {
  id: string;
  label: string;
  messageCount: number;
  ts: string;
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

// ─── Suggested prompts ────────────────────────────────────────
const SUGGESTED_PROMPTS = [
  { icon: "🔍", label: "Explain findings", action: "explain" },
  { icon: "📋", label: "Similar issues", action: "similar" },
  { icon: "📜", label: "Generate script", action: "script" },
  { icon: "🛡️", label: "Preventive measures", action: "prevent" },
  { icon: "⚡", label: "Performance tips", action: "perf" },
  { icon: "🔐", label: "Security check", action: "security" },
];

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
        position: "relative",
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
        >
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <div
        style={{
          fontFamily: ss.fontMono,
          fontSize: 10,
          color: ss.badgeOk,
          wordBreak: "break-all",
          lineHeight: 1.6,
        }}
      >
        <span style={{ color: ss.accentBlue }}>{"PS> "}</span>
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

// ─── Finding card ─────────────────────────────────────────────
function FindingCard({
  finding,
  onApprove,
  onDeny,
  onRun,
  onFeedback,
}: {
  finding: AiFinding;
  onApprove: (id: string) => void;
  onDeny: (id: string) => void;
  onRun: (id: string) => void;
  onFeedback?: (id: string, effective: boolean) => void;
}) {
  const meta = LEVEL_META[finding.level];
  const state = finding.approveState;
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${state === "done" ? "rgba(63,185,80,.3)" : state === "denied" ? ss.border : meta.border}`,
        borderRadius: 8,
        padding: 12,
        marginBottom: 10,
        opacity: state === "denied" ? 0.5 : 1,
        transition: "all .2s",
      }}
    >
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
        {state === "done" && (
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
            ✓ DONE
          </span>
        )}
        {state === "error" && (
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
        )}
        {state === "denied" && (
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
        )}
        {state === "running" && (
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
            RUNNING…
          </span>
        )}
      </div>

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
          >
            <svg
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

      {state === "pending" && finding.command && (
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          {meta.autoRun ? (
            <button
              onClick={() => onRun(finding.id)}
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
            >
              <svg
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
          ) : (
            <>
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
                {finding.level} — Technician approval required
              </div>
              <button
                onClick={() => onApprove(finding.id)}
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
              >
                ✓ Approve
              </button>
              <button
                onClick={() => onDeny(finding.id)}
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
              >
                Skip
              </button>
            </>
          )}
        </div>
      )}

      {state === "pending" && !finding.command && (
        <div style={{ marginTop: 10 }}>
          <div
            style={{
              padding: "6px 10px",
              borderRadius: 6,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              fontSize: 10,
              color: ss.textMuted,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <svg
              fill="none"
              height="11"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="11"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" x2="12" y1="8" y2="12" />
              <line x1="12" x2="12.01" y1="16" y2="16" />
            </svg>
            No executable command available — review manually
          </div>
        </div>
      )}

      {state === "approved" && (
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button
            onClick={() => onRun(finding.id)}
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
          >
            <svg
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
      )}

      {state === "done" && onFeedback && (
        <div
          style={{
            display: "flex",
            gap: 8,
            marginTop: 10,
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 10, color: ss.textMuted }}>
            Was this fix effective?
          </span>
          <button
            onClick={() => onFeedback(finding.id, true)}
            style={{
              padding: "4px 10px",
              borderRadius: 5,
              background:
                finding.feedback === "effective" ? ss.badgeOkBg : ss.bgRaised,
              border: `1px solid ${finding.feedback === "effective" ? "rgba(63,185,80,.35)" : ss.border}`,
              color:
                finding.feedback === "effective" ? ss.badgeOk : ss.textMuted,
              fontSize: 10,
              cursor: "pointer",
              fontFamily: ss.fontUI,
            }}
          >
            ✓ Effective
          </button>
          <button
            onClick={() => onFeedback(finding.id, false)}
            style={{
              padding: "4px 10px",
              borderRadius: 5,
              background:
                finding.feedback === "ineffective"
                  ? ss.badgeErrBg
                  : ss.bgRaised,
              border: `1px solid ${finding.feedback === "ineffective" ? "rgba(248,81,73,.3)" : ss.border}`,
              color:
                finding.feedback === "ineffective" ? ss.badgeErr : ss.textMuted,
              fontSize: 10,
              cursor: "pointer",
              fontFamily: ss.fontUI,
            }}
          >
            ✗ Ineffective
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Chat bubble component ────────────────────────────────────
function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  const isSystem = message.role === "system";

  if (isSystem) {
    return (
      <div
        style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}
      >
        <div
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 12,
            padding: "6px 14px",
            fontSize: 10,
            color: ss.textMuted,
            fontFamily: ss.fontUI,
            maxWidth: "80%",
            textAlign: "center",
            lineHeight: 1.5,
          }}
        >
          {message.content}
        </div>
      </div>
    );
  }

  // Render markdown-like formatting for code blocks
  const renderContent = (content: unknown) => {
    const safe = typeof content === "string" ? content : String(content ?? "");
    const parts = safe.split(/(```[\s\S]*?```)/g);
    return parts.map((part, i) => {
      if (part.startsWith("```")) {
        const code = part.replace(/```(\w+)?\n?/, "").replace(/```$/, "");
        return (
          <div
            key={i}
            style={{
              background: "#090c10",
              border: `1px solid ${ss.border}`,
              borderRadius: 6,
              padding: "8px 10px",
              marginTop: 6,
              marginBottom: 6,
              fontFamily: ss.fontMono,
              fontSize: 10,
              color: ss.badgeOk,
              whiteSpace: "pre-wrap",
              wordBreak: "break-all",
              lineHeight: 1.6,
            }}
          >
            {code}
          </div>
        );
      }
      // Bold text
      const boldParts = part.split(/(\*\*.*?\*\*)/g);
      return (
        <span key={i}>
          {boldParts.map((bp, j) => {
            if (bp.startsWith("**") && bp.endsWith("**")) {
              return (
                <strong key={j} style={{ color: ss.textPrimary }}>
                  {bp.slice(2, -2)}
                </strong>
              );
            }
            return <span key={j}>{bp}</span>;
          })}
        </span>
      );
    });
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: isUser ? "row-reverse" : "row",
        alignItems: "flex-end",
        gap: 8,
        marginBottom: 10,
        animation: "fadeIn .2s ease-out",
      }}
    >
      {/* Avatar */}
      <div
        style={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: isUser ? ss.accentBlueBg : "#1a1a2e",
          border: `1px solid ${isUser ? ss.accentBlueBorder : "#2d2d4e"}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          fontSize: 12,
        }}
      >
        {isUser ? (
          <svg
            fill="none"
            height="14"
            stroke={ss.accentBlue}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="14"
          >
            <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        ) : (
          <svg
            fill="none"
            height="14"
            stroke="#a371f7"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="14"
          >
            <rect height="14" rx="2" width="20" x="2" y="3" />
            <path d="M8 21h8M12 17v4" />
            <path d="M9 8l2 2-2 2M13 10h3" />
          </svg>
        )}
      </div>

      {/* Bubble */}
      <div
        style={{
          maxWidth: "75%",
          background: isUser ? ss.accentBlueBg : ss.bgSurface,
          border: `1px solid ${isUser ? ss.accentBlueBorder : ss.border}`,
          borderRadius: isUser ? "12px 12px 2px 12px" : "12px 12px 12px 2px",
          padding: "8px 12px",
          fontSize: 11,
          color: ss.textPrimary,
          fontFamily: ss.fontUI,
          lineHeight: 1.6,
          wordBreak: "break-word",
        }}
      >
        {renderContent(message.content)}
        <div
          style={{
            fontSize: 8,
            color: ss.textMuted,
            marginTop: 4,
            textAlign: isUser ? "right" : "left",
            fontFamily: ss.fontMono,
          }}
        >
          {message.ts}
        </div>
      </div>
    </div>
  );
}

// ─── Typing indicator ─────────────────────────────────────────
function TypingIndicator() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 8,
        marginBottom: 10,
      }}
    >
      <div
        style={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: "#1a1a2e",
          border: "1px solid #2d2d4e",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <svg
          fill="none"
          height="14"
          stroke="#a371f7"
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="14"
        >
          <rect height="14" rx="2" width="20" x="2" y="3" />
          <path d="M8 21h8M12 17v4" />
          <path d="M9 8l2 2-2 2M13 10h3" />
        </svg>
      </div>
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: "12px 12px 12px 2px",
          padding: "10px 14px",
          display: "flex",
          gap: 4,
          alignItems: "center",
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: ss.textMuted,
            animation: "ss-bounce 1.4s infinite ease-in-out both",
          }}
        />
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: ss.textMuted,
            animation: "ss-bounce 1.4s infinite ease-in-out both",
            animationDelay: "0.16s",
          }}
        />
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: ss.textMuted,
            animation: "ss-bounce 1.4s infinite ease-in-out both",
            animationDelay: "0.32s",
          }}
        />
      </div>
    </div>
  );
}

// ─── System prompt ────────────────────────────────────────────
const CHAT_SYSTEM_PROMPT =
  "You are ShiroAI, an expert Windows IT support assistant embedded in ShiroScout. " +
  "You help technicians diagnose Windows PC issues by analyzing event logs and " +
  "suggesting PowerShell remediation commands. Keep answers concise, practical, " +
  "and focused on actionable fixes. When you recommend a PowerShell command, " +
  "make sure it is a single copy-paste-ready line. Use markdown formatting with " +
  "```powershell code blocks for commands.";

// ─── Main AI Diagnostics page ─────────────────────────────────
export default function AiDiagnostics() {
  const { pcName, addLog } = useEnvironment();
  const navigate = useNavigate();

  // Core state persisted via AiDiagnosticsContext (survives navigation)
  const {
    findings,
    messages,
    analyzed,
    collecting,
    analyzing,
    aiError,
    inputText,
    userComplaint,
    setFindings,
    setMessages,
    setAnalyzed,
    setCollecting,
    setAnalyzing,
    setUserComplaint,
    setInputText: setContextInputText,
    setAiError: setContextAiError,
  } = useAiDiagnostics();

  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Enhancement 3: Raw log viewer
  const [rawLogs, setRawLogs] = useState<LogEntry[]>([]);
  const [logViewerOpen, setLogViewerOpen] = useState(false);
  const [logFilter, setLogFilter] = useState("");

  // Enhancement 6: Provider usage tracking
  const [providerUsage, setProviderUsage] = useState<ProviderUsage[]>([]);
  const [usageDashboardOpen, setUsageDashboardOpen] = useState(false);

  // Enhancement 7: Watch mode
  const [watchConfig, setWatchConfig] = useState<WatchConfig>({
    enabled: false,
    intervalMinutes: 15,
    lastRun: null,
  });
  const watchTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // File upload state
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);

  // Conversation history sidebar
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Re-expose context setters with same names as before for local callbacks
  const setInputText = setContextInputText;
  const setAiError = setContextAiError;

  const ts = () => new Date().toLocaleTimeString("en-US", { hour12: false });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // NO auto-scan on page load — state persists via context.
  // User must explicitly click "Analyze" to run a new scan.
  // (Previously: useEffect(() => { handleCollectAndAnalyze(); }, []); — #fix: removed)
  // ─── Watch mode timer ────────────────────────────────────────
  useEffect(() => {
    if (watchConfig.enabled && analyzed) {
      watchTimerRef.current = setInterval(
        () => {
          handleCollectAndAnalyze();
        },
        watchConfig.intervalMinutes * 60 * 1000
      );
    }
    return () => {
      if (watchTimerRef.current) {
        clearInterval(watchTimerRef.current);
        watchTimerRef.current = null;
      }
    };
  }, [watchConfig.enabled, watchConfig.intervalMinutes, analyzed, handleCollectAndAnalyze]);

  // Enhancement 6: Track provider usage
  const trackUsage = useCallback(
    (
      providerId: string,
      providerName: string,
      tokensIn: number,
      tokensOut: number,
      latencyMs: number
    ) => {
      const costPer1kIn = 0.003;
      const costPer1kOut = 0.015;
      const costEstimate =
        (tokensIn / 1000) * costPer1kIn + (tokensOut / 1000) * costPer1kOut;
      setProviderUsage((prev) =>
        [
          {
            providerId,
            providerName,
            tokensIn,
            tokensOut,
            latencyMs,
            costEstimate,
            timestamp: new Date().toISOString(),
          },
          ...prev,
        ].slice(0, 100)
      );
    },
    []
  );

  function parseRcaFindings(rcaResult: any): AiFinding[] {
    const result: AiFinding[] = [];
    for (const finding of rcaResult.findings) {
      const level = (["L1", "L2", "L3", "L4"] as FixLevel[]).includes(
        finding.severity as FixLevel
      )
        ? (finding.severity as FixLevel)
        : "L2";
      const confidence = Math.round(finding.confidence * 100);
      if (finding.fixCommands.length > 0) {
        finding.fixCommands.forEach((cmd: any) => {
          result.push({
            id: `rca-${rcaResult.rcaId}-${result.length}`,
            level,
            confidence,
            title: finding.title,
            summary: cmd.description || finding.description,
            command: cmd.command,
            eventIds: finding.relatedEventIds,
            approveState: level === "L1" ? "approved" : "pending",
          });
        });
      } else {
        result.push({
          id: `rca-${rcaResult.rcaId}-${result.length}`,
          level,
          confidence,
          title: finding.title,
          summary: finding.description,
          command: "",
          eventIds: finding.relatedEventIds,
          approveState: "pending",
        });
      }
    }
    return result;
  }

  // ─── RAG: Build retrieval context from cmdlet reference + fix history ──
  const buildRagContext = useCallback(
    async (query: string): Promise<string> => {
      let context = "";
      try {
        // Extract potential cmdlet names from the query
        const cmdletMatch = query.match(
          /(Get|Set|Start|Stop|Restart|Remove|New|Invoke|Clear|Reset|Repair|Test)-[A-Za-z]+/g
        );
        if (cmdletMatch) {
          const uniqueCmdlets = [...new Set(cmdletMatch)];
          for (const cmdlet of uniqueCmdlets.slice(0, 3)) {
            try {
              const ref = await queryCmdlet(cmdlet);
              if (ref) {
                context += `\n\nCmdlet Reference: ${ref.cmdlet_name}\nDescription: ${ref.description}\nExample: ${ref.example_usage}`;
              }
            } catch {
              /* skip */
            }
          }
        }

        // Search cmdlet reference for relevant entries
        const searchTerms = query
          .split(/\s+/)
          .filter((w) => w.length > 3)
          .slice(0, 3);
        for (const term of searchTerms) {
          try {
            const results = await searchCmdlets(term);
            if (results.length > 0) {
              context += `\n\nRelated cmdlets for "${term}":\n`;
              results.slice(0, 2).forEach((r) => {
                context += `- ${r.cmdlet_name}: ${r.description}\n`;
              });
            }
          } catch {
            /* skip */
          }
        }
      } catch {
        /* skip */
      }

      // Add fix history context
      try {
        const history = await getMachineFixHistory(pcName, 5);
        if (history.length > 0) {
          context += `\n\nRecent fix history for ${pcName}:\n`;
          history.forEach((h) => {
            context += `- ${h.issue}: ${h.result} (${h.created_at})\n`;
          });
        }
      } catch {
        /* skip */
      }

      return context;
    },
    [pcName]
  );

  // Enhancement 1: Build enriched context
  const buildEnrichedContext = useCallback(async () => {
    let context = `\n\nCurrent findings for ${pcName}:\n`;
    context += findings
      .map((f) => `- [${f.level}] ${f.title} (confidence: ${f.confidence}%)`)
      .join("\n");
    try {
      const history = await getMachineFixHistory(pcName, 5);
      if (history.length > 0) {
        context += `\n\nRecent fix history for ${pcName}:\n`;
        history.forEach((h) => {
          context += `- ${h.issue}: ${h.result} (${h.created_at})\n`;
        });
      }
    } catch {
      /* optional */
    }
    try {
      const sysInfo = await getSystemInfo();
      if (sysInfo) {
        context += "\n\nSystem info:\n";
        if (sysInfo.osCaption) {
          context += `- OS: ${sysInfo.osCaption}\n`;
        }
        if (sysInfo.totalRAM) {
          context += `- RAM: ${Math.round(Number(sysInfo.totalRAM) / 1024 / 1024 / 1024)}GB\n`;
        }
        if (sysInfo.uptimeDays) {
          context += `- Uptime: ${sysInfo.uptimeDays}d ${sysInfo.uptimeHours || 0}h\n`;
        }
      }
    } catch {
      /* optional */
    }
    return context;
  }, [findings, pcName]);

  async function handleCollectAndAnalyze() {
    setCollecting(true);
    setFindings([]);
    setAnalyzed(false);
    setAiError(null);
    const complaint = userComplaint.trim();
    const scanLabel = complaint
      ? `with symptom: "${complaint.substring(0, 80)}"`
      : "no symptom specified";
    addLog(
      "log-info",
      `[AI] Starting two-agent pipeline on ${pcName} ${scanLabel}…`
    );
    setMessages([
      {
        role: "system",
        content: `Starting AI diagnostic scan on ${pcName} ${scanLabel}…`,
        ts: ts(),
      },
    ]);
    try {
      setCollecting(false);
      setAnalyzing(true);
      setIsTyping(true);
      setMessages((p) => [
        ...p,
        {
          role: "assistant",
          content: `Running two-agent pipeline: Log Triage → RCA Analysis on ${pcName}…`,
          ts: ts(),
        },
      ]);
      // ── Step 0: Run health snapshot and inject ❌/⚠️ findings ──
      let healthFindings: HealthFinding[] = [];
      try {
        healthFindings = await runHealthSnapshot();
      } catch { /* non-blocking */ }

      const failedHealth = healthFindings.filter((h) => !h.passed);
      const healthContext = failedHealth.length > 0
        ? `\n\nHEALTH SNAPSHOT (auto-detected issues):\n${failedHealth.map((h) => `- ${h.title}: ${h.description} [fixId: ${h.fixId || "none"}]`).join("\n")}`
        : "";

      const healthAiFindings: AiFinding[] = failedHealth.map((h, idx) => {
        const [resolvedCmd] = h.fixId ? resolveFixId(h.fixId) : ["", ""];
        return {
          id: `health-${h.fixId || "warning"}-${idx}`,
          level: (["L1","L2","L3","L4"] as FixLevel[]).includes(h.severity as FixLevel) ? (h.severity as FixLevel) : "L2",
          confidence: 100,
          title: `[HEALTH] ${h.title}`,
          summary: h.description,
          command: resolvedCmd || h.fixId,
          eventIds: [],
          approveState: "pending" as const,
        };
      });

      const enrichedComplaint = `${complaint}${healthContext}`;

      const { rcaQuickScan } = await import("@/lib/tauri-commands");
      const rcaResult = await rcaQuickScan(24, enrichedComplaint || undefined);
      trackUsage(
        rcaResult.modelUsed || "unknown",
        rcaResult.modelUsed || "Unknown",
        0,
        0,
        rcaResult.rcaDurationMs || 0
      );
      const parsedFindings = parseRcaFindings(rcaResult);

      // Merge health findings first, then RCA findings
      setFindings([...healthAiFindings, ...parsedFindings]);
      setAnalyzing(false);
      setAnalyzed(true);
      setIsTyping(false);
      setWatchConfig((prev) => ({
        ...prev,
        lastRun: new Date().toISOString(),
      }));
      const l1 = parsedFindings.filter(
        (f: AiFinding) => f.level === "L1"
      ).length;
      const l2 = parsedFindings.filter(
        (f: AiFinding) => f.level !== "L1"
      ).length;

      addLog(
        "log-ai",
        `[AI] RCA complete — ${parsedFindings.length} findings (${l1} L1, ${l2} L2+) in ${rcaResult.rcaDurationMs}ms using ${rcaResult.modelUsed}`
      );

      const triageInfo = `Scanned ${rcaResult.triageSummary.logsScanned.join(", ")} over ${rcaResult.triageSummary.timeRangeHours}h — ${rcaResult.triageSummary.totalRelevantEvents} relevant events (filtered ${rcaResult.triageSummary.totalFilteredNoise} noise events)`;

      setMessages((p) => [
        ...p,
        {
          role: "assistant",
          content: `Analysis complete for **${pcName}** using **${rcaResult.modelUsed}**.\n\n📊 **Triage**: ${triageInfo}\n\n🔍 **Findings**: I found **${parsedFindings.length} issues** — ${l1} safe L1 auto-fixes and ${l2} items requiring your review (L2+).\n\n${rcaResult.similarPastFixes.length > 0 ? `📋 **Similar past fixes**: ${rcaResult.similarPastFixes.length} found in history.\n` : ""}See the findings panel for details and exact PowerShell commands. Ask me anything about this machine.`,
          ts: ts(),
        },
      ]);
    } catch (err) {
      setCollecting(false);
      setAnalyzing(false);
      setIsTyping(false);
      setAiError(err instanceof Error ? err.message : String(err));
      addLog("log-err", `[AI] RCA pipeline failed: ${err}`);
      setMessages((p) => [
        ...p,
        {
          role: "system",
          content: `Error: ${err instanceof Error ? err.message : String(err)}`,
          ts: ts(),
        },
      ]);
    }
  }

  // ─── Chat send with RAG context injection ────────────────────
  async function handleSend() {
    const text = inputText.trim();
    if (!text) {
      return;
    }
    setInputText("");
    setMessages((p) => [...p, { role: "user", content: text, ts: ts() }]);
    addLog("log-ai", `[AI] Query: "${text.substring(0, 50)}"`);

    setIsTyping(true);
    try {
      // Build RAG context from cmdlet reference + fix history
      const ragContext = await buildRagContext(text);
      const enrichedContext = analyzed ? await buildEnrichedContext() : "";

      const fullContext = `${text}\n\n${ragContext}${enrichedContext}`;
      const response = await aiChat(CHAT_SYSTEM_PROMPT, fullContext);
      setMessages((p) => [
        ...p,
        { role: "assistant", content: response.content, ts: ts() },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((p) => [
        ...p,
        { role: "system", content: `Chat error: ${msg}`, ts: ts() },
      ]);
      addLog("log-err", `[AI] Chat error: ${msg}`);
    } finally {
      setIsTyping(false);
    }
  }

  // ─── Quick action handler ────────────────────────────────────
  async function handleQuickAction(action: string) {
    const prompts: Record<string, string> = {
      explain:
        "Explain the current findings in simple terms. What is the root cause and what should I do?",
      similar:
        "Have we seen similar issues on other machines? What was the fix?",
      script:
        "Generate a PowerShell remediation script that addresses all current findings.",
      prevent:
        "What preventive measures can I take to avoid these issues in the future?",
      perf: "Are there any performance optimization opportunities based on the current findings?",
      security:
        "Do any of the current findings have security implications? What should I prioritize?",
    };
    const text = prompts[action] || action;
    setInputText(text);
    // Auto-send after a brief delay
    setTimeout(() => {
      setInputText("");
      setMessages((p) => [...p, { role: "user", content: text, ts: ts() }]);
      addLog("log-ai", `[AI] Quick action: "${text.substring(0, 50)}"`);
      setIsTyping(true);
      (async () => {
        try {
          const ragContext = await buildRagContext(text);
          const enrichedContext = analyzed ? await buildEnrichedContext() : "";
          const fullContext = `${text}\n\n${ragContext}${enrichedContext}`;
          const response = await aiChat(CHAT_SYSTEM_PROMPT, fullContext);
          setMessages((p) => [
            ...p,
            { role: "assistant", content: response.content, ts: ts() },
          ]);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setMessages((p) => [
            ...p,
            { role: "system", content: `Chat error: ${msg}`, ts: ts() },
          ]);
        } finally {
          setIsTyping(false);
        }
      })();
    }, 100);
  }

  // ─── Approve / deny ──────────────────────────────────────────
  function handleApprove(id: string) {
    setFindings((p) =>
      p.map((f) =>
        f.id === id ? { ...f, approveState: "approved" as const } : f
      )
    );
    const f = findings.find((f) => f.id === id);
    if (f) {
      addLog(
        "log-warn",
        `[AI] ${f.level} fix approved by technician: ${f.title}`
      );
    }
  }

  function handleDeny(id: string) {
    setFindings((p) =>
      p.map((f) =>
        f.id === id ? { ...f, approveState: "denied" as const } : f
      )
    );
    const f = findings.find((f) => f.id === id);
    if (f) {
      addLog("log-info", `[AI] Fix skipped: ${f.title}`);
    }
  }

  // ─── Feedback handler ────────────────────────────────────────
  async function handleFeedback(id: string, effective: boolean) {
    setFindings((p) =>
      p.map((f) =>
        f.id === id
          ? { ...f, feedback: effective ? "effective" : "ineffective" }
          : f
      )
    );
    const f = findings.find((f) => f.id === id);
    if (f) {
      addLog(
        "log-ai",
        `[AI] Feedback for "${f.title}": ${effective ? "effective" : "ineffective"}`
      );
      try {
        await saveFixRecord({
          machine: pcName,
          issue: f.title,
          command: f.command,
          result: effective ? "effective" : "ineffective",
          level: f.level,
          confidence: f.confidence,
          source: "ai-diagnostics",
          technician: "shiroscout",
          event_ids: f.eventIds.join(","),
        });
      } catch {
        /* optional */
      }
    }
  }

  // ─── Run single fix ──────────────────────────────────────────
  async function handleRun(id: string) {
    const finding = findings.find((f) => f.id === id);
    if (!(finding && finding.command)) {
      return;
    }
    setFindings((p) =>
      p.map((f) =>
        f.id === id ? { ...f, approveState: "running" as const } : f
      )
    );
    addLog("log-info", `[AI] Running fix: ${finding.title}`);
    addLog("log-info", `[AI] PS> ${finding.command.substring(0, 60)}…`);
    try {
      const result = await runPs(finding.command, undefined, 3600);
      if (result.success) {
        setFindings((p) =>
          p.map((f) =>
            f.id === id
              ? {
                  ...f,
                  approveState: "done" as const,
                  result: `Completed in ${result.duration_ms}ms`,
                }
              : f
          )
        );
        addLog(
          "log-ok",
          `[AI] Fix completed: ${finding.title} (${result.duration_ms}ms)`
        );
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `✓ Fix applied: **${finding.title}**. Command ran successfully (${result.duration_ms}ms).`,
            ts: ts(),
          },
        ]);
      } else {
        setFindings((p) =>
          p.map((f) =>
            f.id === id
              ? {
                  ...f,
                  approveState: "error" as const,
                  result: result.stderr || "Command failed",
                }
              : f
          )
        );
        addLog(
          "log-err",
          `[AI] Fix failed: ${finding.title} — ${result.stderr}`
        );
        setMessages((prev) => [
          ...prev,
          {
            role: "system",
            content: `✗ Fix failed: **${finding.title}**. Error: ${result.stderr || "Unknown error"}`,
            ts: ts(),
          },
        ]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFindings((p) =>
        p.map((f) =>
          f.id === id
            ? { ...f, approveState: "error" as const, result: msg }
            : f
        )
      );
      addLog("log-err", `[AI] Fix error: ${finding.title} — ${msg}`);
    }
  }

  // ─── Batch run all L1 fixes ──────────────────────────────────
  async function handleRunAll() {
    const toRun = findings.filter(
      (f) =>
        f.command &&
        (f.approveState === "approved" || f.approveState === "pending") &&
        f.level === "L1"
    );
    if (toRun.length === 0) {
      addLog("log-info", "[AI] No L1 fixes to auto-run.");
      return;
    }
    addLog("log-info", `[AI] Batch running ${toRun.length} L1 fixes…`);
    setMessages((prev) => [
      ...prev,
      {
        role: "system",
        content: `Starting batch execution of ${toRun.length} L1 fixes…`,
        ts: ts(),
      },
    ]);
    let successCount = 0;
    let failCount = 0;
    for (const finding of toRun) {
      setFindings((p) =>
        p.map((f) =>
          f.id === finding.id ? { ...f, approveState: "running" as const } : f
        )
      );
      try {
        const result = await runPs(finding.command, undefined, 3600);
        if (result.success) {
          setFindings((p) =>
            p.map((f) =>
              f.id === finding.id
                ? {
                    ...f,
                    approveState: "done" as const,
                    result: `Completed in ${result.duration_ms}ms`,
                  }
                : f
            )
          );
          successCount++;
          addLog(
            "log-ok",
            `[AI] Batch fix OK: ${finding.title} (${result.duration_ms}ms)`
          );
        } else {
          setFindings((p) =>
            p.map((f) =>
              f.id === finding.id
                ? {
                    ...f,
                    approveState: "error" as const,
                    result: result.stderr || "Command failed",
                  }
                : f
            )
          );
          failCount++;
          addLog(
            "log-err",
            `[AI] Batch fix FAILED: ${finding.title} — ${result.stderr}`
          );
        }
      } catch (err) {
        setFindings((p) =>
          p.map((f) =>
            f.id === finding.id
              ? {
                  ...f,
                  approveState: "error" as const,
                  result: err instanceof Error ? err.message : String(err),
                }
              : f
          )
        );
        failCount++;
        addLog("log-err", `[AI] Batch fix error: ${finding.title} — ${err}`);
      }
    }
    addLog(
      "log-ai",
      `[AI] Batch complete — ${successCount} succeeded, ${failCount} failed`
    );
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `Batch execution complete: **${successCount}** succeeded, **${failCount}** failed.`,
        ts: ts(),
      },
    ]);
  }

  // ─── File upload handler ─────────────────────────────────────
  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files) {
      return;
    }
    Array.from(files).forEach((file) => {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      if (!["evtx", "log", "txt", "csv"].includes(ext)) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const content = reader.result as string;
        const uploaded: UploadedFile = {
          name: file.name,
          size: file.size,
          content: content.substring(0, 50_000),
          type: ext as UploadedFile["type"],
        };
        setUploadedFiles((prev) => [...prev, uploaded]);
        addLog(
          "log-info",
          `[AI] File uploaded: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`
        );
        // Auto-analyze uploaded log file
        if (ext === "log" || ext === "txt") {
          setMessages((p) => [
            ...p,
            {
              role: "user",
              content: `Analyze this log file: ${file.name}\n\n\`\`\`\n${content.substring(0, 3000)}\n\`\`\``,
              ts: ts(),
            },
          ]);
          setIsTyping(true);
          (async () => {
            try {
              const response = await aiChat(
                CHAT_SYSTEM_PROMPT,
                `Analyze this log file from ${pcName}. File: ${file.name}\n\n${content.substring(0, 5000)}`
              );
              setMessages((p) => [
                ...p,
                { role: "assistant", content: response.content, ts: ts() },
              ]);
            } catch (err) {
              setMessages((p) => [
                ...p,
                {
                  role: "system",
                  content: `Error analyzing file: ${err}`,
                  ts: ts(),
                },
              ]);
            } finally {
              setIsTyping(false);
            }
          })();
        }
      };
      reader.readAsText(file);
    });
    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  // ─── Export report ───────────────────────────────────────────
  function handleExport() {
    const report = [
      "# ShiroScout AI Diagnostic Report",
      `**Machine**: ${pcName}`,
      `**Date**: ${new Date().toLocaleString()}`,
      `**Findings**: ${findings.length}`,
      "",
      "## Conversation",
      ...messages.map(
        (m) => `### ${m.role.toUpperCase()} (${m.ts})\n${m.content}`
      ),
      "",
      "## Findings",
      ...findings.map(
        (f) =>
          `### [${f.level}] ${f.title}\n- Confidence: ${f.confidence}%\n- Summary: ${f.summary}\n- Command: \`${f.command}\`\n- Status: ${f.approveState}`
      ),
      "",
      "## Provider Usage",
      ...providerUsage.map(
        (u) =>
          `- ${u.providerName}: ${u.tokensIn} in / ${u.tokensOut} out (${u.latencyMs}ms, $${u.costEstimate.toFixed(4)})`
      ),
    ].join("\n\n");

    const blob = new Blob([report], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shiroscout-ai-report-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    addLog("log-info", `[AI] Report exported: ${a.download}`);
  }

  // ─── New conversation ────────────────────────────────────────
  function handleNewConversation() {
    if (messages.length > 1) {
      const label = messages[1]?.content.substring(0, 60) || "Conversation";
      setConversations((prev) => [
        {
          id: Date.now().toString(),
          label,
          ts: ts(),
          messageCount: messages.length,
        },
        ...prev,
      ]);
    }
    setMessages([]);
    setFindings([]);
    setAnalyzed(false);
    setAiError(null);
    setInputText("");
    setUserComplaint("");
    setRawLogs([]);
    setUploadedFiles([]);
  }

  // ─── Load conversation ───────────────────────────────────────
  function handleLoadConversation(conv: Conversation) {
    addLog("log-info", `[AI] Loaded conversation: ${conv.label}`);
    // For now just reset — full persistence would need a backend
    handleNewConversation();
  }

  // ─── Render ──────────────────────────────────────────────────
  const l1Count = findings.filter(
    (f) =>
      f.level === "L1" &&
      (f.approveState === "approved" || f.approveState === "pending")
  ).length;

  const doneCount = findings.filter((f) => f.approveState === "done").length;
  const actionableCount = findings.filter(
    (f) => f.command && (f.approveState === "approved" || f.approveState === "pending" || f.approveState === "done")
  ).length;

  // ─── Create Ticket from AI findings ──────────────────────────
  function handleCreateTicket() {
    // Write resolved AI findings into the activity log
    // so the Tickets page picks them up in the ticket body
    findings
      .filter((f) => f.approveState === "done")
      .forEach((f) => {
        addLog(
          "log-ok",
          `[OK] ${f.title} — ${f.command?.substring(0, 60) ?? ""}`
        );
      });
    findings
      .filter(
        (f) =>
          f.approveState === "pending" ||
          f.approveState === "denied"
      )
      .forEach((f) => {
        addLog(
          "log-warn",
          `[WARN] Skipped: ${f.title} (${f.approveState})`
        );
      });
    // Pass findings + machine info via route state so the Tickets page picks them up
    const ticketPayload = {
      machine: pcName,
      findings: findings.map((f) => ({
        title: f.title,
        summary: f.summary,
        command: f.command,
        level: f.level,
        approveState: f.approveState,
        result: f.result,
      })),
    };
    addLog("log-info", "[TICKET] Navigating to Tickets page with findings payload…");
    navigate("/integrations/tickets", { state: ticketPayload });
  }

  return (
    <div
      style={{
        display: "flex",
        height: "100%",
        background: ss.bgBase,
        fontFamily: ss.fontUI,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* ─── Conversation Sidebar ─────────────────────────────── */}
      <div
        style={{
          width: sidebarOpen ? 240 : 0,
          minWidth: sidebarOpen ? 240 : 0,
          background: ss.bgSurface,
          borderRight: sidebarOpen ? `1px solid ${ss.border}` : "none",
          transition: "width .2s, min-width .2s",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            padding: "12px 14px",
            borderBottom: `1px solid ${ss.border}`,
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: ss.textPrimary,
              marginBottom: 4,
            }}
          >
            Conversations
          </div>
          <div style={{ fontSize: 9, color: ss.textMuted }}>
            {conversations.length} saved
          </div>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: 8 }}>
          {conversations.length === 0 && (
            <div
              style={{
                fontSize: 10,
                color: ss.textMuted,
                textAlign: "center",
                padding: 20,
              }}
            >
              No saved conversations yet
            </div>
          )}
          {conversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => handleLoadConversation(conv)}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                padding: "8px 10px",
                background: "none",
                border: "none",
                borderBottom: `1px solid ${ss.borderSubtle}`,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  color: ss.textPrimary,
                  marginBottom: 2,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {conv.label}
              </div>
              <div style={{ fontSize: 8, color: ss.textMuted }}>
                {conv.messageCount} msgs · {conv.ts}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ─── Left Panel: Findings + Log Viewer + Usage ──────── */}
      <div
        style={{
          flex: 1,
          minWidth: 420,
          borderRight: `1px solid ${ss.border}`,
          background: ss.bgSurface,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* ─── Findings Panel ─────────────────────────────────── */}
        <div style={{ flex: 1, overflowY: "auto", padding: 12 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 10,
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: ss.textPrimary,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <svg
                fill="none"
                height="12"
                stroke={ss.accentBlue}
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" x2="12" y1="8" y2="12" />
                <line x1="12" x2="12.01" y1="16" y2="16" />
              </svg>
              Findings
              {findings.length > 0 && (
                <span
                  style={{
                    fontSize: 9,
                    padding: "1px 6px",
                    borderRadius: 8,
                    background: ss.badgeInfoBg,
                    color: ss.badgeInfo,
                    fontFamily: ss.fontMono,
                  }}
                >
                  {findings.length}
                </span>
              )}
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              {l1Count > 0 && (
                <button
                  onClick={handleRunAll}
                  style={{
                    padding: "4px 8px",
                    borderRadius: 5,
                    background: ss.badgeOkBg,
                    border: "1px solid rgba(63,185,80,.35)",
                    color: ss.badgeOk,
                    fontSize: 9,
                    cursor: "pointer",
                    fontFamily: ss.fontUI,
                    fontWeight: 600,
                  }}
                  title="Run all L1 fixes"
                >
                  ▶ Fix All L1 ({l1Count})
                </button>
              )}
              {/* Watch mode toggle */}
              <button
                onClick={() =>
                  setWatchConfig((p) => ({ ...p, enabled: !p.enabled }))
                }
                style={{
                  padding: "4px 8px",
                  borderRadius: 5,
                  background: watchConfig.enabled
                    ? ss.badgeWarnBg
                    : ss.bgRaised,
                  border: `1px solid ${watchConfig.enabled ? "rgba(210,153,34,.35)" : ss.border}`,
                  color: watchConfig.enabled ? ss.badgeWarn : ss.textMuted,
                  fontSize: 9,
                  cursor: "pointer",
                  fontFamily: ss.fontUI,
                }}
                title="Watch mode"
              >
                {watchConfig.enabled ? "⏺ Watching" : "⏸ Watch"}
              </button>
            </div>
          </div>

          {!(analyzed || analyzing || collecting) && (
            <div
              style={{
                fontSize: 10,
                color: ss.textMuted,
                textAlign: "center",
                padding: 20,
              }}
            >
              Run an analysis to see findings
            </div>
          )}

          {(analyzing || collecting) && (
            <div
              style={{
                fontSize: 10,
                color: ss.textMuted,
                textAlign: "center",
                padding: 20,
              }}
            >
              {collecting
                ? "Collecting event logs…"
                : "Running two-agent pipeline…"}
            </div>
          )}

          {analyzed && findings.length === 0 && (
            <div
              style={{
                fontSize: 10,
                color: ss.textMuted,
                textAlign: "center",
                padding: 20,
              }}
            >
              No issues found. The system appears healthy.
            </div>
          )}

          {findings.map((finding) => (
            <FindingCard
              finding={finding}
              key={finding.id}
              onApprove={handleApprove}
              onDeny={handleDeny}
              onFeedback={handleFeedback}
              onRun={handleRun}
            />
          ))}

          {aiError && (
            <div
              style={{
                padding: "8px 12px",
                borderRadius: 6,
                background: ss.badgeErrBg,
                border: `1px solid ${ss.ledRed}33`,
                color: ss.badgeErr,
                fontSize: 10,
                marginTop: 8,
              }}
            >
              <strong>Error:</strong> {aiError}
            </div>
          )}

          {/* ─── Create Ticket from AI findings ────────────────── */}
          {actionableCount > 0 && (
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
                ✓ {doneCount} fix{doneCount > 1 ? "es" : ""} applied — ready
                to create ticket
              </div>
              <button
                onClick={handleCreateTicket}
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
              >
                Create Ticket →
              </button>
            </div>
          )}
        </div>

        {/* ─── Usage Dashboard ────────────────────────────────── */}
        {usageDashboardOpen && (
          <div
            style={{
              borderTop: `1px solid ${ss.border}`,
              padding: 12,
              maxHeight: 200,
              overflowY: "auto",
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.textPrimary,
                marginBottom: 8,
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
                viewBox="0 0 24 24"
                width="11"
              >
                <line x1="18" x2="18" y1="20" y2="10" />
                <line x1="12" x2="12" y1="20" y2="4" />
                <line x1="6" x2="6" y1="20" y2="14" />
              </svg>
              Provider Usage
            </div>
            {providerUsage.length === 0 && (
              <div style={{ fontSize: 9, color: ss.textMuted }}>
                No usage data yet.
              </div>
            )}
            {providerUsage.slice(0, 10).map((u, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "4px 0",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                  fontSize: 9,
                  color: ss.textSecondary,
                }}
              >
                <span style={{ fontFamily: ss.fontMono }}>
                  {u.providerName}
                </span>
                <span>
                  {u.tokensIn} in / {u.tokensOut} out
                </span>
                <span>{u.latencyMs}ms</span>
                <span style={{ color: ss.badgeWarn }}>
                  ${u.costEstimate.toFixed(4)}
                </span>
              </div>
            ))}
            {providerUsage.length > 0 && (
              <div
                style={{
                  fontSize: 9,
                  color: ss.textMuted,
                  marginTop: 4,
                  textAlign: "right",
                }}
              >
                Total cost: $
                {providerUsage
                  .reduce((s, u) => s + u.costEstimate, 0)
                  .toFixed(4)}
              </div>
            )}
          </div>
        )}

        {/* ─── Log Viewer ─────────────────────────────────────── */}
        <div
          style={{
            borderTop: `1px solid ${ss.border}`,
            flexShrink: 0,
          }}
        >
          <button
            onClick={() => setLogViewerOpen((p) => !p)}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 12px",
              background: "none",
              border: "none",
              cursor: "pointer",
              fontFamily: ss.fontUI,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.textPrimary,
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
                viewBox="0 0 24 24"
                width="11"
              >
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              Raw Logs
              {rawLogs.length > 0 && (
                <span
                  style={{
                    fontSize: 8,
                    color: ss.textMuted,
                    fontFamily: ss.fontMono,
                  }}
                >
                  ({rawLogs.length})
                </span>
              )}
            </div>
            <svg
              fill="none"
              height="10"
              stroke={ss.textMuted}
              strokeWidth="2"
              style={{
                transform: logViewerOpen ? "rotate(180deg)" : "rotate(0)",
                transition: "transform .15s",
              }}
              viewBox="0 0 24 24"
              width="10"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {logViewerOpen && (
            <div style={{ padding: "0 12px 12px" }}>
              <input
                onChange={(e) => setLogFilter(e.target.value)}
                placeholder="Filter logs…"
                style={{
                  width: "100%",
                  padding: "5px 8px",
                  borderRadius: 5,
                  background: ss.bgBase,
                  border: `1px solid ${ss.border}`,
                  color: ss.textPrimary,
                  fontSize: 9,
                  fontFamily: ss.fontMono,
                  outline: "none",
                  boxSizing: "border-box",
                  marginBottom: 6,
                }}
                value={logFilter}
              />
              <div
                style={{
                  maxHeight: 150,
                  overflowY: "auto",
                  fontSize: 8,
                  fontFamily: ss.fontMono,
                  color: ss.textMuted,
                  lineHeight: 1.8,
                }}
              >
                {rawLogs.length === 0 && (
                  <div style={{ color: ss.textMuted, padding: 8 }}>
                    No logs collected yet.
                  </div>
                )}
                {rawLogs
                  .filter(
                    (l) =>
                      !logFilter ||
                      l.message
                        .toLowerCase()
                        .includes(logFilter.toLowerCase()) ||
                      l.source.toLowerCase().includes(logFilter.toLowerCase())
                  )
                  .slice(0, 50)
                  .map((l, i) => (
                    <div key={i} style={{ display: "flex", gap: 6 }}>
                      <span style={{ color: ss.textMuted, flexShrink: 0 }}>
                        {l.timestamp}
                      </span>
                      <span
                        style={{
                          color:
                            l.level === "Error" || l.level === "Critical"
                              ? ss.ledRed
                              : l.level === "Warning"
                                ? ss.ledYellow
                                : ss.textMuted,
                          flexShrink: 0,
                        }}
                      >
                        [{l.level}]
                      </span>
                      <span style={{ color: ss.accentBlue, flexShrink: 0 }}>
                        {l.source}
                      </span>
                      <span style={{ color: ss.textSecondary }}>
                        {l.message.substring(0, 120)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* ─── Watch Mode Config ──────────────────────────────── */}
        {watchConfig.enabled && (
          <div
            style={{
              borderTop: `1px solid ${ss.border}`,
              padding: "8px 12px",
              background: ss.bgRaised,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 9, color: ss.textSecondary }}>
                Watch every
              </span>
              <select
                onChange={(e) =>
                  setWatchConfig((p) => ({
                    ...p,
                    intervalMinutes: Number(e.target.value),
                  }))
                }
                style={{
                  padding: "3px 6px",
                  borderRadius: 4,
                  background: ss.bgBase,
                  border: `1px solid ${ss.border}`,
                  color: ss.textPrimary,
                  fontSize: 9,
                  fontFamily: ss.fontUI,
                  outline: "none",
                }}
                value={watchConfig.intervalMinutes}
              >
                <option value={5}>5 min</option>
                <option value={10}>10 min</option>
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={60}>60 min</option>
              </select>
              <span style={{ fontSize: 9, color: ss.textMuted }}>
                {watchConfig.lastRun
                  ? `Last: ${new Date(watchConfig.lastRun).toLocaleTimeString()}`
                  : "Not run yet"}
              </span>
            </div>
          </div>
        )}
      </div>
      {/* ─── Main Chat Area ──────────────────────────────────── */}
      <div
        style={{
          width: 480,
          minWidth: 380,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 16px",
            borderBottom: `1px solid ${ss.border}`,
            background: ss.bgSurface,
            flexShrink: 0,
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              onClick={() => setSidebarOpen((p) => !p)}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: ss.textMuted,
                padding: 4,
                display: "flex",
                alignItems: "center",
              }}
            >
              <svg
                fill="none"
                height="16"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="16"
              >
                <line x1="3" x2="21" y1="6" y2="6" />
                <line x1="3" x2="21" y1="12" y2="12" />
                <line x1="3" x2="21" y1="18" y2="18" />
              </svg>
            </button>
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: ss.textPrimary,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <svg
                  fill="none"
                  height="14"
                  stroke="#a371f7"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="14"
                >
                  <rect height="14" rx="2" width="20" x="2" y="3" />
                  <path d="M8 21h8M12 17v4" />
                  <path d="M9 8l2 2-2 2M13 10h3" />
                </svg>
                ShiroAI Diagnostics
                {analyzed && (
                  <span
                    style={{
                      fontSize: 9,
                      padding: "1px 6px",
                      borderRadius: 8,
                      background: ss.badgeOkBg,
                      color: ss.badgeOk,
                      fontFamily: ss.fontMono,
                    }}
                  >
                    READY
                  </span>
                )}
              </div>
              <div style={{ fontSize: 9, color: ss.textMuted }}>{pcName}</div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {/* Upload file button */}
            <input
              accept=".evtx,.log,.txt,.csv"
              multiple
              onChange={handleFileUpload}
              ref={fileInputRef}
              style={{ display: "none" }}
              type="file"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              style={{
                padding: "6px 10px",
                borderRadius: 6,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 10,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
              title="Upload log file"
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" x2="12" y1="3" y2="15" />
              </svg>
              Upload Log
            </button>

            {/* New conversation */}
            <button
              onClick={handleNewConversation}
              style={{
                padding: "6px 10px",
                borderRadius: 6,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 10,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
              title="New conversation"
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <line x1="12" x2="12" y1="5" y2="19" />
                <line x1="5" x2="19" y1="12" y2="12" />
              </svg>
              New
            </button>

            {/* Export */}
            {findings.length > 0 && (
              <button
                onClick={handleExport}
                style={{
                  padding: "6px 10px",
                  borderRadius: 6,
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  color: ss.textSecondary,
                  fontSize: 10,
                  cursor: "pointer",
                  fontFamily: ss.fontUI,
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                }}
                title="Export report"
              >
                <svg
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" x2="12" y1="15" y2="3" />
                </svg>
                Export
              </button>
            )}

            {/* Usage dashboard toggle */}
            <button
              onClick={() => setUsageDashboardOpen((p) => !p)}
              style={{
                padding: "6px 10px",
                borderRadius: 6,
                background: usageDashboardOpen ? ss.accentBlueBg : ss.bgRaised,
                border: `1px solid ${usageDashboardOpen ? ss.accentBlueBorder : ss.border}`,
                color: usageDashboardOpen ? ss.accentBlue : ss.textSecondary,
                fontSize: 10,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
              title="Provider usage"
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <line x1="18" x2="18" y1="20" y2="10" />
                <line x1="12" x2="12" y1="20" y2="4" />
                <line x1="6" x2="6" y1="20" y2="14" />
              </svg>
              Usage
            </button>
          </div>
        </div>

        {/* ─── Chat Messages ──────────────────────────────────── */}
        <div
          ref={chatContainerRef}
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "16px 20px",
            background: ss.bgBase,
          }}
        >
          {messages.length === 0 && !analyzing && !collecting && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                height: "100%",
                gap: 16,
                opacity: 0.7,
              }}
            >
              <svg
                fill="none"
                height="48"
                stroke="#a371f7"
                strokeWidth="1.5"
                style={{ opacity: 0.5 }}
                viewBox="0 0 24 24"
                width="48"
              >
                <rect height="14" rx="2" width="20" x="2" y="3" />
                <path d="M8 21h8M12 17v4" />
                <path d="M9 8l2 2-2 2M13 10h3" />
              </svg>
              <div
                style={{ fontSize: 14, color: ss.textMuted, fontWeight: 500 }}
              >
                ShiroAI Diagnostics
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  textAlign: "center",
                  maxWidth: 400,
                  lineHeight: 1.6,
                }}
              >
                Enter a symptom description below and click{" "}
                <strong style={{ color: ss.accentBlue }}>Analyze</strong> to run
                the two-agent pipeline (Log Triage → RCA Analysis).
                <br />
                Or just ask a question directly.
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <ChatBubble key={i} message={msg} />
          ))}

          {isTyping && <TypingIndicator />}

          <div ref={messagesEndRef} />
        </div>

        {/* ─── Suggested Prompts ──────────────────────────────── */}
        {analyzed && messages.length > 0 && !isTyping && (
          <div
            style={{
              padding: "8px 16px",
              borderTop: `1px solid ${ss.borderSubtle}`,
              background: ss.bgSurface,
              flexShrink: 0,
            }}
          >
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {SUGGESTED_PROMPTS.map((p) => (
                <button
                  key={p.action}
                  onClick={() => handleQuickAction(p.action)}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = ss.bgHover;
                    e.currentTarget.style.color = ss.textPrimary;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = ss.bgRaised;
                    e.currentTarget.style.color = ss.textSecondary;
                  }}
                  style={{
                    padding: "5px 10px",
                    borderRadius: 16,
                    background: ss.bgRaised,
                    border: `1px solid ${ss.border}`,
                    cursor: "pointer",
                    fontFamily: ss.fontUI,
                    fontSize: 10,
                    color: ss.textSecondary,
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    transition: "all .15s",
                  }}
                >
                  <span>{p.icon}</span>
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ─── Input Area ─────────────────────────────────────── */}
        <div
          style={{
            padding: "12px 16px",
            borderTop: `1px solid ${ss.border}`,
            background: ss.bgSurface,
            flexShrink: 0,
          }}
        >
          {/* Symptom input (shown before analysis) */}
          {!analyzed && (
            <div style={{ marginBottom: 8 }}>
              <input
                onChange={(e) => setUserComplaint(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !collecting) {
                    handleCollectAndAnalyze();
                  }
                }}
                placeholder="Describe the issue (e.g., 'PC is slow, event ID 1001 errors')…"
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: 8,
                  background: ss.bgBase,
                  border: `1px solid ${ss.border}`,
                  color: ss.textPrimary,
                  fontSize: 11,
                  fontFamily: ss.fontUI,
                  outline: "none",
                  boxSizing: "border-box",
                }}
                value={userComplaint}
              />
            </div>
          )}

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <div style={{ flex: 1, position: "relative" }}>
              <input
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (analyzed) {
                      handleSend();
                    } else if (inputText.trim()) {
                      handleCollectAndAnalyze();
                    }
                  }
                }}
                placeholder={
                  analyzed
                    ? "Ask about findings, request a script, or ask a follow-up…"
                    : "Type a message or describe the issue…"
                }
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: ss.bgBase,
                  border: `1px solid ${ss.border}`,
                  color: ss.textPrimary,
                  fontSize: 12,
                  fontFamily: ss.fontUI,
                  outline: "none",
                  boxSizing: "border-box",
                }}
                value={inputText}
              />
            </div>

            {analyzed ? (
              <button
                disabled={!inputText.trim() || isTyping}
                onClick={handleSend}
                style={{
                  padding: "10px 16px",
                  borderRadius: 10,
                  background:
                    inputText.trim() && !isTyping ? ss.accentBlue : ss.bgRaised,
                  border: "none",
                  color: inputText.trim() && !isTyping ? "#fff" : ss.textMuted,
                  fontSize: 12,
                  cursor: inputText.trim() && !isTyping ? "pointer" : "default",
                  fontFamily: ss.fontUI,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  transition: "all .15s",
                }}
              >
                <svg
                  fill="none"
                  height="14"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  viewBox="0 0 24 24"
                  width="14"
                >
                  <line x1="22" x2="11" y1="2" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
                Send
              </button>
            ) : (
              <button
                disabled={collecting || analyzing}
                onClick={handleCollectAndAnalyze}
                style={{
                  padding: "10px 16px",
                  borderRadius: 10,
                  background:
                    collecting || analyzing ? ss.bgRaised : ss.accentBlue,
                  border: "none",
                  color: collecting || analyzing ? ss.textMuted : "#fff",
                  fontSize: 12,
                  cursor: collecting || analyzing ? "default" : "pointer",
                  fontFamily: ss.fontUI,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  transition: "all .15s",
                }}
              >
                {collecting || analyzing ? (
                  <>
                    <svg
                      fill="none"
                      height="14"
                      stroke="currentColor"
                      strokeWidth="2"
                      style={{ animation: "ss-spin 1s linear infinite" }}
                      viewBox="0 0 24 24"
                      width="14"
                    >
                      <path d="M21 12a9 9 0 11-6.219-8.56" />
                    </svg>
                    {collecting ? "Collecting…" : "Analyzing…"}
                  </>
                ) : (
                  <>
                    <svg
                      fill="none"
                      height="14"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      viewBox="0 0 24 24"
                      width="14"
                    >
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" x2="16.65" y1="21" y2="16.65" />
                    </svg>
                    Analyze
                  </>
                )}
              </button>
            )}
          </div>

          {/* Uploaded files indicator */}
          {uploadedFiles.length > 0 && (
            <div
              style={{
                display: "flex",
                gap: 6,
                marginTop: 8,
                flexWrap: "wrap",
              }}
            >
              {uploadedFiles.map((f, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "3px 8px",
                    borderRadius: 6,
                    background: ss.bgRaised,
                    border: `1px solid ${ss.border}`,
                    fontSize: 9,
                    color: ss.textSecondary,
                  }}
                >
                  <svg
                    fill="none"
                    height="10"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="10"
                  >
                    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  {f.name}
                  <span style={{ color: ss.textMuted }}>
                    ({(f.size / 1024).toFixed(1)} KB)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


