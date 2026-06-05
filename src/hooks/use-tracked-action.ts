// src/hooks/use-tracked-action.ts
//
// Minimal wrapper that auto-logs async actions to the Terminal panel.
// Use this in any feature page to get terminal output without
// manually managing startEntry/finishEntry/failEntry per handler.
//
// Example:
//   const track = useTrackedAction("services");
//   await track("start-Spooler", () => startSvc("Spooler"));

import { useCallback } from "react";
import { useTerminal } from "@/features/terminal/terminal-context";

export function useTrackedAction(page: string) {
  const { startEntry, finishEntry, failEntry } = useTerminal();

  return useCallback(
    async <T>(label: string, fn: () => Promise<T>): Promise<T> => {
      const termId = startEntry(label, page);
      try {
        const result = await fn();
        finishEntry(termId, {
          command: label,
          stdout: "OK",
          stderr: "",
          exit_code: 0,
          success: true,
          duration_ms: 0,
        });
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failEntry(termId, msg);
        throw err;
      }
    },
    [page, startEntry, finishEntry, failEntry]
  );
}