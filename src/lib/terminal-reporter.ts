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
  failEntry(id: string, errMsg: string): void;
  finishEntry(id: string, result: PsResult): void;
  startEntry(command: string, page: string): string;
}

let _reporter: TerminalReporter | null = null;

/** Wire the reporter (called by TerminalProvider on mount). */
export function setTerminalReporter(reporter: TerminalReporter | null) {
  _reporter = reporter;
}

/** Run a command and auto-report the result to the central terminal panel. */
export async function runWithTerminalReporting(
  command: string,
  execute: () => Promise<PsResult>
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
    if (id && _reporter) {
      _reporter.failEntry(id, msg);
    }
    throw err;
  }
}

/** Build the styled [RUN]/[OUT]/[OK]/[ERR]/[WARN] formatted PsResult
 *  that the TerminalPanel color-codes per line.
 *  PREPENDS styled header to REAL stdout — preserves full command + output. */
export function buildStyledResult(result: PsResult, command: string): PsResult {
  const header: string[] = [];
  header.push(`[RUN]  ${command}`);
  if (result.stdout) {
    result.stdout
      .split("\n")
      .filter(Boolean)
      .forEach((l) => header.push(`[OUT]  ${l}`));
  }
  if (result.stderr) {
    result.stderr
      .split("\n")
      .filter(Boolean)
      .forEach((l) => header.push(`[WARN] ${l}`));
  }
  if (result.success) {
    header.push(
      `[OK]   completed (${result.duration_ms}ms) · exit ${result.exit_code}`
    );
  } else {
    header.push(
      `[ERR]  failed (${result.duration_ms}ms) · exit ${result.exit_code}`
    );
  }
  return { ...result, stdout: header.join("\n"), stderr: result.stderr };
}
