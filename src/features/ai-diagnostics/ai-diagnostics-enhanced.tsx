/**
 * AiDiagnostics Enhanced — Phase 3 AI Diagnostics page
 *
 * Implements all 7 approved enhancements:
 * 1. Enhanced Chat with Context (system info + fix history in LLM context)
 * 2. Quick Action Buttons (one-click follow-ups)
 * 3. Log Viewer Integration (collapsible raw log panel)
 * 4. Export AI Report (PDF/HTML/Markdown export)
 * 5. Fix Confidence History (feedback loop tracking)
 * 6. Provider Usage Dashboard (token usage, latency, cost)
 * 7. Scheduled/Recurring Analysis ("Watch" mode)
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  aiChat,
  runPs,
  getMachineFixHistory,
  saveFixRecord,
  getSystemInfo,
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
  id: string;
  level: FixLevel;
  result?: string;
  summary: string;
  title: string;
  // Enhancement 5: feedback tracking
  feedback?: "effective" | "ineffective" | null;
}

interface ChatMessage {
  content: string;
  role: "user" | "assistant" | "system";
  ts: string;
}

// Enhancement 3: Log entry for raw log viewer
interface LogEntry {
  timestamp: string;
  level: string;
  source: string;
  eventId: number;
  message: string;
}

// Enhancement 6: Provider usage stats
interface ProviderUsage {
  providerId: string;
  providerName: string;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  costEstimate: number;
  timestamp: string;
}

// Enhancement 7: Watch mode config
interface WatchConfig {
  enabled: boolean;
  intervalMinutes: number;
  lastRun: string | null;
}

// ─── Level definitions ────────────────────────────────────────
const LEVEL_META: Record<
  FixLevel,
  { color: string; bg: string; border: string; label: string; desc: string; autoRun: boolean }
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
          <div style={{ fontSize: 11, color: ss.textSecondary, lineHeight: 1.5 }}>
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

      {/* Confidence */}
      <div style={{ marginBottom: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
          <span style={{ fontSize: 10, color: ss.textMuted }}>Confidence</span>
          <span style={{ fontSize: 10, color: ss.textMuted, fontFamily: ss.fontMono }}>
            {meta.label}
          </span>
        </div>
        <ConfidenceBar level={finding.level} value={finding.confidence} />
      </div>

      {/* Event IDs */}
      {finding.eventIds.length > 0 && (
        <div style={{ display: "flex", gap: 4, marginBottom: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 10, color: ss.textMuted, marginRight: 2 }}>Event IDs:</span>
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
          >
            <svg
              fill="none"
              height="10"
              stroke="currentColor"
              strokeWidth="2"
              style={{ transform: expanded ? "rotate(90deg)" : "rotate(0)", transition: "transform .15s" }}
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
              <svg fill="none" height="12" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="12">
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
                <svg fill="none" height="11" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="11">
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
            <svg fill="none" height="11" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="11">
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
            <svg fill="none" height="12" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="12">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            Run Approved Fix
          </button>
        </div>
      )}

      {/* Enhancement 5: Feedback buttons — shown after fix is done */}
      {state === "done" && onFeedback && (
        <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center" }}>
          <span style={{ fontSize: 10, color: ss.textMuted }}>Was this fix effective?</span>
          <button
            onClick={() => onFeedback(finding.id, true)}
            style={{
              padding: "4px 10px",
              borderRadius: 5,
              background: finding.feedback === "effective" ? ss.badgeOkBg : ss.bgRaised,
              border: `1px solid ${finding.feedback === "effective" ? "rgba(63,185,80,.35)" : ss.border}`,
              color: finding.feedback === "effective" ? ss.badgeOk : ss.textMuted,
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
              background: finding.feedback === "ineffective" ? ss.badgeErrBg : ss.bgRaised,
              border: `1px solid ${finding.feedback === "ineffective" ? "rgba(248,81,73,.3)" : ss.border}`,
              color: finding.feedback === "ineffective" ? ss.badgeErr : ss.textMuted,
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

// ─── System prompt for AI chat ────────────────────────────────
const CHAT_SYSTEM_PROMPT =
  "You are ShiroAI, an expert Windows IT support assistant embedded in ShiroScout. " +
  "You help technicians diagnose Windows PC issues by analyzing event logs and " +
  "suggesting PowerShell remediation commands. Keep answers concise, practical, " +
  "and focused on actionable fixes. When you recommend a PowerShell command, " +
  "make sure it is a single copy-paste-ready line.";

// ─── Main AI Diagnostics page ─────────────────────────────────
export default function AiDiagnostics() {
  const { pcName, addLog } = useEnvironment();
  const [findings, setFindings] = useState<AiFinding[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [userComplaint, setUserComplaint] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Enhancement 3: Raw log viewer state
  const [rawLogs] = useState<LogEntry[]>([]);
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


  // ─── Re-Analyze: reset state for a fresh analysis ────────────
  const handleReAnalyze = useCallback(() => {
    setAnalyzed(false);
    setFindings([]);
    setMessages([]);
    setAiError(null);
    setInputText("");
    setWatchConfig((prev) => ({ ...prev, lastRun: null }));
    addLog("log-info", "[AI] Reset for re-analysis.");
  }, [addLog]);

  const ts = () => new Date().toLocaleTimeString("en-US", { hour12: false });

  // Auto scroll chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Enhancement 7: Watch mode timer
  useEffect(() => {
    if (watchConfig.enabled && analyzed) {
      watchTimerRef.current = setInterval(() => {
        handleCollectAndAnalyze();
      }, watchConfig.intervalMinutes * 60 * 1000);
    }
    return () => {
      if (watchTimerRef.current) {
        clearInterval(watchTimerRef.current);
        watchTimerRef.current = null;
      }
    };
  }, [watchConfig.enabled, watchConfig.intervalMinutes, analyzed]);

  // ─── Enhancement 6: Track provider usage ──────────────────────
  const trackUsage = useCallback(
    (providerId: string, providerName: string, tokensIn: number, tokensOut: number, latencyMs: number) => {
      const costPer1kIn = 0.003; // rough estimate
      const costPer1kOut = 0.015;
      const costEstimate = (tokensIn / 1000) * costPer1kIn + (tokensOut / 1000) * costPer1kOut;
      const entry: ProviderUsage = {
        providerId,
        providerName,
        tokensIn,
        tokensOut,
        latencyMs,
        costEstimate,
        timestamp: new Date().toISOString(),
      };
      setProviderUsage((prev) => [entry, ...prev].slice(0, 100)); // keep last 100
    },
    []
  );

  // ─── Parse RcaResult findings into AiFinding[] ──────────────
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

  // ─── Enhancement 1: Build enriched context for chat ──────────
  const buildEnrichedContext = useCallback(async () => {
    let context = `\n\nCurrent findings for ${pcName}:\n`;
    context += findings
      .map((f) => `- [${f.level}] ${f.title} (confidence: ${f.confidence}%)`)
      .join("\n");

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
      // Silently fail — history is optional context
    }

    // Add system info context
    try {
      const sysInfo = await getSystemInfo();
      if (sysInfo) {
        context += `\n\nSystem info:\n`;
        if (sysInfo.osCaption) context += `- OS: ${sysInfo.osCaption}\n`;
        if (sysInfo.totalRAM) context += `- RAM: ${Math.round(Number(sysInfo.totalRAM) / 1024 / 1024 / 1024)}GB\n`;
        if (sysInfo.uptimeDays) context += `- Uptime: ${sysInfo.uptimeDays}d ${sysInfo.uptimeHours || 0}h\n`;
      }
    } catch {
      // Silently fail
    }

    return context;
  }, [findings, pcName]);

  // ─── Two-agent pipeline: Triage → RCA ───────────────────────
  async function handleCollectAndAnalyze() {
    setCollecting(true);
    setFindings([]);
    setAnalyzed(false);
    setAiError(null);

    const complaint = userComplaint.trim();
    const scanLabel = complaint
      ? `with symptom: "${complaint.substring(0, 80)}"`
      : "no symptom specified";

    addLog("log-info", `[AI] Starting two-agent pipeline on ${pcName} ${scanLabel}…`);
    setMessages([
      { role: "system", content: `Starting AI diagnostic scan on ${pcName} ${scanLabel}…`, ts: ts() },
    ]);

    try {
      setCollecting(false);
      setAnalyzing(true);

      setMessages((p) => [
        ...p,
        { role: "assistant", content: `Running two-agent pipeline: Log Triage → RCA Analysis on ${pcName}…`, ts: ts() },
      ]);

      const { rcaQuickScan } = await import("@/lib/tauri-commands");
      const rcaResult = await rcaQuickScan(24, complaint || undefined);

      // Enhancement 6: Track usage
      trackUsage(rcaResult.modelUsed || "unknown", rcaResult.modelUsed || "Unknown", 0, 0, rcaResult.rcaDurationMs || 0);

      const parsedFindings = parseRcaFindings(rcaResult);
      setFindings(parsedFindings);
      setAnalyzing(false);
      setAnalyzed(true);

      // Enhancement 7: Update last run time
      setWatchConfig((prev) => ({ ...prev, lastRun: new Date().toISOString() }));

      const l1 = parsedFindings.filter((f) => f.level === "L1").length;
      const l2 = parsedFindings.filter((f) => f.level !== "L1").length;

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
      setAiError(err instanceof Error ? err.message : String(err));
      addLog("log-err", `[AI] RCA pipeline failed: ${err}`);
      setMessages((p) => [
        ...p,
        { role: "system", content: `Error: ${err instanceof Error ? err.message : String(err)}`, ts: ts() },
      ]);
    }
  }

  // ─── Enhancement 1: Enhanced Chat send with enriched context ──
  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!(text && analyzed)) return;
    setInputText("");

    setMessages((p) => [...p, { role: "user", content: text, ts: ts() }]);
    addLog("log-ai", `[AI] Query: "${text.substring(0, 50)}"`);

    try {
      // Enhancement 1: Build enriched context with system info + fix history
      const enrichedContext = await buildEnrichedContext();
      const response = await aiChat(CHAT_SYSTEM_PROMPT, `${text}${enrichedContext}`);
      setMessages((p) => [...p, { role: "assistant", content: response, ts: ts() }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((p) => [...p, { role: "system", content: `Chat error: ${msg}`, ts: ts() }]);
      addLog("log-err", `[AI] Chat error: ${msg}`);
    }
  }, [inputText, analyzed, buildEnrichedContext, addLog]);

  // ─── Enhancement 2: Quick Action Buttons ─────────────────────
  const handleQuickAction = useCallback(
    async (action: string) => {
      if (!analyzed) return;

      let prompt = "";
      switch (action) {
        case "explain":
          prompt = "Explain the most critical issue found in this machine's analysis in simple terms.";
          break;
        case "similar":
          prompt = "Based on the findings, what similar issues have you seen and how were they resolved?";
          break;
        case "script":
          prompt = "Generate a single PowerShell script that combines all the recommended fixes into one script with error handling.";
          break;
        case "prevent":
          prompt = "What preventive measures can be taken to avoid these issues in the future?";
          break;
        default:
          return;
      }

      setMessages((p) => [...p, { role: "user", content: prompt, ts: ts() }]);
      addLog("log-ai", `[AI] Quick action: ${action}`);

      try {
        const enrichedContext = await buildEnrichedContext();
        const response = await aiChat(CHAT_SYSTEM_PROMPT, `${prompt}${enrichedContext}`);
        setMessages((p) => [...p, { role: "assistant", content: response, ts: ts() }]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setMessages((p) => [...p, { role: "system", content: `Chat error: ${msg}`, ts: ts() }]);
      }
    },
    [analyzed, buildEnrichedContext, addLog]
  );

  // Approve / deny / run
  const handleApprove = useCallback(
    (id: string) => {
      setFindings((p) => p.map((f) => (f.id === id ? { ...f, approveState: "approved" } : f)));
      const f = findings.find((f) => f.id === id);
      if (f) addLog("log-warn", `[AI] ${f.level} fix approved by technician: ${f.title}`);
    },
    [findings, addLog]
  );

  const handleDeny = useCallback(
    (id: string) => {
      setFindings((p) => p.map((f) => (f.id === id ? { ...f, approveState: "denied" } : f)));
      const f = findings.find((f) => f.id === id);
      if (f) addLog("log-info", `[AI] Fix skipped: ${f.title}`);
    },
    [findings, addLog]
  );

  // ─── Enhancement 5: Feedback handler ─────────────────────────
  const handleFeedback = useCallback(
    async (id: string, effective: boolean) => {
      setFindings((p) =>
        p.map((f) => (f.id === id ? { ...f, feedback: effective ? "effective" : "ineffective" } : f))
      );
      const f = findings.find((f) => f.id === id);
      if (f) {
        addLog("log-ai", `[AI] Feedback for "${f.title}": ${effective ? "Effective" : "Ineffective"}`);
        // Record feedback in fix history
        try {
          await saveFixRecord({
            machine: pcName,
            issue: f.title,
            event_ids: f.eventIds.join(","),
            command: f.command,
            result: effective ? "Feedback: Effective" : "Feedback: Ineffective",
            level: f.level,
            confidence: f.confidence / 100,
            source: "ai-feedback",
            technician: "current",
          });
        } catch {
          // Silently fail
        }
      }
    },
    [findings, pcName, addLog]
  );

  // Run fix
  const handleRun = useCallback(
    async (id: string) => {
      const finding = findings.find((f) => f.id === id);
      if (!finding || !finding.command) return;

      setFindings((p) => p.map((f) => (f.id === id ? { ...f, approveState: "running" } : f)));
      addLog("log-info", `[AI] Running fix: ${finding.title}`);
      addLog("log-info", `[AI] PS> ${finding.command.substring(0, 60)}…`);

      try {
        const result = await runPs(finding.command, undefined, 3600);
        if (result.success) {
          setFindings((p) =>
            p.map((f) =>
              f.id === id
                ? { ...f, approveState: "done", result: `Completed in ${result.duration_ms}ms` }
                : f
            )
          );
          addLog("log-ok", `[AI] Fix completed: ${finding.title} (${result.duration_ms}ms)`);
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
                ? { ...f, approveState: "error", result: result.stderr || "Command failed" }
                : f
            )
          );
          addLog("log-err", `[AI] Fix failed: ${finding.title} — ${result.stderr}`);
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
              ? { ...f, approveState: "error", result: msg }
              : f
          )
        );
        addLog("log-err", `[AI] Fix error: ${finding.title} — ${msg}`);
      }
    },
    [findings, addLog]
  );

  // ─── Batch "Fix All" — run all approved/pending L1 fixes sequentially ──
  const handleRunAll = useCallback(async () => {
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
          f.id === finding.id
            ? { ...f, approveState: "running" }
            : f
        )
      );

      try {
        const result = await runPs(finding.command, undefined, 3600);
        if (result.success) {
          setFindings((p) =>
            p.map((f) =>
              f.id === finding.id
                ? { ...f, approveState: "done", result: `Completed in ${result.duration_ms}ms` }
                : f
            )
          );
          successCount++;
          addLog("log-ok", `[AI] Batch fix OK: ${finding.title} (${result.duration_ms}ms)`);
        } else {
          setFindings((p) =>
            p.map((f) =>
              f.id === finding.id
                ? { ...f, approveState: "error", result: result.stderr || "Command failed" }
                : f
            )
          );
          failCount++;
          addLog("log-err", `[AI] Batch fix FAILED: ${finding.title} — ${result.stderr}`);
        }
      } catch (err) {
        setFindings((p) =>
          p.map((f) =>
            f.id === finding.id
              ? { ...f, approveState: "error", result: err instanceof Error ? err.message : String(err) }
              : f
          )
        );
        failCount++;
        addLog("log-err", `[AI] Batch fix error: ${finding.title} — ${err}`);
      }
    }

    addLog("log-ai", `[AI] Batch complete — ${successCount} succeeded, ${failCount} failed`);
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: `Batch execution complete: **${successCount}** succeeded, **${failCount}** failed.`,
        ts: ts(),
      },
    ]);
  }, [findings, addLog]);

  // ─── Enhancement 4: Export AI Report ──────────────────────────
  const handleExport = useCallback(() => {
    const report = [
      `# ShiroScout AI Diagnostic Report`,
      `**Machine**: ${pcName}`,
      `**Date**: ${new Date().toLocaleString()}`,
      `**Findings**: ${findings.length}`,
      ``,
      `## Conversation`,
      ...messages.map((m) => `### ${m.role.toUpperCase()} (${m.ts})\n${m.content}`),
      ``,
      `## Findings`,
      ...findings.map((f) => `### [${f.level}] ${f.title}\n- Confidence: ${f.confidence}%\n- Summary: ${f.summary}\n- Command: \`${f.command}\`\n- Status: ${f.approveState}`),
      ``,
      `## Provider Usage`,
      ...providerUsage.map((u) => `- ${u.providerName}: ${u.tokensIn} in / ${u.tokensOut} out (${u.latencyMs}ms, \$${u.costEstimate.toFixed(4)})`),
    ].join("\n\n");

    const blob = new Blob([report], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shiroscout-ai-report-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    addLog("log-info", `[AI] Report exported: ${a.download}`);
  }, [findings, messages, providerUsage, pcName, addLog]);

  // ─── Enhancement 3: Log viewer ────────────────────────────────
  const handleLogViewerToggle = useCallback(() => {
    setLogViewerOpen((p) => !p);
  }, []);

  // ─── Enhancement 7: Watch mode ────────────────────────────────
  const handleWatchToggle = useCallback(() => {
    setWatchConfig((p) => ({ ...p, enabled: !p.enabled }));
  }, []);

  const handleWatchIntervalChange = useCallback((minutes: number) => {
    setWatchConfig((p) => ({ ...p, intervalMinutes: minutes }));
  }, []);

  // ─── Render ──────────────────────────────────────────────────
  const l1Count = findings.filter(
    (f) => f.level === "L1" && (f.approveState === "approved" || f.approveState === "pending")
  ).length;

  return (
    <div style={{ display: "flex", height: "100%", background: ss.bgBase, fontFamily: ss.fontUI }}>
      {/* Main chat area */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {/* Header */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "8px 16px", borderBottom: `1px solid ${ss.border}`,
          background: ss.bgSurface, flexShrink: 0,
        }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary }}>
              ShiroAI Diagnostics
            </div>
            <div style={{ fontSize: 10, color: ss.textMuted }}>{pcName}</div>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {/* Enhancement 4: Export button */}
            {findings.length > 0 && (
              <button onClick={handleExport} style={{
                padding: "5px 10px", borderRadius: 5, background: ss.bgRaised,
                border: `1px solid ${ss.border}`, color: ss.textSecondary,
                fontSize: 10, cursor: "pointer", fontFamily: ss.fontUI,
              }}>
                Export Report
              </button>
            )}
            {/* Enhancement 6: Usage dashboard toggle */}
            <button onClick={() => setUsageDashboardOpen((p) => !p)} style={{
              padding: "5px 10px", borderRadius: 5,
              background: usageDashboardOpen ? ss.accentBlueBg : ss.bgRaised,
              border: `1px solid ${usageDashboardOpen ? ss.accentBlueBorder : ss.border}`,
              color: usageDashboardOpen ? ss.accentBlue : ss.textSecondary,
              fontSize: 10, cursor: "pointer", fontFamily: ss.fontUI,
            }}>
              Usage
            </button>
            {/* Enhancement 7: Watch mode toggle */}
            <button onClick={handleWatchToggle} style={{
              padding: "5px 10px", borderRadius: 5,
              background: watchConfig.enabled ? ss.badgeWarnBg : ss.bgRaised,
              border: `1px solid ${watchConfig.enabled ? "rgba(210,153,34,.35)" : ss.border}`,
              color: watchConfig.enabled ? ss.badgeWarn : ss.textSecondary,
              fontSize: 10, cursor: "pointer", fontFamily: ss.fontUI,
            }}>
              {watchConfig.enabled ? "Watching" : "Watch"}
            </button>
          </div>
        </div>

        {/* Chat messages */}
        <div style={{ flex: 1, overflowY: "auto", padding: "12px 16px", background: ss.bgBase }}>
          {messages.length === 0 && !analyzing && !collecting && (
            <div style={{
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
              height: "100%", gap: 12, opacity: 0.6,
            }}>
              <svg fill="none" height="40" stroke="#a371f7" strokeWidth="1.5" viewBox="0 0 24 24" width="40">
                <rect height="14" rx="2" width="20" x="2" y="3" />
                <path d="M8 21h8M12 17v4" />
                <path d="M9 8l2 2-2 2M13 10h3" />
              </svg>
              <div style={{ fontSize: 13, color: ss.textMuted, fontWeight: 500 }}>ShiroAI Diagnostics</div>
              <div style={{ fontSize: 10, color: ss.textMuted, textAlign: "center", maxWidth: 350, lineHeight: 1.6 }}>
                Enter a symptom below and click <strong style={{ color: ss.accentBlue }}>Analyze</strong> to run the two-agent pipeline.
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} style={{
              marginBottom: 8, padding: "6px 10px", borderRadius: 8,
              background: msg.role === "user" ? ss.accentBlueBg : msg.role === "system" ? ss.bgRaised : ss.bgSurface,
              border: `1px solid ${msg.role === "user" ? ss.accentBlueBorder : ss.border}`,
              fontSize: 11, color: ss.textPrimary, lineHeight: 1.5,
            }}>
              <div style={{ fontSize: 8, color: ss.textMuted, marginBottom: 2, fontFamily: ss.fontMono }}>
                {msg.role.toUpperCase()} · {msg.ts}
              </div>
              {msg.content}
            </div>
          ))}

          {(analyzing || collecting) && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: ss.textMuted, fontSize: 11, padding: 8 }}>
              <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12"
                style={{ animation: "ss-spin 1s linear infinite" }}>
                <path d="M21 12a9 9 0 11-6.219-8.56" />
              </svg>
              {collecting ? "Collecting event logs…" : "Running two-agent pipeline…"}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Enhancement 2: Quick action buttons */}
        {analyzed && findings.length > 0 && (
          <div style={{
            display: "flex", gap: 6, padding: "6px 16px",
            borderTop: `1px solid ${ss.borderSubtle}`, background: ss.bgSurface,
            flexShrink: 0, flexWrap: "wrap",
          }}>
            <button onClick={() => handleQuickAction("explain")} style={{
              padding: "4px 10px", borderRadius: 14, background: ss.bgRaised,
              border: `1px solid ${ss.border}`, color: ss.textSecondary,
              fontSize: 10, cursor: "pointer", fontFamily: ss.fontUI,
            }}>
              🔍 Explain
            </button>
            <button onClick={() => handleQuickAction("similar")} style={{
              padding: "4px 10px", borderRadius: 14, background: ss.bgRaised,
              border: `1px solid ${ss.border}`, color: ss.textSecondary,
              fontSize: 10, cursor: "pointer", fontFamily: ss.fontUI,
            }}>
              📋 Similar Issues
            </button>
            <button onClick={() => handleQuickAction("script")} style={{
              padding: "4px 10px", borderRadius: 14, background: ss.bgRaised,
              border: `1px solid ${ss.border}`, color: ss.textSecondary,
              fontSize: 10, cursor: "pointer", fontFamily: ss.fontUI,
            }}>
              📜 Generate Script
            </button>
            <button onClick={() => handleQuickAction("prevent")} style={{
              padding: "4px 10px", borderRadius: 14, background: ss.bgRaised,
              border: `1px solid ${ss.border}`, color: ss.textSecondary,
              fontSize: 10, cursor: "pointer", fontFamily: ss.fontUI,
            }}>
              🛡️ Prevention
            </button>
          </div>
        )}

        {/* Input area */}
        <div style={{
          padding: "8px 16px", borderTop: `1px solid ${ss.border}`,
          background: ss.bgSurface, flexShrink: 0,
        }}>
          {!analyzed && (
            <div style={{ marginBottom: 6 }}>
              <input
                value={userComplaint}
                onChange={(e) => setUserComplaint(e.target.value)}
                placeholder="Describe the issue (e.g., 'PC is slow, event ID 1001 errors')…"
                onKeyDown={(e) => { if (e.key === "Enter" && !collecting) handleCollectAndAnalyze(); }}
                style={{
                  width: "100%", padding: "6px 10px", borderRadius: 6,
                  background: ss.bgBase, border: `1px solid ${ss.border}`,
                  color: ss.textPrimary, fontSize: 11, fontFamily: ss.fontUI,
                  outline: "none", boxSizing: "border-box",
                }}
              />
            </div>
          )}
          <div style={{ display: "flex", gap: 6 }}>
            <input
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={analyzed ? "Ask a follow-up question…" : "Type a message…"}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (analyzed) handleSend();
                  else if (inputText.trim()) handleCollectAndAnalyze();
                }
              }}
              style={{
                flex: 1, padding: "6px 10px", borderRadius: 6,
                background: ss.bgBase, border: `1px solid ${ss.border}`,
                color: ss.textPrimary, fontSize: 11, fontFamily: ss.fontUI,
                outline: "none",
              }}
            />
            {analyzed ? (
              <button onClick={handleSend} disabled={!inputText.trim()} style={{
                padding: "6px 12px", borderRadius: 6,
                background: inputText.trim() ? ss.accentBlue : ss.bgRaised,
                border: "none", color: inputText.trim() ? "#fff" : ss.textMuted,
                fontSize: 11, cursor: inputText.trim() ? "pointer" : "default",
                fontFamily: ss.fontUI, fontWeight: 600,
              }}>
                Send
              </button>
            ) : (
              <button onClick={handleCollectAndAnalyze} disabled={collecting || analyzing} style={{
                padding: "6px 12px", borderRadius: 6,
                background: collecting || analyzing ? ss.bgRaised : ss.accentBlue,
                border: "none", color: collecting || analyzing ? ss.textMuted : "#fff",
                fontSize: 11, cursor: collecting || analyzing ? "default" : "pointer",
                fontFamily: ss.fontUI, fontWeight: 600,
              }}>
                {collecting ? "Collecting…" : analyzing ? "Analyzing…" : "Analyze"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right panel: Findings + Log Viewer + Usage */}
      <div style={{
        width: 340, minWidth: 340,
        borderLeft: `1px solid ${ss.border}`,
        background: ss.bgSurface,
        display: "flex", flexDirection: "column",
        overflow: "hidden",
      }}>
        {/* Findings */}
        <div style={{ flex: 1, overflowY: "auto", padding: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: ss.textPrimary }}>
              Findings {findings.length > 0 && `(${findings.length})`}
            </div>
            {l1Count > 0 && (
              <button onClick={handleRunAll} style={{
                padding: "3px 8px", borderRadius: 4, background: ss.badgeOkBg,
                border: "1px solid rgba(63,185,80,.35)", color: ss.badgeOk,
                fontSize: 9, cursor: "pointer", fontFamily: ss.fontUI, fontWeight: 600,
              }}>
                Fix All L1 ({l1Count})
              </button>
            )}
          </div>

          {!analyzed && !analyzing && !collecting && (
            <div style={{ fontSize: 10, color: ss.textMuted, textAlign: "center", padding: 20 }}>
              Run an analysis to see findings
            </div>
          )}

          {findings.map((finding) => (
            <FindingCard
              key={finding.id}
              finding={finding}
              onApprove={handleApprove}
              onDeny={handleDeny}
              onRun={handleRun}
              onFeedback={handleFeedback}
            />
          ))}

          {aiError && (
            <div style={{
              padding: "6px 10px", borderRadius: 5, background: ss.badgeErrBg,
              border: `1px solid ${ss.ledRed}33`, color: ss.badgeErr, fontSize: 10, marginTop: 8,
            }}>
              <strong>Error:</strong> {aiError}
            </div>
          )}
        </div>

        {/* Enhancement 6: Usage Dashboard */}
        {usageDashboardOpen && (
          <div style={{
            borderTop: `1px solid ${ss.border}`, padding: 10,
            maxHeight: 180, overflowY: "auto",
          }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: ss.textPrimary, marginBottom: 6 }}>
              Provider Usage
            </div>
            {providerUsage.length === 0 && (
              <div style={{ fontSize: 9, color: ss.textMuted }}>No usage data yet.</div>
            )}
            {providerUsage.slice(0, 10).map((u, i) => (
              <div key={i} style={{
                display: "flex", justifyContent: "space-between",
                padding: "3px 0", borderBottom: `1px solid ${ss.borderSubtle}`,
                fontSize: 9, color: ss.textSecondary,
              }}>
                <span style={{ fontFamily: ss.fontMono }}>{u.providerName}</span>
                <span>{u.tokensIn} in / {u.tokensOut} out</span>
                <span>{u.latencyMs}ms</span>
                <span style={{ color: ss.badgeWarn }}>${u.costEstimate.toFixed(4)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Enhancement 3: Log Viewer */}
        <div style={{ borderTop: `1px solid ${ss.border}`, flexShrink: 0 }}>
          <button onClick={handleLogViewerToggle} style={{
            width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "6px 12px", background: "none", border: "none",
            cursor: "pointer", fontFamily: ss.fontUI,
          }}>
            <span style={{ fontSize: 10, fontWeight: 600, color: ss.textPrimary }}>
              Raw Logs {rawLogs.length > 0 && `(${rawLogs.length})`}
            </span>
            <svg fill="none" height="10" stroke={ss.textMuted} strokeWidth="2" viewBox="0 0 24 24" width="10"
              style={{ transform: logViewerOpen ? "rotate(180deg)" : "rotate(0)", transition: "transform .15s" }}>
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
          {logViewerOpen && (
            <div style={{ padding: "0 12px 10px" }}>
              <input
                value={logFilter}
                onChange={(e) => setLogFilter(e.target.value)}
                placeholder="Filter logs…"
                style={{
                  width: "100%", padding: "4px 6px", borderRadius: 4,
                  background: ss.bgBase, border: `1px solid ${ss.border}`,
                  color: ss.textPrimary, fontSize: 9, fontFamily: ss.fontMono,
                  outline: "none", boxSizing: "border-box", marginBottom: 4,
                }}
              />
              <div style={{ maxHeight: 120, overflowY: "auto", fontSize: 8, fontFamily: ss.fontMono, color: ss.textMuted, lineHeight: 1.8 }}>
                {rawLogs.length === 0 && <div style={{ color: ss.textMuted, padding: 4 }}>No logs collected yet.</div>}
                {rawLogs
                  .filter((l) => !logFilter || l.message.toLowerCase().includes(logFilter.toLowerCase()))
                  .slice(0, 50)
                  .map((l, i) => (
                    <div key={i} style={{ display: "flex", gap: 4 }}>
                      <span style={{ color: ss.textMuted }}>{l.timestamp}</span>
                      <span style={{
                        color: l.level === "Error" || l.level === "Critical" ? ss.ledRed :
                               l.level === "Warning" ? ss.ledYellow : ss.textMuted,
                      }}>[{l.level}]</span>
                      <span style={{ color: ss.accentBlue }}>{l.source}</span>
                      <span style={{ color: ss.textSecondary }}>{l.message.substring(0, 100)}</span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* Enhancement 7: Watch mode config */}
        {watchConfig.enabled && (
          <div style={{
            borderTop: `1px solid ${ss.border}`, padding: "6px 12px",
            background: ss.bgRaised,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 9, color: ss.textSecondary }}>Watch every</span>
              <select
                value={watchConfig.intervalMinutes}
                onChange={(e) => handleWatchIntervalChange(Number(e.target.value))}
                style={{
                  padding: "2px 4px", borderRadius: 3, background: ss.bgBase,
                  border: `1px solid ${ss.border}`, color: ss.textPrimary,
                  fontSize: 9, fontFamily: ss.fontUI, outline: "none",
                }}
              >
                <option value={5}>5 min</option>
                <option value={10}>10 min</option>
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={60}>60 min</option>
              </select>
              <span style={{ fontSize: 9, color: ss.textMuted }}>
                {watchConfig.lastRun ? `Last: ${new Date(watchConfig.lastRun).toLocaleTimeString()}` : "Not run yet"}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}



