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
  /** Optional external logger called on success or error (feeds Activity Log bar). */
  addLog?: (level: string, msg: string) => void;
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
        finishEntry(id, result);
        if (opts.addLog) {
          const summary = result.stdout.slice(0, 80).replace(/\n/g, " ") || "completed";
          const level = result.success ? "log-ok" : "log-warn";
          opts.addLog(level, `[${opts.page.toUpperCase()}] ${summary} (${result.duration_ms}ms)`);
        }
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failEntry(id, msg);
        if (opts.addLog) {
          opts.addLog("log-err", `[${opts.page.toUpperCase()}] ${command.slice(0, 60)} — ${msg}`);
        }
        throw err;
      }
    },
    [opts.page, opts.target, opts.timeoutSecs, opts.addLog, startEntry, finishEntry, failEntry]
  );

  return trackPs;
}