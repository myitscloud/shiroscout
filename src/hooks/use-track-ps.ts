// src/hooks/use-track-ps.ts
//
// Convenience hook — wraps runPs() and automatically records full PsResult
// output to the global TerminalContext. Drop-in replacement for raw runPs()
// calls in any feature page.

import { useCallback } from "react";
import { type PsResult, runPs } from "@/lib/tauri-commands";

export interface TrackPsOptions {
  page: string;
  target?: string;
  timeoutSecs?: number;
}

/**
 * Returns a `trackPs` function that calls `runPs()`. Since runPs() now
 * auto-reports every call to the central TerminalPanel via
 * runWithTerminalReporting, this hook is a simple pass-through (no
 * duplicate startEntry/finishEntry calls). The `page` option is retained
 * for API compatibility with existing callers.
 */
export function useTrackPs(opts: TrackPsOptions) {
  const trackPs = useCallback(
    async (command: string): Promise<PsResult> => {
      return runPs(command, opts.target, opts.timeoutSecs);
    },
    [opts.target, opts.timeoutSecs]
  );

  return trackPs;
}
