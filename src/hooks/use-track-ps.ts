// src/hooks/use-track-ps.ts
//
// Convenience hook — wraps runPs() and automatically records full PsResult
// output to the global TerminalContext. Drop-in replacement for raw runPs()
// calls in any feature page.

import { useCallback } from "react";
import { useTerminal } from "@/features/terminal/terminal-context";
import { runPs, type PsResult } from "@/lib/tauri-commands";

export interface TrackPsOptions {
  target?: string;
  timeoutSecs?: number;
  page: string;
}

/**
 * Returns a `trackPs` function that calls `runPs()` AND records the result
 * to the global terminal panel. Use this instead of `runPs()` directly in
 * any feature page that wants its output visible in the Terminal panel.
 */
export function useTrackPs(opts: TrackPsOptions) {
  const { startEntry, finishEntry, failEntry } = useTerminal();

  const trackPs = useCallback(
    async (command: string): Promise<PsResult> => {
      const id = startEntry(command, opts.page);
      try {
        const result = await runPs(command, opts.target, opts.timeoutSecs);
        // Build styled output for the terminal panel — same format the old
        // inline PsPanel used, so techs see color-coded [RUN]/[OUT]/[OK]/[ERR] lines.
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
        const styled: PsResult = {
          ...result,
          stdout: lines.join("\n"),
          stderr: "",
        };
        finishEntry(id, styled);
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failEntry(id, msg);
        throw err;
      }
    },
    [opts.page, opts.target, opts.timeoutSecs, startEntry, finishEntry, failEntry]
  );

  return trackPs;
}