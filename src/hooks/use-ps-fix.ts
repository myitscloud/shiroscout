// src/hooks/use-ps-fix.ts
//
// Drop-in hook that replaces the setTimeout simulation in every fix button.
// Import this in any page that runs PowerShell commands.
//
// BEFORE (simulation):
//   await new Promise((r) => setTimeout(r, 1200));
//
// AFTER (real):
//   const result = await runFix({ cmd, issue, machine });

import { useCallback, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { type PsResult, runAndRecordFix } from "@/lib/tauri-commands";

type FixStatus = "idle" | "running" | "done" | "error";

interface FixOptions {
  cmd: string;
  confidence?: number;
  event_ids?: number[];
  issue: string;
  level?: string;
  target?: string; // override target PC
}

interface FixState {
  error?: string;
  result?: PsResult;
  status: FixStatus;
}

/**
 * usePsFix — hook for running a PowerShell fix command.
 *
 * Usage in any component:
 *
 *   const { run, states } = usePsFix();
 *
 *   <button onClick={() => run("clear-temp", {
 *     cmd:   "Remove-Item $env:TEMP\\* -Recurse -Force -EA 0",
 *     issue: "Clear Temp Files",
 *     level: "L1",
 *   })}>
 *     Clear Temp Files
 *   </button>
 */
export function usePsFix() {
  const { pcName, addLog } = useEnvironment();
  const [states, setStates] = useState<Record<string, FixState>>({});

  const run = useCallback(
    async (key: string, opts: FixOptions): Promise<PsResult | null> => {
      // Set running
      setStates((p) => ({ ...p, [key]: { status: "running" } }));
      addLog("log-info", `[FIX] ${opts.issue}: ${opts.cmd.substring(0, 55)}…`);

      try {
        // ── REAL PowerShell execution via Tauri ──────────────────
        const result = await runAndRecordFix({
          cmd: opts.cmd,
          issue: opts.issue,
          machine: opts.target ?? pcName,
          level: opts.level,
          confidence: opts.confidence,
          event_ids: opts.event_ids,
          source: "manual",
          target: opts.target, // undefined = localhost
        });

        if (result.success) {
          setStates((p) => ({ ...p, [key]: { status: "done", result } }));
          addLog(
            "log-ok",
            `[OK] ${opts.issue} completed (${result.duration_ms}ms)`
          );
          if (result.stdout) {
            addLog("log-info", `[OUT] ${result.stdout.substring(0, 120)}`);
          }
        } else {
          const errMsg = result.stderr || `Exit code ${result.exit_code}`;
          setStates((p) => ({
            ...p,
            [key]: { status: "error", result, error: errMsg },
          }));
          addLog("log-err", `[ERR] ${opts.issue} failed: ${errMsg}`);
        }

        // Reset to idle after 4 seconds
        setTimeout(() => {
          setStates((p) => ({ ...p, [key]: { status: "idle" } }));
        }, 4000);

        return result;
      } catch (error) {
        const errMsg = String(error);
        setStates((p) => ({ ...p, [key]: { status: "error", error: errMsg } }));
        addLog("log-err", `[ERR] ${opts.issue} failed: ${errMsg}`);

        setTimeout(() => {
          setStates((p) => ({ ...p, [key]: { status: "idle" } }));
        }, 5000);

        return null;
      }
    },
    [pcName, addLog]
  );

  const getStatus = useCallback(
    (key: string): FixStatus => {
      return states[key]?.status ?? "idle";
    },
    [states]
  );

  const getResult = useCallback(
    (key: string): PsResult | undefined => {
      return states[key]?.result;
    },
    [states]
  );

  return { run, getStatus, getResult, states };
}
