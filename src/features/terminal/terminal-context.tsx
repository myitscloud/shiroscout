// src/features/terminal/terminal-context.tsx
//
// Global terminal output context — captures full PsResult data from every
// runPs() call across the app. Separate from EnvironmentProvider (which
// handles status/lifecycle log messages only).

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useReducer,
} from "react";
import { type PsResult, runPs } from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────

export interface TerminalEntry {
  command: string;
  durationMs: number;
  exitCode: number;
  id: string;
  page: string;
  pid: number | null;
  status: "running" | "done" | "error";
  stderr: string;
  stdout: string;
  success: boolean;
  ts: string;
}

export interface TerminalContextValue {
  /** Clear all terminal entries. */
  clearEntries: () => void;
  entries: TerminalEntry[];
  /** Mark an entry as error (used when runPs throws before returning PsResult). */
  failEntry: (id: string, errMsg: string) => void;
  /** Update the entry with the PsResult after the command completes. */
  finishEntry: (id: string, result: PsResult) => void;
  /** Run an ad-hoc command typed into the terminal command bar. */
  runAdHoc: (command: string) => Promise<void>;
  /** Add a "running" entry before calling runPs(). Returns the entry id. */
  startEntry: (command: string, page: string) => string;
}

// ─── Constants ─────────────────────────────────────────────────

const MAX_ENTRIES = 100;
const STDOUT_MAX = 10_000;
const STDERR_MAX = 10_000;

// ─── Context ───────────────────────────────────────────────────

export const TerminalContext = createContext<TerminalContextValue | null>(null);

// ─── Helpers ───────────────────────────────────────────────────

function ts() {
  return new Date().toLocaleTimeString("en-US", { hour12: false });
}

let _seq = 0;
function nextId() {
  _seq += 1;
  return `term-${Date.now()}-${_seq}`;
}

function trunc(s: string, max: number) {
  if (s.length <= max) {
    return s;
  }
  return `${s.slice(0, max)}… [truncated]`;
}

// ─── Reducer ───────────────────────────────────────────────────

type Action =
  | { type: "START"; id: string; ts: string; command: string; page: string }
  | {
      type: "FINISH";
      id: string;
      stdout: string;
      stderr: string;
      exitCode: number;
      durationMs: number;
      success: boolean;
      pid: number | null;
    }
  | { type: "FAIL"; id: string; errMsg: string }
  | { type: "CLEAR" };

function reducer(state: TerminalEntry[], action: Action): TerminalEntry[] {
  switch (action.type) {
    case "START": {
      const entry: TerminalEntry = {
        id: action.id,
        ts: action.ts,
        command: action.command,
        stdout: "",
        stderr: "",
        exitCode: -1,
        durationMs: 0,
        success: false,
        page: action.page,
        pid: null,
        status: "running",
      };
      return [entry, ...state].slice(0, MAX_ENTRIES);
    }
    case "FINISH": {
      return state.map((e) =>
        e.id === action.id
          ? {
              ...e,
              stdout: trunc(action.stdout, STDOUT_MAX),
              stderr: trunc(action.stderr, STDERR_MAX),
              exitCode: action.exitCode,
              durationMs: action.durationMs,
              success: action.success,
              pid: action.pid,
              status: action.success ? "done" : "error",
            }
          : e
      );
    }
    case "FAIL": {
      return state.map((e) =>
        e.id === action.id
          ? {
              ...e,
              stderr: trunc(action.errMsg, STDERR_MAX),
              exitCode: -1,
              status: "error" as const,
            }
          : e
      );
    }
    case "CLEAR":
      return [];
    default:
      return state;
  }
}

// ─── Provider ──────────────────────────────────────────────────

export function TerminalProvider({ children }: { children: ReactNode }) {
  const [entries, dispatch] = useReducer(reducer, []);

  const startEntry = useCallback((command: string, page: string) => {
    const id = nextId();
    dispatch({ type: "START", id, ts: ts(), command, page });
    return id;
  }, []);

  const finishEntry = useCallback((id: string, result: PsResult) => {
    dispatch({
      type: "FINISH",
      id,
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exit_code,
      durationMs: result.duration_ms,
      success: result.success,
      pid: result.pid ?? null,
    });
  }, []);

  const failEntry = useCallback((id: string, errMsg: string) => {
    dispatch({ type: "FAIL", id, errMsg });
  }, []);

  const clearEntries = useCallback(() => {
    dispatch({ type: "CLEAR" });
  }, []);

  const runAdHoc = useCallback(async (command: string) => {
    const trimmed = command.trim();
    if (!trimmed) {
      return;
    }
    const id = nextId();
    dispatch({ type: "START", id, ts: ts(), command: trimmed, page: "Ad Hoc" });
    try {
      const result = await runPs(trimmed, undefined, 3600);
      dispatch({
        type: "FINISH",
        id,
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exit_code,
        durationMs: result.duration_ms,
        success: result.success,
        pid: result.pid ?? null,
      });
    } catch (err) {
      dispatch({
        type: "FAIL",
        id,
        errMsg: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  return (
    <TerminalContext.Provider
      value={{
        entries,
        startEntry,
        finishEntry,
        failEntry,
        clearEntries,
        runAdHoc,
      }}
    >
      {children}
    </TerminalContext.Provider>
  );
}

// ─── Hook ──────────────────────────────────────────────────────

export function useTerminal(): TerminalContextValue {
  const ctx = useContext(TerminalContext);
  if (!ctx) {
    throw new Error("useTerminal must be used within TerminalProvider");
  }
  return ctx;
}
