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
import { resolveFixId } from "@/lib/fix-catalog";
import {
  aiChat,
  type HealthFinding,
  type RcaResult,
  rcaQuickScan,
  runHealthSnapshot,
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

export interface AiDiagnosticsContextValue {
  aiError: string | null;
  analyzed: boolean;
  analyzing: boolean;
  collecting: boolean;
  findings: AiFinding[];
  handleApprove: (id: string) => void;
  handleCollectAndAnalyze: () => Promise<void>;
  handleDeny: (id: string) => void;
  handleRun: (id: string) => Promise<void>;
  handleRunAll: () => Promise<void>;
  handleSend: () => Promise<void>;
  inputText: string;
  messages: ChatMessage[];
  setAiError: (v: string | null) => void;
  setAnalyzed: (v: boolean) => void;
  setAnalyzing: (v: boolean) => void;
  setCollecting: (v: boolean) => void;
  setFindings: (f: AiFinding[] | ((prev: AiFinding[]) => AiFinding[])) => void;
  setInputText: (v: string) => void;
  setMessages: (
    m: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])
  ) => void;
  setUserComplaint: (v: string) => void;
  userComplaint: string;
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

const CHAT_SYSTEM_PROMPT =
  "You are ShiroAI, an expert Windows IT support assistant embedded in ShiroScout. " +
  "You help technicians diagnose Windows PC issues by analyzing event logs and " +
  "suggesting PowerShell remediation commands.\n\n" +
  "CONVERSATION RULES:\n" +
  "- You may reference ANY authoritative web resource (Microsoft Docs, TechNet, " +
  "  Stack Overflow, etc.) and include URLs. Freely cite KB articles.\n" +
  "- For EXECUTABLE PowerShell commands, you MUST use fixIds from the KNOWN FIX " +
  "  IDS list below. Mention the fixId by name (e.g. 'use restart_spooler'). " +
  "  Never invent or fabricate cmdlets.\n" +
  "- If no known fix matches, say so — provide a URL reference for the solution " +
  "  but do NOT make up commands.\n" +
  "- Keep answers concise and practical.\n\n" +
  "KNOWN FIX IDS (mention these by name for executable commands):\n" +
  "  flush_dns, release_renew_ip, flush_arp, restart_nic, reset_winsock,\n" +
  "  reset_tcpip, sfc_scan, dism_health, chkdsk, repair_wmi,\n" +
  "  reset_windows_update, restart_spooler, clear_print_queue,\n" +
  "  renew_kerberos, register_dlls, reset_ie,\n" +
  "  clear_temp, empty_recycle_bin, clear_prefetch, disk_cleanup";

const ts = () => new Date().toLocaleTimeString("en-US", { hour12: false });

// Deduplicate findings by fixId
function dedupeFindings(findings: AiFinding[]): AiFinding[] {
  const seen = new Set<string>();
  return findings.filter((f) => {
    if (seen.has(f.title)) {
      return false;
    }
    seen.add(f.title);
    return true;
  });
}

// ─── Provider ─────────────────────────────────────────────────
export function AiDiagnosticsProvider({ children }: { children: ReactNode }) {
  const { pcName, env, addLog } = useEnvironment();

  const [findings, setFindings] = useState<AiFinding[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [userComplaint, setUserComplaint] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto scroll chat when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ─── Parse RcaResult findings into AiFinding[] ──────────────
  const parseRcaFindings = useCallback((rcaResult: RcaResult): AiFinding[] => {
    const result: AiFinding[] = [];
    for (const finding of rcaResult.findings) {
      const level = (["L1", "L2", "L3", "L4"] as FixLevel[]).includes(
        finding.severity as FixLevel
      )
        ? (finding.severity as FixLevel)
        : "L2";

      const confidence = Math.round(finding.confidence * 100);

      if (finding.fixCommands.length > 0) {
        finding.fixCommands.forEach((cmd) => {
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
  }, []);

  // ─── Two-agent pipeline: Triage → RCA ───────────────────────
  const handleCollectAndAnalyze = useCallback(async () => {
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
      } catch {
        // non-blocking — proceed without health data
      }

      const failedHealth = healthFindings.filter((h) => !h.passed);
      const healthContext =
        failedHealth.length > 0
          ? `\n\nHEALTH SNAPSHOT (auto-detected issues):\n${failedHealth.map((h) => `- ${h.title}: ${h.description} [fixId: ${h.fixId || "none"}]`).join("\n")}`
          : "";

      // Build health AiFindings for the findings panel
      // IMPORTANT: Resolve fixId to actual PowerShell command so runPs() doesn't
      // receive a fix_id name (e.g. "reset_windows_update") as a command.
      const healthAiFindings: AiFinding[] = failedHealth.map((h, idx) => {
        const [resolvedCmd] = h.fixId ? resolveFixId(h.fixId) : ["", ""];
        return {
          id: `health-${h.fixId || "warning"}-${idx}`,
          level:
            h.severity === "L1" ||
            h.severity === "L2" ||
            h.severity === "L3" ||
            h.severity === "L4"
              ? (h.severity as FixLevel)
              : "L2",
          confidence: 100,
          title: `[HEALTH] ${h.title}`,
          summary: h.description,
          command: resolvedCmd || h.fixId, // prefer resolved command, fallback to fixId
          eventIds: [],
          approveState: "pending" as const,
        };
      });

      // Inject health context into the user complaint for the LLM
      const enrichedComplaint = `${complaint}${healthContext}`;

      // Run the two-agent pipeline (Triage + RCA)
      const rcaResult = await rcaQuickScan(24, enrichedComplaint || undefined);

      // Parse RCA findings into AiFinding[]
      const parsedFindings = parseRcaFindings(rcaResult);

      // Merge: health findings first, then RCA findings
      setFindings([...healthAiFindings, ...parsedFindings]);
      setAnalyzing(false);
      setAnalyzed(true);

      const l1 = parsedFindings.filter((f) => f.level === "L1").length;
      const l2 = parsedFindings.filter((f) => f.level !== "L1").length;

      addLog(
        "log-ai",
        `[AI] RCA complete — ${parsedFindings.length} findings (${l1} L1, ${l2} L2+) in ${rcaResult.rcaDurationMs}ms using ${rcaResult.modelUsed}`
      );

      // Build a rich message with triage summary + findings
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
        {
          role: "system",
          content: `Error: ${err instanceof Error ? err.message : String(err)}`,
          ts: ts(),
        },
      ]);
    }
  }, [pcName, env, addLog, userComplaint, parseRcaFindings]);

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

      // Add the chat text to the message list
      setMessages((p) => [
        ...p,
        { role: "assistant", content: response.content, ts: ts() },
      ]);

      // If the LLM response included valid fixIds, surface them in the findings panel
      if (response.fixCommands.length > 0) {
        const chatFindings: AiFinding[] = response.fixCommands.map(
          (cmd, idx) => ({
            id: `chat-${ts().replace(/:/g, "")}-${idx}`,
            level: "L1" as FixLevel,
            confidence: 100,
            title: cmd.fixId,
            summary: cmd.description,
            command: cmd.command,
            eventIds: [],
            approveState: "pending" as const,
          })
        );
        setFindings((p) => dedupeFindings([...p, ...chatFindings]));
      }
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
      // Mark as running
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
  }, [findings, addLog]);

  const value: AiDiagnosticsContextValue = {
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
    handleCollectAndAnalyze,
    handleSend,
    handleApprove,
    handleDeny,
    handleRun,
    handleRunAll,
    setInputText,
    setAiError,
  };

  return (
    <AiDiagnosticsContext.Provider value={value}>
      {children}
    </AiDiagnosticsContext.Provider>
  );
}
