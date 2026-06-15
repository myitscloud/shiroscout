// src/lib/terminal-reporter.ts
//
// Lightweight singleton module — bridges runPs() (non-React) into the
// TerminalContext (React). TerminalProvider wires the reporter on mount,
// and runPs() calls startTerminalEntry/reportToTerminal/failTerminalEntry
// after every PowerShell command execution.
//
// Extracted here to avoid circular imports between tauri-commands.ts
// and terminal-context.tsx.

import type { PsResult } from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────

interface TerminalReporter {
  startEntry(command: string, page: string): string;
  finishEntry(id: string, result: PsResult): void;
  failEntry(id: string, errMsg: string): void;
}

let _reporter: TerminalReporter | null = null;

/** Wire the reporter (called by TerminalProvider on mount). */
export function setTerminalReporter(reporter: TerminalReporter | null) {
  _reporter = reporter;
}

/** Run a command and auto-report the result to the central terminal panel. */
export async function runWithTerminalReporting(
  command: string,
  execute: () => Promise<PsResult>,
): Promise<PsResult> {
  const id = _reporter?.startEntry(command, "global") ?? null;
  try {
    const result = await execute();
    if (id && _reporter) {
      _reporter.finishEntry(id, buildStyledResult(result, command));
    }
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (id && _reporter) _reporter.failEntry(id, msg);
    throw err;
  }
}

/** Build the styled [RUN]/[OUT]/[OK]/[ERR]/[WARN] formatted PsResult
 *  that the TerminalPanel color-codes per line. */
export function buildStyledResult(result: PsResult, command: string): PsResult {
  const lines: string[] = [];
  lines.push(`[RUN]  ${command.substring(0, 90)}${command.length > 90 ? "…" : ""}`);
  if (result.stdout) {
    result.stdout
      .split("\n")
      .filter(Boolean)
      .slice(0, 20)
      .forEach((l) => lines.push(`[OUT]  ${l.trim()}`));
  }
  if (result.stderr) {
    result.stderr
      .split("\n")
      .filter(Boolean)
      .slice(0, 8)
      .forEach((l) => lines.push(`[WARN] ${l.trim()}`));
  }
  if (result.success) {
    lines.push(`[OK]   completed (${result.duration_ms}ms) · exit ${result.exit_code}`);
  } else {
    lines.push(`[ERR]  failed (${result.duration_ms}ms) · exit ${result.exit_code}`);
  }
  return { ...result, stdout: lines.join("\n"), stderr: "" };
}