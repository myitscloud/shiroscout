import { useCallback, useEffect, useRef, useState } from "react";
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

interface AiFinding {
  approveState: ApproveState;
  command: string; // exact PS command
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

// ─── Simulated AI findings ────────────────────────────────────
// In production these come from LLM analysis of collected event logs
const SIMULATED_FINDINGS: AiFinding[] = [
  {
    id: "f1",
    level: "L1",
    confidence: 98,
    title: "Print Spooler service stopped",
    summary:
      "Event ID 7034 detected 3 times in 24h. Spooler terminated unexpectedly. Safe to restart automatically.",
    command: "Restart-Service -Name Spooler -Force -Verbose",
    eventIds: [7034],
    approveState: "pending",
  },
  {
    id: "f2",
    level: "L1",
    confidence: 94,
    title: "High disk usage on C: (81%)",
    summary:
      "C: drive at 81%. Top consumers: WinSxS (12GB), Temp (1.8GB), Recycle Bin (3.2GB). Cleanup is safe.",
    command:
      "Remove-Item $env:TEMP\\* -Recurse -Force -EA 0; cleanmgr /d C: /sagerun:1",
    eventIds: [],
    approveState: "pending",
  },
  {
    id: "f3",
    level: "L2",
    confidence: 87,
    title: "Disk hardware error — Event ID 51",
    summary:
      "Paging operation error on Harddisk0. May indicate a failing drive or bad sectors. SMART check recommended before any writes.",
    command:
      "Get-PhysicalDisk | Get-StorageReliabilityCounter | Select-Object DeviceId,ReadErrorsTotal,WriteErrorsTotal,Temperature | Format-List",
    eventIds: [51],
    approveState: "pending",
  },
  {
    id: "f4",
    level: "L2",
    confidence: 82,
    title: "Multiple failed logon attempts (Event 4625)",
    summary:
      "3 failed logon attempts for 'administrator' from 192.168.1.55 in 2 minutes. Possible brute-force attempt. Consider blocking the source IP.",
    command:
      "New-NetFirewallRule -DisplayName 'Block Suspicious IP' -Direction Inbound -RemoteAddress 192.168.1.55 -Action Block",
    eventIds: [4625],
    approveState: "pending",
  },
  {
    id: "f5",
    level: "L1",
    confidence: 91,
    title: "Windows Update pending — 1 Critical patch",
    summary:
      "KB5036980 (May 2024 Cumulative Update) classified Critical. No pending reboots currently. Safe to trigger download.",
    command:
      "Get-WindowsUpdate -KBArticleID KB5036980 -AcceptAll -Download -Verbose",
    eventIds: [],
    approveState: "pending",
  },
];

// ─── Simulated AI chat responses ──────────────────────────────
function getAiResponse(input: string): string {
  const q = input.toLowerCase();
  if (q.includes("spooler") || q.includes("print")) {
    return "The Print Spooler (Event 7034) crashed 3 times in the last 24 hours. The service is currently stopped. I recommend restarting it — this is classified L1 (safe auto-fix) with 98% confidence. The exact command is shown in the findings panel.";
  }
  if (q.includes("disk") || q.includes("storage") || q.includes("drive")) {
    return "I detected two disk-related issues: C: is at 81% usage (L1 — cleanup available), and there's a hardware paging error (Event 51, L2 — needs review before action). The Event 51 could indicate a failing drive — I'd recommend running SMART checks before any large writes.";
  }
  if (
    q.includes("security") ||
    q.includes("logon") ||
    q.includes("login") ||
    q.includes("brute")
  ) {
    return "I found 3 failed logon attempts for the 'administrator' account from 192.168.1.55 within a 2-minute window. This pattern matches a brute-force attempt. This is L2 — I can generate a firewall rule to block the IP but it requires your approval first since it's a network policy change.";
  }
  if (q.includes("update") || q.includes("patch") || q.includes("kb")) {
    return "There's 1 critical Windows update pending: KB5036980 (May 2024 Cumulative Update). No reboot is currently scheduled so it's safe to trigger the download now. This is L1 — I can queue it automatically.";
  }
  if (q.includes("l1") || q.includes("l2") || q.includes("level")) {
    return "I use 4 risk levels: L1 (safe, auto-run available), L2 (moderate impact, needs your approval), L3 (high impact, senior tech required), L4 (critical/destructive, documented approval needed). For this machine I found 3 L1 fixes and 2 L2 fixes requiring your review.";
  }
  if (q.includes("summary") || q.includes("overview") || q.includes("what")) {
    return "Summary for DESKTOP-CORP01: I analyzed 200+ events across System, Application, and Security logs. Found 5 issues: 3 safe L1 auto-fixes (Spooler restart, disk cleanup, Windows Update) and 2 L2 items needing your review (disk hardware error, suspicious logon attempts). Overall health: ⚠ Fair.";
  }
  return `Analyzing logs for "${input}"… I found relevant events in the System and Security logs. Check the findings panel on the right for detailed recommendations with confidence scores and exact PowerShell commands.`;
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

      {/* PS command toggle */}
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

      {/* Action buttons */}
      {state === "pending" && (
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          {meta.autoRun ? (
            // L1 — direct run button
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
            // L2+ — approve/deny buttons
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

// ─── Main AI Diagnostics page ─────────────────────────────────
export default function AiDiagnostics() {
  const { pcName, addLog } = useEnvironment();
  const [findings, setFindings] = useState<AiFinding[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const ts = () => new Date().toLocaleTimeString("en-US", { hour12: false });

  // Auto scroll chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Collect logs + analyze
  async function handleCollectAndAnalyze() {
    setCollecting(true);
    setFindings([]);
    setAnalyzed(false);

    addLog("log-info", `[AI] Collecting event logs from ${pcName}…`);
    setMessages([
      {
        role: "system",
        content: `Starting AI diagnostic scan on ${pcName}…`,
        ts: ts(),
      },
    ]);

    // Simulate log collection
    await new Promise((r) => setTimeout(r, 800));
    addLog(
      "log-info",
      "[AI] Collected 200 events from System, Application, Security logs"
    );
    setCollecting(false);
    setAnalyzing(true);

    setMessages((p) => [
      ...p,
      {
        role: "assistant",
        content: `Collected 200 events from System, Application, and Security logs on ${pcName}. Now analyzing with AI…`,
        ts: ts(),
      },
    ]);

    // Simulate AI analysis
    await new Promise((r) => setTimeout(r, 1400));
    setFindings(SIMULATED_FINDINGS);
    setAnalyzing(false);
    setAnalyzed(true);

    const l1 = SIMULATED_FINDINGS.filter((f) => f.level === "L1").length;
    const l2 = SIMULATED_FINDINGS.filter((f) => f.level === "L2").length;

    addLog(
      "log-ai",
      `[AI] Analysis complete — ${l1} L1 auto-fixes, ${l2} L2 findings requiring review`
    );
    setMessages((p) => [
      ...p,
      {
        role: "assistant",
        content: `Analysis complete for ${pcName}. I found **${SIMULATED_FINDINGS.length} issues**: ${l1} safe L1 auto-fixes and ${l2} items requiring your review (L2+). See the findings panel for details, confidence scores, and exact PowerShell commands. Ask me anything about this machine.`,
        ts: ts(),
      },
    ]);
  }

  // Chat send
  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!(text && analyzed)) {
      return;
    }
    setInputText("");

    setMessages((p) => [...p, { role: "user", content: text, ts: ts() }]);
    addLog("log-ai", `[AI] Query: "${text.substring(0, 50)}"`);

    await new Promise((r) => setTimeout(r, 700));
    const response = getAiResponse(text);
    setMessages((p) => [
      ...p,
      { role: "assistant", content: response, ts: ts() },
    ]);
  }, [inputText, analyzed, addLog]);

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

  const handleRun = useCallback(
    async (id: string) => {
      const finding = findings.find((f) => f.id === id);
      if (!finding) {
        return;
      }

      setFindings((p) =>
        p.map((f) => (f.id === id ? { ...f, approveState: "running" } : f))
      );
      addLog("log-info", `[AI] Running fix: ${finding.title}`);
      addLog("log-info", `[AI] PS> ${finding.command.substring(0, 60)}…`);

      // Tauri: await invoke("run_ps", { cmd: finding.command })
      await new Promise((r) => setTimeout(r, 1200 + Math.random() * 600));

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
          content: `✓ Fix applied: **${finding.title}**. Command ran successfully. Result has been logged to Fix History.`,
          ts: ts(),
        },
      ]);
    },
    [findings, addLog]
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
              Collect &amp; Analyze Logs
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
