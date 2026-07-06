// src/features/terminal-console/terminal-console.tsx
// Interactive PowerShell terminal embedded in ShiroScout.
// Supports command history, remote target, built-in commands, and auto-scroll.

import { useCallback, useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { useTerminal } from "@/features/terminal/terminal-context";
import { listCatalogCommands, runPs } from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────

interface ConsoleEntry {
  exitCode?: number;
  id: number;
  text: string;
  timestamp: string;
  type: "input" | "output" | "error" | "system" | "info";
}

// ─── Built-in commands ────────────────────────────────────────

const BUILTIN_COMMANDS: Record<string, (args: string[]) => string> = {
  help: () =>
    [
      "ShiroScout PS Console — Built-in Commands",
      "",
      "  help          Show this help message",
      "  cmds          List all approved PowerShell commands",
      "  clear / cls   Clear the terminal",
      "  history       Show command history",
      "  whoami        Display current user",
      "  date          Show current date/time",
      "  ver           Show PowerShell version info",
      "",
      "All other input is executed as PowerShell on the target machine.",
      "Use the remote toggle to switch between local and remote execution.",
    ].join("\n"),
  history: () => "(use the history command from the terminal)",
  whoami: () => "shiroscout\\technician",
  date: () => new Date().toLocaleString(),
  ver: () => "ShiroScout PS Console v1.0.0 (PowerShell 7+)",
};

// ─── Cmds handler (async, triggers on "cmds" in execute flow) ──

const SCRIPT_MAX_LINE = 95;

async function handleCmdsCommand(
  addEntry: (e: { type: ConsoleEntry["type"]; text: string }) => void
) {
  try {
    const catalog = await listCatalogCommands();
    const lines: string[] = [
      `ShiroScout Approved Commands (${catalog.length} total)`,
      "",
    ];
    for (const c of catalog) {
      const idx = catalog.indexOf(c) + 1;
      const num = String(idx).padStart(2);
      lines.push(
        `  ${num}. ${c.name.padEnd(30)} [${c.category}]  ⏱ ${c.timeout_secs}s`
      );
      // Print the full script — split by semicolons into logical segments,
      // then word-wrap each segment to SCRIPT_MAX_LINE with hanging indent.
      const parts = c.script
        .trim()
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean);
      for (let pi = 0; pi < parts.length; pi++) {
        let chunk = parts[pi];
        while (chunk.length > 0) {
          // Try to break at a space boundary
          let cut = SCRIPT_MAX_LINE;
          if (chunk.length > SCRIPT_MAX_LINE) {
            const space = chunk.lastIndexOf(" ", SCRIPT_MAX_LINE);
            if (space > SCRIPT_MAX_LINE / 2) {
              cut = space;
            }
          }
          const segment = chunk.slice(0, cut).trim();
          lines.push(`       ${segment}`);
          chunk = chunk.slice(cut).trim();
        }
        // Add semicolons between parts for valid PS syntax when copy-pasted
        if (pi < parts.length - 1) {
          const last = lines[lines.length - 1];
          if (last && !last.endsWith(";")) {
            lines[lines.length - 1] = `${last};`;
          }
        }
      }
      lines.push("");
    }
    lines.push(
      "Copy the PowerShell block under any command and paste it into the console to run."
    );
    addEntry({ type: "output", text: lines.join("\n") });
  } catch (e) {
    addEntry({
      type: "error",
      text: `Failed to load command catalog: ${String(e)}`,
    });
  }
}

// ─── Terminal Console Component ───────────────────────────────

export default function TerminalConsole() {
  const { pcName, addLog } = useEnvironment();
  const { startEntry, finishEntry, failEntry } = useTerminal();
  const [entries, setEntries] = useState<ConsoleEntry[]>([
    {
      id: 0,
      type: "system",
      text: `ShiroScout PS Console — Connected to ${pcName || "localhost"}`,
      timestamp: new Date().toLocaleTimeString(),
    },
    {
      id: 1,
      type: "info",
      text: 'Type "help" for available commands. Press ↑/↓ for history.',
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [running, setRunning] = useState(false);
  const [remoteTarget, setRemoteTarget] = useState(false);
  const [targetHost, setTargetHost] = useState("");
  const [showTargetInput, setShowTargetInput] = useState(false);
  const nextId = useRef(2);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const entriesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new entries
  useEffect(() => {
    entriesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const addEntry = useCallback(
    (entry: Omit<ConsoleEntry, "id" | "timestamp">) => {
      const id = nextId.current++;
      setEntries((prev) => [
        ...prev,
        { ...entry, id, timestamp: new Date().toLocaleTimeString() },
      ]);
    },
    []
  );

  const executeCommand = useCallback(
    async (cmd: string) => {
      const trimmed = cmd.trim();
      if (!trimmed) {
        return;
      }

      // Add to history
      setHistory((prev) => [...prev, trimmed]);
      setHistoryIdx(-1);

      // Add input entry
      addEntry({ type: "input", text: `> ${trimmed}` });

      // Check built-in commands
      const parts = trimmed.split(/\s+/);
      const cmdName = parts[0].toLowerCase();
      const args = parts.slice(1);

      if (cmdName === "clear" || cmdName === "cls") {
        setEntries([]);
        return;
      }

      if (cmdName === "history") {
        const result = history.length
          ? history.map((c, i) => `  ${i + 1}.  ${c}`).join("\n")
          : "(no commands in history)";
        addEntry({ type: "output", text: result });
        return;
      }

      if (cmdName === "cmds") {
        await handleCmdsCommand(addEntry);
        return;
      }

      if (BUILTIN_COMMANDS[cmdName]) {
        const result = BUILTIN_COMMANDS[cmdName](args);
        addEntry({ type: "output", text: result });
        return;
      }

      // Execute via PowerShell
      setRunning(true);
      const target = remoteTarget && targetHost ? targetHost : undefined;
      const page = "terminal-console";

      const entryId = startEntry(trimmed, page);

      try {
        const result = await runPs(trimmed, target, 60);
        finishEntry(entryId, result);

        if (result.stdout) {
          addEntry({ type: "output", text: result.stdout.trimEnd() });
        }
        if (result.stderr) {
          addEntry({ type: "error", text: result.stderr.trimEnd() });
        }
        addEntry({
          type: "system",
          text: `Exit code: ${result.exit_code} (${result.duration_ms}ms)`,
          exitCode: result.exit_code,
        });
        addLog(
          result.success ? "log-ok" : "log-err",
          `[PS] ${trimmed} → exit ${result.exit_code} (${result.duration_ms}ms)`
        );
      } catch (e) {
        const errMsg = String(e);
        addEntry({ type: "error", text: errMsg });
        failEntry(entryId, errMsg);
        addLog("log-err", `[PS] ${trimmed} → ${errMsg}`);
      } finally {
        setRunning(false);
        inputRef.current?.focus();
      }
    },
    [
      remoteTarget,
      targetHost,
      history,
      addEntry,
      addLog,
      startEntry,
      finishEntry,
      failEntry,
    ]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !running) {
        executeCommand(input);
        setInput("");
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (history.length === 0) {
          return;
        }
        const newIdx =
          historyIdx === -1 ? history.length - 1 : Math.max(0, historyIdx - 1);
        setHistoryIdx(newIdx);
        setInput(history[newIdx]);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (historyIdx === -1) {
          return;
        }
        const newIdx = historyIdx + 1;
        if (newIdx >= history.length) {
          setHistoryIdx(-1);
          setInput("");
        } else {
          setHistoryIdx(newIdx);
          setInput(history[newIdx]);
        }
      }
    },
    [input, running, history, historyIdx, executeCommand]
  );

  // ─── Render ─────────────────────────────────────────────────

  return (
    <div
      style={{
        fontFamily: ss.fontUI,
        color: ss.textPrimary,
        height: "100%",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <style>{`
        @keyframes blink { 50% { opacity: 0; } }
        @keyframes ss-spin { to { transform: rotate(360deg) } }
      `}</style>

      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
          flexShrink: 0,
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
              stroke={ss.accentBlue}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="18"
            >
              <polyline points="4 17 10 11 4 5" />
              <line x1="12" x2="20" y1="19" y2="19" />
            </svg>
            PowerShell Console
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Interactive PowerShell —{" "}
            {remoteTarget && targetHost
              ? `remote: ${targetHost}`
              : "local machine"}
          </div>
          <div style={{ fontSize: 10, color: ss.textMuted, marginTop: 2 }}>
            Only approved PowerShell commands are permitted. Commands are
            validated against the ShiroScout command catalog.
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {/* Remote target toggle */}
          <button
            onClick={() => {
              setShowTargetInput((p) => !p);
              if (!remoteTarget) {
                setRemoteTarget(true);
              }
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "5px 10px",
              borderRadius: 6,
              background: remoteTarget ? ss.accentBlueBg : ss.bgRaised,
              border: `1px solid ${remoteTarget ? ss.accentBlueBorder : ss.border}`,
              color: remoteTarget ? ss.accentBlue : ss.textSecondary,
              fontSize: 10,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              fontWeight: 600,
            }}
          >
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <path d="M5 12.55a11 11 0 0114.08 0" />
              <path d="M1.42 9a16 16 0 0121.16 0" />
              <path d="M8.53 16.11a6 6 0 016.95 0" />
              <line x1="12" x2="12.01" y1="20" y2="20" />
            </svg>
            {remoteTarget ? "Remote" : "Local"}
          </button>

          {/* Clear button */}
          <button
            onClick={() => setEntries([])}
            style={{
              padding: "5px 10px",
              borderRadius: 6,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
              fontSize: 10,
              cursor: "pointer",
              fontFamily: ss.fontUI,
            }}
          >
            Clear
          </button>
        </div>
      </div>

      {/* Remote target input */}
      {showTargetInput && (
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            padding: "8px 12px",
            marginBottom: 8,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            flexShrink: 0,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke={ss.textMuted}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="12"
          >
            <path d="M5 12.55a11 11 0 0114.08 0" />
            <path d="M1.42 9a16 16 0 0121.16 0" />
            <path d="M8.53 16.11a6 6 0 016.95 0" />
            <line x1="12" x2="12.01" y1="20" y2="20" />
          </svg>
          <input
            onChange={(e) => setTargetHost(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setRemoteTarget(true);
                setShowTargetInput(false);
                inputRef.current?.focus();
              }
            }}
            placeholder="Enter remote hostname or IP…"
            style={{
              flex: 1,
              background: ss.bgBase,
              border: `1px solid ${ss.border}`,
              borderRadius: 4,
              padding: "5px 8px",
              color: ss.textPrimary,
              fontSize: 11,
              fontFamily: ss.fontMono,
              outline: "none",
            }}
            value={targetHost}
          />
          <button
            onClick={() => {
              setRemoteTarget(true);
              setShowTargetInput(false);
              inputRef.current?.focus();
            }}
            style={{
              padding: "4px 10px",
              borderRadius: 4,
              background: ss.accentBlueBg,
              border: `1px solid ${ss.accentBlueBorder}`,
              color: ss.accentBlue,
              fontSize: 10,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              fontWeight: 600,
            }}
          >
            Connect
          </button>
          <button
            onClick={() => {
              setShowTargetInput(false);
              setRemoteTarget(false);
              setTargetHost("");
            }}
            style={{
              padding: "4px 8px",
              borderRadius: 4,
              background: "none",
              border: `1px solid ${ss.border}`,
              color: ss.textMuted,
              fontSize: 10,
              cursor: "pointer",
              fontFamily: ss.fontUI,
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {/* Terminal output */}
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          background: "#0a0e14",
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: "10px 12px",
          overflowY: "auto",
          fontFamily: ss.fontMono,
          fontSize: 12,
          lineHeight: 1.6,
          minHeight: 200,
        }}
      >
        {entries.map((entry) => (
          <div
            key={entry.id}
            style={{
              color:
                entry.type === "input"
                  ? ss.accentBlue
                  : entry.type === "error"
                    ? ss.badgeErr
                    : entry.type === "system"
                      ? ss.textMuted
                      : entry.type === "info"
                        ? ss.badgeInfo
                        : "#e5e5e6",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              marginBottom: 1,
            }}
          >
            {entry.text}
          </div>
        ))}

        {/* Running indicator */}
        {running && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: ss.badgeInfo,
              marginTop: 4,
            }}
          >
            <svg
              fill="none"
              height="11"
              stroke="currentColor"
              strokeWidth="2.5"
              style={{ animation: "ss-spin .8s linear infinite" }}
              viewBox="0 0 24 24"
              width="11"
            >
              <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            Running…
          </div>
        )}

        <div ref={entriesEndRef} />
      </div>

      {/* Input bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginTop: 8,
          background: "#0a0e14",
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: "6px 10px",
          flexShrink: 0,
          paddingRight: 60,
        }}
      >
        <span
          style={{
            color: ss.ledGreen,
            fontSize: 12,
            fontFamily: ss.fontMono,
            flexShrink: 0,
          }}
        >
          {"PS>"}
        </span>
        <input
          disabled={running}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={running ? "Running…" : "Enter a PowerShell command…"}
          ref={inputRef}
          style={{
            flex: 1,
            background: "transparent",
            border: "none",
            color: ss.textPrimary,
            fontSize: 12,
            fontFamily: ss.fontMono,
            outline: "none",
          }}
          value={input}
        />
        {input && !running && (
          <button
            onClick={() => {
              executeCommand(input);
              setInput("");
            }}
            style={{
              padding: "3px 8px",
              borderRadius: 4,
              background: ss.accentBlueBg,
              border: `1px solid ${ss.accentBlueBorder}`,
              color: ss.accentBlue,
              fontSize: 10,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            Run
          </button>
        )}
      </div>
    </div>
  );
}
