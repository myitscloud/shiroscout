// src/app/terminal-panel.tsx
//
// Global terminal output panel — sits at the bottom of the screen, shows
// full PowerShell command output from every runPs() call. Expands from
// a 34px collapsed bar to a 250px scrollable terminal.

import { useCallback, useEffect, useRef, useState } from "react";
import { useSs } from "@/features/shell/theme";
import {
  type TerminalEntry,
  useTerminal,
} from "@/features/terminal/terminal-context";

// ─── Props ─────────────────────────────────────────────────────

interface TerminalPanelProps {
  expanded: boolean;
  onToggle: () => void;
}

// ─── Single entry row ──────────────────────────────────────────

function EntryRow({ entry }: { entry: TerminalEntry }) {
  const ss = useSs();
  const [showOutput, setShowOutput] = useState(false);
  const hasOutput = entry.stdout.length > 0 || entry.stderr.length > 0;

  const statusColor =
    entry.status === "running"
      ? ss.accentBlue
      : entry.status === "done"
        ? ss.ledGreen
        : ss.ledRed;

  return (
    <div
      style={{
        borderBottom: `1px solid ${ss.borderSubtle}`,
        padding: "3px 0",
      }}
    >
      {/* Command line — always visible */}
      <div
        onClick={() => hasOutput && setShowOutput(!showOutput)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontFamily: ss.fontMono,
          fontSize: 10,
          cursor: hasOutput ? "pointer" : "default",
          userSelect: "none",
        }}
      >
        {/* Status dot */}
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: "50%",
            flexShrink: 0,
            background: statusColor,
            boxShadow:
              entry.status === "running"
                ? `0 0 4px ${ss.accentBlue}`
                : undefined,
            animation:
              entry.status === "running"
                ? "ss-pulse 1.2s ease-in-out infinite"
                : undefined,
          }}
        />

        {/* Timestamp */}
        <span style={{ color: ss.textMuted, flexShrink: 0 }}>{entry.ts}</span>

        {/* Prompt + command */}
        <span
          style={{
            color: ss.accentBlue,
            marginRight: 4,
            flexShrink: 0,
          }}
        >
          $
        </span>
        <span
          style={{
            flex: 1,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            color: entry.success ? ss.textSecondary : ss.ledRed,
          }}
        >
          {entry.command}
        </span>

        {/* Duration + exit code badge */}
        {entry.status !== "running" && (
          <span
            style={{
              fontSize: 9,
              fontFamily: ss.fontMono,
              color: entry.success ? ss.textMuted : ss.ledRed,
              flexShrink: 0,
            }}
          >
            {entry.success ? "✓" : "✗"} {entry.durationMs}ms
            {entry.exitCode !== 0 && ` (exit ${entry.exitCode})`}
          </span>
        )}

        {/* Expand arrow */}
        {hasOutput && (
          <span style={{ color: ss.textMuted, fontSize: 8, flexShrink: 0 }}>
            {showOutput ? "▾" : "▸"}
          </span>
        )}
      </div>

      {/* Expanded output */}
      {showOutput && hasOutput && (
        <div
          style={{
            marginTop: 4,
            marginLeft: 19,
            padding: "6px 8px",
            background: "#090c10",
            borderRadius: 4,
            fontFamily: ss.fontMono,
            fontSize: 10,
            lineHeight: 1.55,
            maxHeight: 180,
            overflowY: "auto",
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
          }}
        >
          {/* Color-coded lines by prefix — same style as the old inline PsPanel */}
          {entry.stdout.split("\n").map((line, i) => {
            const prefix = line.startsWith("[RUN]")
              ? "[RUN]"
              : line.startsWith("[OUT]")
                ? "[OUT]"
                : line.startsWith("[OK]")
                  ? "[OK]"
                  : line.startsWith("[ERR]")
                    ? "[ERR]"
                    : line.startsWith("[WARN]")
                      ? "[WARN]"
                      : null;
            const color =
              prefix === "[RUN]"
                ? ss.accentBlue
                : prefix === "[OUT]"
                  ? ss.ledGreen
                  : prefix === "[OK]"
                    ? ss.ledGreen
                    : prefix === "[ERR]"
                      ? ss.ledRed
                      : prefix === "[WARN]"
                        ? ss.ledYellow
                        : "#6e7681";
            return (
              <div key={i} style={{ padding: "1px 0", color }}>
                {line}
              </div>
            );
          })}
          {entry.stderr && (
            <div style={{ color: ss.ledRed, marginTop: 4 }}>{entry.stderr}</div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main panel ────────────────────────────────────────────────

export function TerminalPanel({ expanded, onToggle }: TerminalPanelProps) {
  const ss = useSs();
  const { entries, clearEntries } = useTerminal();
  const listRef = useRef<HTMLDivElement>(null);
  const [copyLabel, setCopyLabel] = useState("Copy All");

  // Auto-scroll to bottom (newest) when expanded or new entries arrive
  useEffect(() => {
    if (expanded && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [expanded, entries.length]);

  // Copy all entries to clipboard
  const copyAll = useCallback(async () => {
    const text = entries
      .map(
        (e) =>
          `[${e.ts}] $ ${e.command}\n` +
          (e.stdout ? `${e.stdout}\n` : "") +
          (e.stderr ? `[STDERR] ${e.stderr}\n` : "") +
          (e.status === "running"
            ? ""
            : `Exit ${e.exitCode} · ${e.durationMs}ms · ${e.success ? "OK" : "FAILED"}\n`)
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopyLabel("Copied!");
      setTimeout(() => setCopyLabel("Copy All"), 1500);
    } catch {
      setCopyLabel("Failed");
      setTimeout(() => setCopyLabel("Copy All"), 1500);
    }
  }, [entries]);

  const lastEntry = entries[0];
  const runningCount = entries.filter((e) => e.status === "running").length;

  const statusColor = lastEntry
    ? lastEntry.status === "running"
      ? ss.accentBlue
      : lastEntry.status === "done"
        ? ss.ledGreen
        : ss.ledRed
    : ss.textMuted;

  return (
    <div
      style={{
        flex: expanded ? "0 0 250px" : "0 0 34px",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        background: ss.bgSurface,
        borderTop: `1px solid ${ss.border}`,
        overflow: "hidden",
        transition: "flex .2s ease",
        fontFamily: ss.fontUI,
      }}
    >
      <style>
        {"@keyframes ss-pulse { 0%,100%{opacity:1} 50%{opacity:.4} }"}
      </style>

      {/* ── Header row — always visible ── */}
      <div
        onClick={onToggle}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 14px",
          height: ss.logBarH,
          cursor: "pointer",
        }}
      >
        {/* Terminal icon */}
        <svg
          fill="none"
          height="13"
          stroke={ss.accentBlue}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="13"
        >
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" x2="20" y1="19" y2="19" />
        </svg>

        <span
          style={{ fontSize: 11, color: ss.textSecondary, fontWeight: 500 }}
        >
          Terminal
        </span>

        {/* Entry count */}
        {entries.length > 0 && (
          <span
            style={{
              fontSize: 9,
              fontFamily: ss.fontMono,
              color: ss.textMuted,
              background: ss.bgActive,
              borderRadius: 3,
              padding: "1px 5px",
            }}
          >
            {entries.length}
          </span>
        )}

        {/* Running indicator */}
        {runningCount > 0 && (
          <span
            style={{
              fontSize: 9,
              fontFamily: ss.fontMono,
              color: ss.accentBlue,
            }}
          >
            ● {runningCount} running
          </span>
        )}

        {/* Last command preview */}
        {lastEntry && (
          <span
            style={{
              marginLeft: 8,
              fontFamily: ss.fontMono,
              fontSize: 10,
              color: statusColor,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              flex: 1,
            }}
          >
            $ {lastEntry.command.slice(0, 80)}
            {lastEntry.command.length > 80 ? "…" : ""}
          </span>
        )}

        {/* Toggle arrow */}
        <span
          style={{
            marginLeft: "auto",
            fontFamily: ss.fontMono,
            fontSize: 10,
            color: ss.textMuted,
            flexShrink: 0,
          }}
        >
          {expanded ? "▼ collapse" : "▲ expand"}
        </span>
      </div>

      {/* ── Expanded toolbar + entry list ── */}
      {expanded && (
        <>
          {/* Toolbar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "4px 14px",
              borderBottom: `1px solid ${ss.borderSubtle}`,
            }}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                copyAll();
              }}
              style={{
                fontSize: 10,
                padding: "2px 8px",
                borderRadius: 4,
                background: ss.bgActive,
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
              type="button"
            >
              {copyLabel}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                clearEntries();
              }}
              style={{
                fontSize: 10,
                padding: "2px 8px",
                borderRadius: 4,
                background: ss.bgActive,
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
              type="button"
            >
              Clear
            </button>
            <span
              style={{
                marginLeft: "auto",
                fontSize: 9,
                color: ss.textMuted,
                fontFamily: ss.fontMono,
              }}
            >
              {entries.length} entry{entries.length === 1 ? "y" : "ies"} · click
              command to expand output
            </span>
          </div>

          {/* Entry list */}
          <div
            className="ss-selectable"
            ref={listRef}
            style={{
              padding: "4px 14px 8px",
              overflowY: "auto",
              maxHeight: 250 - ss.logBarH - 28,
              fontFamily: ss.fontMono,
            }}
          >
            {entries.length === 0 && (
              <div
                style={{
                  color: ss.textMuted,
                  fontSize: 10,
                  padding: "8px 0",
                }}
              >
                No terminal entries yet — run a PowerShell command to see output
                here.
              </div>
            )}
            {entries.map((entry) => (
              <EntryRow entry={entry} key={entry.id} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
