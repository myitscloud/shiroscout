import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  TerminalProvider,
  useTerminal,
} from "@/features/terminal/terminal-context";

describe("TerminalContext", () => {
  it("starts with empty entries", () => {
    const { result } = renderHook(() => useTerminal(), {
      wrapper: TerminalProvider,
    });
    expect(result.current.entries).toHaveLength(0);
  });

  it("startEntry creates a running entry and returns an id", () => {
    const { result } = renderHook(() => useTerminal(), {
      wrapper: TerminalProvider,
    });
    let id: string;
    act(() => {
      id = result.current.startEntry("Get-Process", "Test");
    });
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0].command).toBe("Get-Process");
    expect(result.current.entries[0].status).toBe("running");
    expect(result.current.entries[0].page).toBe("Test");
  });

  it("finishEntry updates stdout, stderr, and success flag", () => {
    const { result } = renderHook(() => useTerminal(), {
      wrapper: TerminalProvider,
    });
    let id: string;
    act(() => {
      id = result.current.startEntry("echo hello", "Test");
    });
    act(() => {
      result.current.finishEntry(id!, {
        stdout: "hello",
        stderr: "",
        exit_code: 0,
        duration_ms: 42,
        success: true,
        command: "echo hello",
        pid: 1234,
      });
    });
    expect(result.current.entries[0].stdout).toBe("hello");
    expect(result.current.entries[0].exitCode).toBe(0);
    expect(result.current.entries[0].status).toBe("done");
    expect(result.current.entries[0].pid).toBe(1234);
  });

  it("failEntry sets status to error", () => {
    const { result } = renderHook(() => useTerminal(), {
      wrapper: TerminalProvider,
    });
    let id: string;
    act(() => {
      id = result.current.startEntry("bad-command", "Test");
    });
    act(() => {
      result.current.failEntry(id!, "Permission denied");
    });
    expect(result.current.entries[0].status).toBe("error");
    expect(result.current.entries[0].stderr).toBe("Permission denied");
    expect(result.current.entries[0].exitCode).toBe(-1);
  });

  it("clearEntries removes all entries", () => {
    const { result } = renderHook(() => useTerminal(), {
      wrapper: TerminalProvider,
    });
    act(() => {
      result.current.startEntry("cmd1", "Test");
      result.current.startEntry("cmd2", "Test");
    });
    expect(result.current.entries).toHaveLength(2);
    act(() => {
      result.current.clearEntries();
    });
    expect(result.current.entries).toHaveLength(0);
  });

  it("caps entries at MAX_ENTRIES (100)", () => {
    const { result } = renderHook(() => useTerminal(), {
      wrapper: TerminalProvider,
    });
    act(() => {
      for (let i = 0; i < 110; i++) {
        result.current.startEntry(`cmd-${i}`, "Test");
      }
    });
    expect(result.current.entries.length).toBeLessThanOrEqual(100);
  });
});
