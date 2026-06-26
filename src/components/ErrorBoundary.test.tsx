// src/components/ErrorBoundary.test.tsx
// Q-1: Frontend test coverage for ErrorBoundary component.

import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

// ─── Test helpers ──────────────────────────────────────────────

function BuggyComponent({ shouldThrow = false }: { shouldThrow?: boolean }) {
  if (shouldThrow) {
    throw new Error("Test error: something broke");
  }
  return <div>Working component</div>;
}

function FallbackComponent() {
  return <div>Custom fallback</div>;
}

// ─── Tests ────────────────────────────────────────────────────

describe("ErrorBoundary", () => {
  it("renders children when no error occurs", () => {
    render(
      <ErrorBoundary>
        <BuggyComponent />
      </ErrorBoundary>
    );
    expect(screen.getByText("Working component")).toBeTruthy();
  });

  it("renders default error UI when child throws", () => {
    // Suppress console.error from React for the expected error
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <BuggyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByText("Try Again")).toBeTruthy();
    expect(screen.getByText("Reload Page")).toBeTruthy();

    consoleSpy.mockRestore();
  });

  it("renders custom fallback when provided", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary fallback={<FallbackComponent />}>
        <BuggyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText("Custom fallback")).toBeTruthy();

    consoleSpy.mockRestore();
  });

  it("displays the error message from the thrown error", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <BuggyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText("Test error: something broke")).toBeTruthy();

    consoleSpy.mockRestore();
  });

  it("calls onError callback when an error is caught", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onError = vi.fn();

    render(
      <ErrorBoundary onError={onError}>
        <BuggyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Test error: something broke" }),
      expect.anything()
    );

    consoleSpy.mockRestore();
  });

  it("handles error recovery flow with Try Again button", () => {
    // Verify the recovery mechanism exists in the error UI
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <BuggyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    // Verify Try Again button exists and has expected text
    const tryAgainBtn = screen.getByText("Try Again");
    expect(tryAgainBtn).toBeTruthy();
    expect(tryAgainBtn.tagName).toBe("BUTTON");

    // Verify Reload Page button exists
    const reloadBtn = screen.getByText("Reload Page");
    expect(reloadBtn).toBeTruthy();
    expect(reloadBtn.tagName).toBe("BUTTON");

    consoleSpy.mockRestore();
  });
});