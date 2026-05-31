/**
 * AiDiagnosticsContext — React context that lifts AI Diagnostics state
 * above the router <Outlet> so findings, messages, and run state survive
 * page navigation. The AI Diagnostics page reads/writes through this context
 * instead of local useState.
 */
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useEnvironment } from "@/features/environment/use-environment";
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
  runPs,
} from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
export type FixLevel = "L1" | "L2" | "L3" | "L4";
export type ApproveState =
  | "pending"
  | "approved"
  | "denied"
  | "running"
  | "done"
  | "error";

export interface AiFinding {
  approveState: ApproveState;
  command: string;
  confidence: number;
  eventIds: number[];
  id: string;
  level: FixLevel;
  result?: string;
  summary: string;
  title: string;
}

export interface ChatMessage {
  content: string;
  role: "user" | "assistant" | "system";
  ts: string;
}

interface AiDiagnosticsContextValue {
  aiError: string | null;
  analyzed: boolean;
  analyzing: boolean;
  collecting: boolean;
  findings: AiFinding[];
  handleApprove: (id: string) => void;
  handleCollectAndAnalyze: () => Promise<void>;
  handleDeny: (id: string) => void;
  handleRun: (id: string) => Promise<void>;
  handleSend: () => Promise<void>;
  inputText: string;
  messages: ChatMessage[];
  setAiError: (v: string | null) => void;
  setInputText: (v: string) => void;
}

const AiDiagnosticsContext = createContext<AiDiagnosticsContextValue | null>(
  null
);

export function useAiDiagnostics() {
  const ctx = useContext(AiDiagnosticsContext);
  if (!ctx) {
    throw new Error(
      "useAiDiagnostics must be used within AiDiagnosticsProvider"
    );
  }
  return ctx;
}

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

  const eventIds: number[] = errorCodes
    .filter((c) => /^\d+$/.test(c))
    .map(Number);

  const findings: AiFinding[] = [];
  const summary = (raw.timestamp_first_failure as string) ?? "";
  const context = (raw.additional_context as string) ?? "";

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

const CHAT_SYSTEM_PROMPT =
  "You are ShiroAI, an expert Windows IT support assistant embedded in ShiroScout. " +
  "You help technicians diagnose Windows PC issues by analyzing event logs and " +
  "suggesting PowerShell remediation commands. Keep answers concise, practical, " +
  "and focused on actionable fixes. When you recommend a PowerShell command, " +
  "make sure it is a single copy-paste-ready line.";

const ts = () => new Date().toLocaleTimeString("en-US", { hour12: false });

// ─── Provider ─────────────────────────────────────────────────
export function AiDiagnosticsProvider({ children }: { children: ReactNode }) {
  const { pcName, env, addLog } = useEnvironment();

  const [findings, setFindings] = useState<AiFinding[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto scroll chat when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Collect real logs + analyze via multi-provider LLM
  const handleCollectAndAnalyze = useCallback(async () => {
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

      const osVersion = `Windows (${env.envType} environment${env.latency ? `, ${env.latency}ms latency` : ""})`;
      const raw = await aiAnalyzeSession(pcName, osVersion, events);
      let parsedFindings = parseAiFindings(raw);

      // ── Re-label known-safe commands as L1 (AI's hostname step inherits parent category) ──
      parsedFindings = parsedFindings.map((f) => {
        const cmd = f.command?.trim().toLowerCase() ?? "";
        if (cmd === "hostname" || cmd === "whoami") {
          return { ...f, level: "L1" as const, confidence: 100 };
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
  }, [pcName, env, addLog]);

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
        { role: "system", content: `Chat error: ${msg}`, ts: ts() },
      ]);
      addLog("log-err", `[AI] Chat error: ${msg}`);
    }
  }, [inputText, analyzed, findings, pcName, addLog]);

  // Approve / deny
  const handleApprove = useCallback(
    (id: string) => {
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
    },
    [findings, addLog]
  );

  const handleDeny = useCallback(
    (id: string) => {
      setFindings((p) =>
        p.map((f) =>
          f.id === id ? { ...f, approveState: "denied" as const } : f
        )
      );
      const f = findings.find((f) => f.id === id);
      if (f) {
        addLog("log-info", `[AI] Fix skipped: ${f.title}`);
      }
    },
    [findings, addLog]
  );

  // Run fix — real PowerShell execution via Tauri (1 hour timeout)
  const handleRun = useCallback(
    async (id: string) => {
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
          // ── Record in ticket actions accumulator ──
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
              content: `✗ Fix failed: **${finding.title}**. Error: ${
                result.stderr || "Unknown error"
              }`,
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
    },
    [findings, addLog]
  );

  const value: AiDiagnosticsContextValue = {
    findings,
    messages,
    analyzed,
    collecting,
    analyzing,
    aiError,
    inputText,
    handleCollectAndAnalyze,
    handleSend,
    handleApprove,
    handleDeny,
    handleRun,
    setInputText,
    setAiError,
  };

  return (
    <AiDiagnosticsContext.Provider value={value}>
      {children}
    </AiDiagnosticsContext.Provider>
  );
}
