// src/hooks/use-track-ps.ts
//
// Convenience hook — wraps runPs() and automatically records full PsResult
// output to the global TerminalContext. Drop-in replacement for raw runPs()
// calls in any feature page.

import { useCallback } from "react";
import { useTerminal } from "@/features/terminal/terminal-context";
import { type PsResult, runPs } from "@/lib/tauri-commands";

export interface TrackPsOptions {
  page: string;
  target?: string;
  timeoutSecs?: number;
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
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failEntry(id, msg);
        throw err;
      }
    },
    [
      opts.page,
      opts.target,
      opts.timeoutSecs,
      startEntry,
      finishEntry,
      failEntry,
    ]
  );

  return trackPs;
}
