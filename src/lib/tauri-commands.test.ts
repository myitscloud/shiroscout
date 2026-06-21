// src/lib/tauri-commands.test.ts
//
// Tests for safeInvoke, isRetryable, sleep, clampU32, and retry logic.
// Mocks @tauri-apps/api/core to avoid Tauri runtime dependency.

import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock the Tauri invoke function before importing the module
const mockInvoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

// Now import after mocking
import { clampU32, isRetryable, safeInvoke, sleep } from "./tauri-commands";

// ─── isRetryable ───────────────────────────────────────────────

describe("isRetryable()", () => {
  it("returns true for transient errors", () => {
    expect(isRetryable("timeout")).toBe(true);
    expect(isRetryable("connection refused")).toBe(true);
    expect(isRetryable("network error")).toBe(true);
  });

  it("returns false for 'invalid' errors", () => {
    expect(isRetryable("invalid parameter")).toBe(false);
    expect(isRetryable("Invalid request")).toBe(false);
  });

  it("returns false for 'not found' errors", () => {
    expect(isRetryable("not found")).toBe(false);
    expect(isRetryable("Resource Not Found")).toBe(false);
  });

  it("returns false for 'not available' errors", () => {
    expect(isRetryable("service not available")).toBe(false);
  });

  it("returns false for 'validation' errors", () => {
    expect(isRetryable("validation error")).toBe(false);
  });

  it("returns false for permission denied", () => {
    expect(isRetryable("permission denied")).toBe(false);
  });

  it("returns false for 'unauthorized'", () => {
    expect(isRetryable("unauthorized")).toBe(false);
  });

  it("returns false for 'forbidden'", () => {
    expect(isRetryable("forbidden")).toBe(false);
  });

  it("returns false for 'bad request'", () => {
    expect(isRetryable("bad request")).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(isRetryable("INVALID Argument")).toBe(false);
    expect(isRetryable("PERMISSION DENIED")).toBe(false);
  });

  it("handles Error objects", () => {
    expect(isRetryable(new Error("timeout"))).toBe(true);
    expect(isRetryable(new Error("not found"))).toBe(false);
  });
});

// ─── clampU32 ──────────────────────────────────────────────────

describe("clampU32()", () => {
  // undefined / non-finite inputs
  it("returns undefined for undefined", () => {
    expect(clampU32(undefined)).toBeUndefined();
  });

  it("returns undefined for NaN", () => {
    expect(clampU32(Number.NaN)).toBeUndefined();
  });

  it("returns undefined for Infinity", () => {
    expect(clampU32(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(clampU32(Number.NEGATIVE_INFINITY)).toBeUndefined();
  });

  // valid range
  it("passes through typical positive integers", () => {
    expect(clampU32(60)).toBe(60);
    expect(clampU32(0)).toBe(0);
  });

  // below-range clamping
  it("clamps negative numbers to 0", () => {
    expect(clampU32(-1)).toBe(0);
    expect(clampU32(-100)).toBe(0);
  });

  // above-range clamping
  it("clamps values above u32::MAX", () => {
    expect(clampU32(4_294_967_296)).toBe(4_294_967_295);
    expect(clampU32(9_999_999_999)).toBe(4_294_967_295);
    expect(clampU32(4_294_967_295)).toBe(4_294_967_295);
  });

  // truncation
  it("floors floating point values", () => {
    expect(clampU32(3.14)).toBe(3);
    expect(clampU32(99.9)).toBe(99);
    expect(clampU32(0.5)).toBe(0);
  });

  // boundary edge cases
  it("handles edge numeric values", () => {
    expect(clampU32(-0.001)).toBe(0);
    expect(clampU32(Number.MIN_VALUE)).toBe(0);
    expect(clampU32(Number.MAX_SAFE_INTEGER)).toBe(4_294_967_295);
    expect(clampU32(Number.MIN_SAFE_INTEGER)).toBe(0);
  });

  // typical ShiroScout config values
  it("handles typical ShiroScout config values", () => {
    expect(clampU32(30)).toBe(30);
    expect(clampU32(5000)).toBe(5000);
    expect(clampU32(-200)).toBe(0);
  });
});

// ─── sleep ─────────────────────────────────────────────────────

describe("sleep()", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("resolves after the specified delay", async () => {
    const promise = sleep(1000);
    vi.advanceTimersByTime(1000);
    await expect(promise).resolves.toBeUndefined();
  });

  it("does not resolve before the delay", () => {
    const spy = vi.fn();
    sleep(1000).then(spy);
    vi.advanceTimersByTime(500);
    expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(spy).toHaveBeenCalled();
  });
});

// ─── safeInvoke ────────────────────────────────────────────────

describe("safeInvoke()", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockInvoke.mockReset();
  });

  it("calls tauriInvoke with the command and args", async () => {
    mockInvoke.mockResolvedValueOnce("result");
    const result = await safeInvoke<string>("test_cmd", { key: "value" });
    expect(result).toBe("result");
    expect(mockInvoke).toHaveBeenCalledWith("test_cmd", { key: "value" });
  });

  it("passes undefined args when none provided", async () => {
    mockInvoke.mockResolvedValueOnce("ok");
    await safeInvoke<string>("no_args");
    expect(mockInvoke).toHaveBeenCalledWith("no_args", undefined);
  });

  it("retries on transient errors", async () => {
    mockInvoke
      .mockRejectedValueOnce(new Error("timeout"))
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce("success");

    const result = await safeInvoke<string>(
      "retry_cmd",
      {},
      { maxRetries: 2, retryDelayMs: 10 }
    );
    expect(result).toBe("success");
    expect(mockInvoke).toHaveBeenCalledTimes(3);
  });

  it("does not retry on non-transient errors", async () => {
    mockInvoke
      .mockRejectedValueOnce(new Error("not found"))
      .mockResolvedValueOnce("should not reach");

    await expect(
      safeInvoke<string>("no_retry", {}, { maxRetries: 2, retryDelayMs: 10 })
    ).rejects.toThrow("not found");

    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });

  it("retries with exponential backoff delay", async () => {
    const sleepSpy = vi.spyOn(globalThis, "setTimeout");
    mockInvoke
      .mockRejectedValueOnce(new Error("timeout attempt 1"))
      .mockRejectedValueOnce(new Error("timeout attempt 2"))
      .mockResolvedValueOnce("ok");

    await safeInvoke<string>(
      "exp_backoff",
      {},
      { maxRetries: 2, retryDelayMs: 100 }
    );

    // First retry after 100ms * 2^0 = 100ms, second after 100ms * 2^1 = 200ms
    expect(sleepSpy).toHaveBeenCalledTimes(2);
    const delays = sleepSpy.mock.calls.map((c) => c[0]);
    // setTimeout delay includes the retry delay + potential scheduling overhead
    expect(delays[0]).toBeGreaterThanOrEqual(100);
    expect(delays[1]).toBeGreaterThanOrEqual(200);
  });

  it("uses default retry options when not provided", async () => {
    mockInvoke
      .mockRejectedValueOnce(new Error("timeout"))
      .mockRejectedValueOnce(new Error("timeout"))
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce("should not reach");

    await expect(safeInvoke<string>("default_retry", {})).rejects.toThrow(
      "timeout"
    );

    // Default maxRetries = 2, so 3 attempts total
    expect(mockInvoke).toHaveBeenCalledTimes(3);
  });

  it("throws the last error after exhausting retries", async () => {
    mockInvoke
      .mockRejectedValueOnce(new Error("transient"))
      .mockRejectedValueOnce(new Error("transient"))
      .mockRejectedValueOnce(new Error("last error"));

    await expect(
      safeInvoke<string>("exhausted", {}, { maxRetries: 2, retryDelayMs: 10 })
    ).rejects.toThrow("last error");

    expect(mockInvoke).toHaveBeenCalledTimes(3);
  });
});
