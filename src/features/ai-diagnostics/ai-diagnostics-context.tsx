/**
 * AiDiagnosticsContext — React context that lifts AI Diagnostics state
 * above the router <Outlet> so findings, messages, and run state survive
 * page navigation. The AI Diagnostics page reads/writes through this context
 * instead of local useState.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import {
  aiAnalyzeSession,
  aiChat,
  collectDiagnosticEvents,
  executeFix,
  runPs,
} from "@/lib/tauri-commands";
import {
  loadIntentLibrary,
  matchIntent,
  formatMatchMessage,
  buildAugmentedSystemPrompt,
  AI_GREETING,
} from "@/lib/intent-matcher";
import type { IntentLibrary } from "@/lib/intent-matcher";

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
  /** The fix_id from the intent library when this message suggests a Quick Fix */
  fixId?: string;
  /** Human-readable button name for the suggested fix */
  fixLabel?: string;
}

interface AiDiagnosticsContextValue {
  findings: AiFinding[];
  messages: ChatMessage[];
  analyzed: boolean;
  collecting: boolean;
  analyzing: boolean;
  aiError: string | null;
  inputText: string;
  handleCollectAndAnalyze: () => Promise<void>;
  handleSend: () => Promise<void>;
  handleApprove: (id: string) => void;
  handleDeny: (id: string) => void;
  handleRun: (id: string) => Promise<void>;
  /** Run a Quick Fix directly by its fix_id (from intent library match) */
  handleQuickRun: (fixId: string, fixLabel: string) => Promise<void>;
  setInputText: (v: string) => void;
  setAiError: (v: string | null) => void;
}

const AiDiagnosticsContext = createContext<AiDiagnosticsContextValue | null>(
  null
);

export function useAiDiagnostics() {
  const ctx = useContext(AiDiagnosticsContext);
  if (!ctx)
    throw new Error(
      "useAiDiagnostics must be used within AiDiagnosticsProvider"
    );
  return ctx;
}

// ─── Parse AI response JSON into AiFinding[] ──────────────────
function parseAiFindings(raw: { remediation_steps?: unknown; error_codes?: unknown; root_cause_category?: unknown; confidence?: unknown; timestamp_first_failure?: unknown; additional_context?: unknown }): AiFinding[] {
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

const ts = () =>
  new Date().toLocaleTimeString("en-US", { hour12: false });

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
  const [intentLib, setIntentLib] = useState<IntentLibrary | null>(null);

  // Load intent library and inject greeting on mount
  useEffect(() => {
    loadIntentLibrary().then((lib) => {
      setIntentLib(lib);
      if (lib.commands.length > 0 && messages.length === 0) {
        setMessages([{
          role: "assistant",
          content: AI_GREETING,
          ts: ts(),
        }]);
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
      const parsedFindings = parseAiFindings(raw);

      setFindings(parsedFindings);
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
          content: `Analysis complete for ${pcName}. I found **${parsedFindings.length} issues**: ${l1} safe L1 auto-fixes and ${l2} items requiring your review (L2+). See the findings panel for details and exact PowerShell commands.\n\n💡 **Try describing an issue like:**\n• "I am using a web browser and cannot get to Google.com"\n• "My printer is frozen"\n• "I can't connect to the internet but I'm on WiFi"\n• "Windows updates keep failing to install"\n\nI'll find the right automated tool to fix it.`,
          ts: ts(),
        },
      ]);
    } catch (err) {
      setCollecting(false);
      setAnalyzing(false);
      setAiError(
        err instanceof Error ? err.message : String(err)
      );
      addLog("log-err", `[AI] Diagnostic failed: ${err}`);
      setMessages((p) => [
        ...p,
        {
          role: "system",
          content: `Error: ${
            err instanceof Error ? err.message : String(err)
          }`,
          ts: ts(),
        },
      ]);
    }
  }, [pcName, env, addLog]);

  // ── Helper: scan LLM response for known button names ──────────
  function findFixInResponse(text: string): { fixId?: string; fixLabel?: string } {
    if (!intentLib) return {};
    for (const cmd of intentLib.commands) {
      if (text.includes(cmd.buttonName)) {
        return { fixId: cmd.id, fixLabel: cmd.buttonName };
      }
    }
    return {};
  }

  // Chat send — checks local intent library first, falls back to LLM
  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!(text && analyzed)) return;
    setInputText("");

    setMessages((p) => [...p, { role: "user", content: text, ts: ts() }]);
    addLog("log-ai", `[AI] Query: "${text.substring(0, 50)}"`);

    // Step A: Try local intent matching first (RAG)
    if (intentLib && intentLib.commands.length > 0) {
      const outcome = matchIntent(text, intentLib);
      const matchMsg = formatMatchMessage(outcome);

      if (matchMsg) {
        addLog("log-ai", `[AI] Intent match: ${outcome.type} confidence`);
        // Tag the message with fixId/fixLabel from the top result (any match type)
        const topResult = outcome.type === "high"
          ? outcome.result
          : (outcome.results.length > 0 ? outcome.results[0] : undefined);
        const fixId = topResult?.command.id;
        const fixLabel = topResult?.command.buttonName;
        setMessages((p) => [
          ...p,
          { role: "assistant", content: matchMsg, ts: ts(), fixId, fixLabel },
        ]);
        return; // Local match — no LLM call needed
      }

      // No high-confidence match — try LLM with augmented prompt
      if (outcome.type === "none" && outcome.results.length > 0) {
        const weakMatches = outcome.results
          .map(
            (r) =>
              `- ${r.command.buttonName} (${r.command.category}, score ${Math.round(r.score * 100)}%)`
          )
          .join("\n");

        const augmentedPrompt = buildAugmentedSystemPrompt(
          intentLib,
          CHAT_SYSTEM_PROMPT
        );

        try {
          const findingsContext =
            findings.length > 0
              ? `\n\nCurrent findings for ${pcName}:\n${findings
                  .map((f) => `- [${f.level}] ${f.title} (confidence: ${f.confidence}%)`)
                  .join("\n")}`
              : "";

          const response = await aiChat(
            augmentedPrompt,
            `${text}\n\nLow-confidence local matches (use ONLY if relevant):\n${weakMatches}${findingsContext}`
          );
          const { fixId, fixLabel } = findFixInResponse(response);
          setMessages((p) => [
            ...p,
            { role: "assistant", content: response, ts: ts(), fixId, fixLabel },
          ]);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setMessages((p) => [...p, { role: "system", content: `Chat error: ${msg}`, ts: ts() }]);
          addLog("log-err", `[AI] Chat error: ${msg}`);
        }
        return;
      }
    }

    // Step B: No intent library or no matches — full LLM fallback
    try {
      const findingsContext =
        findings.length > 0
          ? `\n\nCurrent findings for ${pcName}:\n${findings
              .map((f) => `- [${f.level}] ${f.title} (confidence: ${f.confidence}%)`)
              .join("\n")}`
          : "";

      const systemPrompt = intentLib
        ? buildAugmentedSystemPrompt(intentLib, CHAT_SYSTEM_PROMPT)
        : CHAT_SYSTEM_PROMPT;

      const response = await aiChat(systemPrompt, `${text}${findingsContext}`);
      const { fixId, fixLabel } = findFixInResponse(response);
      setMessages((p) => [
        ...p,
        { role: "assistant", content: response, ts: ts(), fixId, fixLabel },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((p) => [...p, { role: "system", content: `Chat error: ${msg}`, ts: ts() }]);
      addLog("log-err", `[AI] Chat error: ${msg}`);
    }
  }, [inputText, analyzed, findings, pcName, addLog, intentLib]);

  // Approve / deny
  const handleApprove = useCallback(
    (id: string) => {
      setFindings((p) =>
        p.map((f) =>
          f.id === id ? { ...f, approveState: "approved" as const } : f
        )
      );
      const f = findings.find((f) => f.id === id);
      if (f)
        addLog(
          "log-warn",
          `[AI] ${f.level} fix approved by technician: ${f.title}`
        );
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
      if (f) addLog("log-info", `[AI] Fix skipped: ${f.title}`);
    },
    [findings, addLog]
  );

  // Run fix — real PowerShell execution via Tauri (1 hour timeout)
  const handleRun = useCallback(
    async (id: string) => {
      const finding = findings.find((f) => f.id === id);
      if (!finding || !finding.command) return;

      setFindings((p) =>
        p.map((f) =>
          f.id === id ? { ...f, approveState: "running" as const } : f
        )
      );
      addLog("log-info", `[AI] Running fix: ${finding.title}`);
      addLog(
        "log-info",
        `[AI] PS> ${finding.command.substring(0, 60)}…`
      );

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

  // Quick Run — executes a fix directly by fix_id (from chat intent match)
  const handleQuickRun = useCallback(
    async (fixId: string, fixLabel: string) => {
      addLog("log-info", `[AI] Chat Quick Run: ${fixLabel}`);
      setMessages((prev) => [
        ...prev,
        { role: "system", content: `Running: **${fixLabel}**…`, ts: ts() },
      ]);

      try {
        const result = await executeFix(fixId);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `✓ **${fixLabel}** completed successfully.\n\n${result.substring(0, 200)}`, ts: ts() },
        ]);
        addLog("log-ok", `[AI] Chat Quick Run completed: ${fixLabel}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setMessages((prev) => [
          ...prev,
          { role: "system", content: `✗ **${fixLabel}** failed: ${msg}`, ts: ts() },
        ]);
        addLog("log-err", `[AI] Chat Quick Run failed: ${fixLabel} — ${msg}`);
      }
    },
    [addLog]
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
    handleQuickRun,
    setInputText,
    setAiError,
  };

  return (
    <AiDiagnosticsContext.Provider value={value}>
      {children}
    </AiDiagnosticsContext.Provider>
  );
}