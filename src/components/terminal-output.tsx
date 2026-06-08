// src/components/terminal-output.tsx
//
// Shared reusable terminal output component.
// Used on every page that runs PowerShell commands to display results
// consistently. Replaces the old per-page ad-hoc mini-terminals.
//
// Props accept TerminalEntry[] from useTerminal() context.
// Styling matches the bottom-of-frame terminal-panel.tsx.

import type { TerminalEntry } from "@/features/terminal/terminal-context";
import { ss } from "@/features/shell/theme";
import { useCallback, useRef, useState } from "react";

export interface TerminalOutputProps {
  entries: TerminalEntry[];
  onClear?: () => void;
  maxHeight?: number;
}

export function TerminalOutput({ entries, onClear, maxHeight = 300 }: TerminalOutputProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  const handleCopyAll = useCallback(() => {
    const text = entries
      .map(
        (e) =>
          `[${e.ts}] [${e.status.toUpperCase()}] ${e.command}\n${e.stdout}${e.stderr ? `\n--- STDERR ---\n${e.stderr}` : ""}`
      )
      .join("\n\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [entries]);

  const runningCount = entries.filter((e) => e.status === "running").length;

  return (
    <div
      style={{
        border: "1px solid #1f2937",
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      {/* Header bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "6px 10px",
          background: ss.bgSurface,
          borderBottom: "1px solid #1f2937",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg
            fill="none"
            height="12"
            stroke={ss.textMuted}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="12"
          >
            <title>Terminal</title>
            <polyline points="4 17 10 11 4 5" />
            <line x1="12" x2="20" y1="19" y2="19" />
          </svg>
          <span style={{ fontSize: 11, fontWeight: 600, color: ss.textSecondary }}>
            Terminal
          </span>
          <span
            style={{
              fontSize: 9,
              padding: "1px 6px",
              borderRadius: 8,
              background: ss.bgRaised,
              color: ss.textMuted,
              fontFamily: ss.fontMono,
              fontWeight: 600,
            }}
          >
            {entries.length}
            {runningCount > 0 && ` · ${runningCount} running`}
          </span>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          <button
            onClick={handleCopyAll}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: 9,
              color: copied ? ss.ledGreen : ss.textMuted,
              fontFamily: ss.fontUI,
              padding: "2px 6px",
            }}
          >
            {copied ? "✓ Copied" : "Copy All"}
          </button>
          {onClear && (
            <button
              onClick={onClear}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                fontSize: 9,
                color: ss.textMuted,
                fontFamily: ss.fontUI,
                padding: "2px 6px",
              }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Entry list */}
      <div
        ref={listRef}
        style={{
          overflowY: "auto",
          maxHeight,
          background: "#0d1117",
          padding: "6px 0",
        }}
      >
        {entries.length === 0 && (
          <div
            style={{
              padding: "16px 10px",
              fontSize: 10,
              color: ss.textMuted,
              fontFamily: ss.fontMono,
              textAlign: "center",
            }}
          >
            No command output yet. Run a diagnostic to see results here.
          </div>
        )}
        {entries.map((entry) => (
          <EntryRow key={entry.id} entry={entry} />
        ))}
      </div>
    </div>
  );
}

// ─── Individual entry row ──────────────────────────────────────

function EntryRow({ entry }: { entry: TerminalEntry }) {
  const statusColor =
    entry.status === "running"
      ? ss.accentBlue
      : entry.status === "done"
        ? ss.ledGreen
        : ss.ledRed;

  return (
    <div
      style={{
        borderBottom: "1px solid #1f2937",
        padding: "6px 10px",
        fontSize: 10,
      }}
    >
      {/* Header row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginBottom: 4,
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: statusColor,
            flexShrink: 0,
            animation:
              entry.status === "running" ? "ss-spin 1s linear infinite" : undefined,
          }}
        />
        <span
          style={{
            flex: 1,
            fontFamily: ss.fontMono,
            fontSize: 10,
            color: ss.textMuted,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {entry.command}
        </span>
        <span style={{ fontFamily: ss.fontMono, fontSize: 9, color: ss.textMuted, flexShrink: 0 }}>
          {entry.ts}
        </span>
        <span style={{ fontFamily: ss.fontMono, fontSize: 9, color: ss.textMuted, flexShrink: 0 }}>
          {entry.durationMs > 0 ? `${entry.durationMs}ms` : ""}
        </span>
        {entry.status !== "running" && (
          <span
            style={{
              fontFamily: ss.fontMono,
              fontSize: 9,
              color: entry.exitCode === 0 ? ss.textMuted : ss.ledRed,
              flexShrink: 0,
            }}
          >
            exit: {entry.exitCode}
          </span>
        )}
      </div>

      {/* Stdout */}
      {entry.stdout && (
        <div
          style={{
            fontFamily: ss.fontMono,
            fontSize: 10,
            color: ss.ledGreen,
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
            lineHeight: 1.5,
            maxHeight: 100,
            overflowY: "auto",
            padding: "2px 0",
          }}
        >
          {entry.stdout}
        </div>
      )}

      {/* Stderr */}
      {entry.stderr && (
        <div
          style={{
            fontFamily: ss.fontMono,
            fontSize: 10,
            color: ss.ledRed,
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
            lineHeight: 1.5,
            maxHeight: 60,
            overflowY: "auto",
            padding: "2px 0",
            marginTop: 2,
          }}
        >
          {entry.stderr}
        </div>
      )}
    </div>
  );
}