import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { useTrackPs } from "@/hooks/use-track-ps";
import {
  addTicketAction,
  clearTicketActions,
  getMaxConcurrentFixes,
  shouldAutoApprove,
} from "@/lib/allowlist";
import {
  aiAnalyzeSession,
  aiChat,
  collectDiagnosticEvents,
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

// ─── Parse AI response JSON into AiFinding[] ──────────────────
function parseAiFindings(raw: Record<string, unknown>): AiFinding[] {
  const steps = Array.isArray(raw.remediation_steps)
    ? (raw.remediation_steps as string[])
    : [];
  const errorCodes = Array.isArray(raw.error_codes)
    ? (raw.error_codes as string[])
    : [];
  const category = (raw.root_cause_category as string) ?? "UNKNOWN";
  const confidenceStr = (raw.confidence as string) ?? "MEDIUM";

  const confidenceMap: Record<string, number> = {
    HIGH: 90,
    MEDIUM: 70,
    LOW: 40,
  };
  const confidence = confidenceMap[confidenceStr] ?? 50;

  const levelMap: Record<string, FixLevel> = {
    PERMISSIONS: "L2",
    NETWORK: "L2",
    DEPENDENCY: "L2",
    CERTIFICATE: "L3",
    DISK: "L2",
    REGISTRY: "L3",
    POLICY: "L3",
    NO_ERROR: "L1",
    UNKNOWN: "L2",
  };
  const level = levelMap[category] ?? "L2";

  // Extract numeric event IDs from error codes if possible
  const eventIds: number[] = errorCodes
    .filter((c) => /^\d+$/.test(c))
    .map(Number);

  const findings: AiFinding[] = [];
  const summary = (raw.timestamp_first_failure as string) ?? "";
  const context = (raw.additional_context as string) ?? "";

  // Create one finding per remediation step, or a single finding if no steps
  if (steps.length > 0) {
    steps.forEach((step, i) => {
      findings.push({
        id: `ai-${Date.now()}-${i}`,
        level,
        confidence,
        title:
          category === "NO_ERROR"
            ? "No issues detected"
            : `${category} — ${summary || "Issue found"}`,
        summary: context || step,
        command: step,
        eventIds,
        approveState: "pending",
      });
    });
  } else {
    findings.push({
      id: `ai-${Date.now()}-0`,
      level,
      confidence,
      title:
        category === "NO_ERROR"
          ? "No issues detected"
          : `${category} issue detected`,
      summary: context || summary || `Root cause: ${category}`,
      command: "",
      eventIds,
      approveState: "pending",
    });
  }

  return findings;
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
        border: `1px solid ${state === "done" ? "rgba(63,185,80,.3)" : state === "denied" ? ss.border : meta.border}`,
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
        {/* Level badge */}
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

        {/* Status badge */}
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

      {/* PS command toggle — only if there's a command */}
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

      {/* Action buttons */}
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

      {/* Approved — waiting to run */}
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
    </div>
  );
}

// ─── System prompt for AI chat ────────────────────────────────
const CHAT_SYSTEM_PROMPT =
  "You are ShiroAI, an expert Windows IT support assistant embedded in ShiroScout. " +
  "You help technicians diagnose Windows PC issues by analyzing event logs and " +
  "suggesting PowerShell remediation commands. Keep answers concise, practical, " +
  "and focused on actionable fixes. When you recommend a PowerShell command, " +
  "make sure it is a single copy-paste-ready line.";

// ─── Main AI Diagnostics page ─────────────────────────────────
export default function AiDiagnostics() {
  const { pcName, env, addLog } = useEnvironment();
  const navigate = useNavigate();
  const [findings, setFindings] = useState<AiFinding[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const trackPs = useTrackPs({ page: "AI Diagnostics" });

  const ts = () => new Date().toLocaleTimeString("en-US", { hour12: false });

  // Auto scroll chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Collect real logs + analyze via multi-provider LLM
  async function handleCollectAndAnalyze() {
    setCollecting(true);
    setFindings([]);
    setAnalyzed(false);
    setAiError(null);
    clearTicketActions();

    addLog("log-info", `[AI] Collecting event logs from ${pcName}…`);
    setMessages([
      {
        role: "system",
        content: `Starting AI diagnostic scan on ${pcName}…`,
        ts: ts(),
      },
    ]);

    try {
      // Step 1: Collect real diagnostic events from the backend
      const events = await collectDiagnosticEvents();
      addLog(
        "log-info",
        `[AI] Collected ${events.length} events from System, Application, Security logs`
      );

      setCollecting(false);
      setAnalyzing(true);

      setMessages((p) => [
        ...p,
        {
          role: "assistant",
          content: `Collected ${events.length} events from System, Application, and Security logs on ${pcName}. Now analyzing with AI…`,
          ts: ts(),
        },
      ]);

      // Step 2: Send events to the primary LLM provider for analysis
      const osVersion = `Windows (${env.envType} environment${env.latency ? `, ${env.latency}ms latency` : ""})`;

      const raw = await aiAnalyzeSession(pcName, osVersion, events);

      // Step 3: Parse AI response into findings
      let parsedFindings = parseAiFindings(raw);

      // ── Re-label known-safe commands as L1 (AI's hostname step inherits parent category) ──
      parsedFindings = parsedFindings.map((f) => {
        const cmd = f.command?.trim().toLowerCase() ?? "";
        if (cmd === "hostname" || cmd === "whoami") {
          return { ...f, level: "L1", confidence: 100 };
        }
        return f;
      });

      // ── Flag deprecated PowerShell commands (wmic, Get-WmiObject) ──
      parsedFindings = parsedFindings.map((f) => {
        const cmd = f.command?.trim() ?? "";
        if (/\bwmic\b/i.test(cmd) || /\bGet-WmiObject\b/i.test(cmd)) {
          addLog(
            "log-err",
            `[AI] Deprecated command detected: ${cmd.substring(0, 50)}. Re-run analysis.`
          );
          return {
            ...f,
            approveState: "error" as const,
            result:
              "AI produced deprecated PowerShell command (wmic/Get-WmiObject). Re-run analysis.",
          };
        }
        return f;
      });

      // ── Strip parenthetical notes/tips from commands ──
      parsedFindings = parsedFindings.map((f) => {
        if (f.command) {
          const cleaned = f.command.replace(/\s*\([^)]*\)\s*$/, "").trim();
          if (cleaned !== f.command) {
            addLog(
              "log-warn",
              `[AI] Stripped note from command: ${f.command.substring(0, 50)}`
            );
            return { ...f, command: cleaned };
          }
        }
        return f;
      });

      // ── Flag GLOBALROOT device paths (must use drive letters) ──
      parsedFindings = parsedFindings.map((f) => {
        const cmd = f.command?.trim() ?? "";
        if (/\\\\\?\\GLOBALROOT/i.test(cmd)) {
          addLog(
            "log-err",
            `[AI] GLOBALROOT device path detected. Use drive letter: ${cmd.substring(0, 50)}`
          );
          return {
            ...f,
            approveState: "error" as const,
            result:
              "AI used GLOBALROOT device path instead of drive letter (C:, D:, etc.).",
          };
        }
        return f;
      });

      // ── Allowlist cross-reference: auto-approve L1 findings ──
      const MAX_AUTO = getMaxConcurrentFixes();
      let autoCount = 0;
      const allowlistedFindings = parsedFindings.map((f) => {
        if (
          autoCount < MAX_AUTO &&
          shouldAutoApprove(f.title, f.confidence, f.command)
        ) {
          autoCount++;
          return { ...f, approveState: "approved" as const };
        }
        return f;
      });

      if (autoCount > 0) {
        addLog(
          "log-ai",
          `[AI] Allowlist: ${autoCount} L1 finding(s) auto-approved (max ${MAX_AUTO} concurrent)`
        );
      }

      setFindings(allowlistedFindings);
      setAnalyzing(false);
      setAnalyzed(true);

      // ── Auto-execute approved L1 findings (zero-click remediation) ──
      const toAutoRun = allowlistedFindings.filter(
        (f) => f.approveState === "approved" && f.command
      );
      if (toAutoRun.length > 0) {
        addLog(
          "log-ai",
          `[AI] Auto-executing ${toAutoRun.length} approved fix(es)…`
        );
        // Fire-and-forget: don't block the UI while fixes run
        toAutoRun.forEach((f) => runFix(f));
      }

      const l1 = parsedFindings.filter((f) => f.level === "L1").length;
      const l2 = parsedFindings.filter((f) => f.level !== "L1").length;

      addLog(
        "log-ai",
        `[AI] Analysis complete — ${l1} L1 auto-fixes, ${l2} L2+ findings requiring review`
      );
      setMessages((p) => [
        ...p,
        {
          role: "assistant",
          content: `Analysis complete for ${pcName}. I found **${parsedFindings.length} issues**: ${l1} safe L1 auto-fixes and ${l2} items requiring your review (L2+). See the findings panel for details and exact PowerShell commands. Ask me anything about this machine.`,
          ts: ts(),
        },
      ]);
    } catch (err) {
      setCollecting(false);
      setAnalyzing(false);
      setAiError(err instanceof Error ? err.message : String(err));
      addLog("log-err", `[AI] Diagnostic failed: ${err}`);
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

  // Chat send — calls real ai_chat backend
  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!(text && analyzed)) {
      return;
    }
    setInputText("");

    setMessages((p) => [...p, { role: "user", content: text, ts: ts() }]);
    addLog("log-ai", `[AI] Query: "${text.substring(0, 50)}"`);

    try {
      // Build context from current findings
      const findingsContext =
        findings.length > 0
          ? `\n\nCurrent findings for ${pcName}:\n${findings
              .map(
                (f) =>
                  `- [${f.level}] ${f.title} (confidence: ${f.confidence}%)`
              )
              .join("\n")}`
          : "";

      const response = await aiChat(
        CHAT_SYSTEM_PROMPT,
        `${text}${findingsContext}`
      );
      setMessages((p) => [
        ...p,
        { role: "assistant", content: response, ts: ts() },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((p) => [
        ...p,
        {
          role: "system",
          content: `Chat error: ${msg}`,
          ts: ts(),
        },
      ]);
      addLog("log-err", `[AI] Chat error: ${msg}`);
    }
  }, [inputText, analyzed, findings, pcName, addLog]);

  // Approve / deny / run
  const handleApprove = useCallback(
    (id: string) => {
      setFindings((p) =>
        p.map((f) => (f.id === id ? { ...f, approveState: "approved" } : f))
      );
      const f = findings.find((f) => f.id === id);
      if (f) {
        addLog(
          "log-warn",
          `[AI] ${f.level} fix approved by technician: ${f.title}`
        );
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

  // ── Standalone fix runner (closure-free — works with direct finding ref) ──
  async function runFix(finding: AiFinding): Promise<void> {
    if (!finding.command) {
      return;
    }

    setFindings((p) =>
      p.map((f) =>
        f.id === finding.id ? { ...f, approveState: "running" } : f
      )
    );
    addLog("log-info", `[AI] Running fix: ${finding.title}`);
    addLog("log-info", `[AI] PS> ${finding.command.substring(0, 60)}…`);

    try {
      const result = await trackPs(finding.command);
      if (result.success) {
        setFindings((p) =>
          p.map((f) =>
            f.id === finding.id
              ? {
                  ...f,
                  approveState: "done",
                  result: `Completed in ${result.duration_ms}ms`,
                }
              : f
          )
        );
        addLog(
          "log-ok",
          `[AI] Fix completed: ${finding.title} (${result.duration_ms}ms)`
        );
        addTicketAction({
          action: finding.title,
          command: finding.command,
          result: `Completed in ${result.duration_ms}ms`,
          timestamp: new Date().toISOString(),
          level: finding.level,
          success: true,
        });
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
            f.id === finding.id
              ? {
                  ...f,
                  approveState: "error",
                  result: result.stderr || "Command failed",
                }
              : f
          )
        );
        addLog(
          "log-err",
          `[AI] Fix failed: ${finding.title} — ${result.stderr}`
        );
        addTicketAction({
          action: finding.title,
          command: finding.command,
          result: result.stderr || "Command failed",
          timestamp: new Date().toISOString(),
          level: finding.level,
          success: false,
        });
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
          f.id === finding.id ? { ...f, approveState: "error", result: msg } : f
        )
      );
      addLog("log-err", `[AI] Fix error: ${finding.title} — ${msg}`);
    }
  }

  // Run fix — real PowerShell execution via Tauri
  const handleRun = useCallback(
    async (id: string) => {
      const finding = findings.find((f) => f.id === id);
      if (!finding) {
        return;
      }
      await runFix(finding);
    },
    [findings]
  );

  // Stats
  const doneCount = findings.filter((f) => f.approveState === "done").length;
  const pendingCount = findings.filter(
    (f) => f.approveState === "pending"
  ).length;
  const l1Count = findings.filter((f) => f.level === "L1").length;
  const l2Count = findings.filter(
    (f) => f.level === "L2" || f.level === "L3" || f.level === "L4"
  ).length;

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
            AI-powered log analysis and automated fix recommendations for{" "}
            {pcName}
          </div>
        </div>
        <button
          disabled={collecting || analyzing}
          onClick={handleCollectAndAnalyze}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 16px",
            borderRadius: 6,
            background: collecting || analyzing ? ss.bgActive : ss.accentBlueBg,
            border: `1px solid ${ss.accentBlueBorder}`,
            color: ss.accentBlue,
            fontSize: 12,
            cursor: collecting || analyzing ? "wait" : "pointer",
            fontFamily: ss.fontUI,
            fontWeight: 600,
          }}
        >
          {collecting || analyzing ? (
            <svg
              fill="none"
              height="13"
              stroke="currentColor"
              strokeWidth="2.5"
              style={{ animation: "ss-spin .8s linear infinite" }}
              viewBox="0 0 24 24"
              width="13"
            >
              <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          ) : (
            <svg
              fill="none"
              height="13"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="13"
            >
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" x2="12" y1="15" y2="3" />
            </svg>
          )}
          {collecting
            ? "Collecting Logs…"
            : analyzing
              ? "Analyzing…"
              : analyzed
                ? "Re-Analyze"
                : "Collect & Analyze Logs"}
        </button>
      </div>

      {/* AI error banner */}
      {aiError && (
        <div
          style={{
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.3)",
            borderRadius: 8,
            padding: "10px 14px",
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <svg
            fill="none"
            height="14"
            stroke={ss.badgeErr}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="14"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" x2="12" y1="8" y2="12" />
            <line x1="12" x2="12.01" y1="16" y2="16" />
          </svg>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.badgeErr }}>
              AI Analysis Failed
            </div>
            <div
              style={{ fontSize: 11, color: ss.textSecondary, marginTop: 2 }}
            >
              {aiError}
            </div>
          </div>
          <button
            onClick={() => setAiError(null)}
            style={{
              marginLeft: "auto",
              background: "none",
              border: "none",
              color: ss.textMuted,
              cursor: "pointer",
              fontSize: 14,
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Stats strip — only show after analysis */}
      {analyzed && (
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
              value: l2Count,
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

      {/* Not yet analyzed — placeholder */}
      {!(analyzed || collecting || analyzing) && (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            padding: "40px 20px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 14,
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 48 }}>🤖</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>
            Ready to analyze {pcName}
          </div>
          <div
            style={{
              fontSize: 12,
              color: ss.textMuted,
              maxWidth: 400,
              lineHeight: 1.7,
            }}
          >
            Click{" "}
            <strong style={{ color: ss.accentBlue }}>
              Collect & Analyze Logs
            </strong>{" "}
            to gather event logs and run AI-powered diagnostics. I'll identify
            issues, assign risk levels (L1–L4), show confidence scores, and
            suggest exact PowerShell fixes.
          </div>
          {/* Level guide */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr 1fr",
              gap: 8,
              width: "100%",
              maxWidth: 600,
              marginTop: 8,
            }}
          >
            {(
              Object.entries(LEVEL_META) as [FixLevel, typeof LEVEL_META.L1][]
            ).map(([level, meta]) => (
              <div
                key={level}
                style={{
                  padding: "8px 10px",
                  borderRadius: 6,
                  background: meta.bg,
                  border: `1px solid ${meta.border}`,
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: meta.color,
                    fontFamily: ss.fontMono,
                    marginBottom: 3,
                  }}
                >
                  {level}
                </div>
                <div
                  style={{
                    fontSize: 10,
                    color: ss.textSecondary,
                    lineHeight: 1.4,
                  }}
                >
                  {meta.desc}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main two-panel layout */}
      {analyzed && (
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 380px", gap: 12 }}
        >
          {/* LEFT — Findings panel */}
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
              AI Findings — {findings.length} issues detected
            </div>
            <div
              style={{
                maxHeight: "calc(100vh - 320px)",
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
          </div>

          {/* RIGHT — Chat panel */}
          <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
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
              AI Chat — Ask about this machine
            </div>
            <div
              style={{
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 8,
                display: "flex",
                flexDirection: "column",
                height: "calc(100vh - 320px)",
              }}
            >
              {/* Messages */}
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
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    style={{
                      maxWidth: "90%",
                      alignSelf:
                        msg.role === "user" ? "flex-end" : "flex-start",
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
                      {msg.role === "user"
                        ? "You"
                        : msg.role === "system"
                          ? "System"
                          : "ShiroAI"}{" "}
                      · {msg.ts}
                    </div>
                    <div
                      style={{
                        padding: "8px 11px",
                        borderRadius: 8,
                        background:
                          msg.role === "user"
                            ? ss.accentBlueBg
                            : msg.role === "system"
                              ? ss.bgRaised
                              : ss.bgRaised,
                        border: `1px solid ${msg.role === "user" ? ss.accentBlueBorder : ss.border}`,
                        color: msg.role === "user" ? "#c9d1d9" : ss.textPrimary,
                        fontSize: 12,
                        lineHeight: 1.55,
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                      }}
                    >
                      {msg.content}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {/* Input row */}
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  padding: 10,
                  borderTop: `1px solid ${ss.border}`,
                }}
              >
                <input
                  disabled={!analyzed}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSend()}
                  placeholder={
                    analyzed
                      ? "Ask about this machine's logs…"
                      : "Run analysis first…"
                  }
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
                  disabled={!(analyzed && inputText.trim())}
                  onClick={handleSend}
                  style={{
                    padding: "0 14px",
                    borderRadius: 6,
                    background: ss.accentBlueBg,
                    border: `1px solid ${ss.accentBlueBorder}`,
                    color: ss.accentBlue,
                    cursor:
                      analyzed && inputText.trim() ? "pointer" : "not-allowed",
                    opacity: analyzed && inputText.trim() ? 1 : 0.5,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <svg
                    fill="none"
                    height="14"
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

            {/* Create ticket from AI log */}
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
                  ✓ {doneCount} fix{doneCount > 1 ? "es" : ""} applied — ready
                  to create ticket
                </div>
                <button
                  onClick={() => {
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
                    addLog("log-info", "[TICKET] Navigating to Tickets page…");
                    navigate("/integrations/tickets");
                  }}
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
        </div>
      )}
    </div>
  );
}
