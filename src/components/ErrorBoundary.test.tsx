import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

// Helper component that throws an error
function BuggyComponent({ shouldThrow = false }: { shouldThrow?: boolean }) {
  if (shouldThrow) {
    throw new Error("Test error message");
  }
  return <div>Normal content</div>;
}

describe("ErrorBoundary", () => {
  it("renders children when no error occurs", () => {
    render(
      <ErrorBoundary>
        <div>Child content</div>
      </ErrorBoundary>
    );
    expect(screen.getByText("Child content")).toBeDefined();
  });

  it("renders default fallback UI when child throws", () => {
    // Suppress console.error from React's error logging in tests
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <BuggyComponent shouldThrow />
      </ErrorBoundary>
    );

    expect(screen.getByText("Something went wrong")).toBeDefined();
    expect(screen.getByText("Test error message")).toBeDefined();
    expect(screen.getByText("Try Again")).toBeDefined();
    expect(screen.getByText("Reload Page")).toBeDefined();
  });

  it("renders custom fallback when provided", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary fallback={<div>Custom fallback</div>}>
        <BuggyComponent shouldThrow />
      </ErrorBoundary>
    );

    expect(screen.getByText("Custom fallback")).toBeDefined();
    expect(screen.queryByText("Something went wrong")).toBeNull();
  });

  it("calls onError when child throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onError = vi.fn();

    render(
      <ErrorBoundary onError={onError}>
        <BuggyComponent shouldThrow />
      </ErrorBoundary>
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Test error message" }),
      expect.any(Object)
    );
  });

  it('resets error state when "Try Again" is clicked', async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    // Use stateful parent to toggle BuggyComponent's throw prop
    function TestHarness({ throwError }: { throwError: boolean }) {
      return (
        <ErrorBoundary>
          {throwError ? (
            <BuggyComponent shouldThrow />
          ) : (
            <div>Recovered content</div>
          )}
        </ErrorBoundary>
      );
    }

    const { rerender } = render(<TestHarness throwError />);

    // Verify we see the error UI
    expect(screen.getByText("Something went wrong")).toBeDefined();

    // Rerender with a different child (no longer throws) — this happens BEFORE clicking
    rerender(<TestHarness throwError={false} />);

    // Still seeing error boundary because state hasn't been reset
    expect(screen.getByText("Something went wrong")).toBeDefined();

    // Now click "Try Again" to reset error state and show the new child
    fireEvent.click(screen.getByText("Try Again"));

    // Wait for the recovered content to appear
    await waitFor(() => {
      expect(screen.getByText("Recovered content")).toBeDefined();
    });
  });

  it("displays 'An unexpected error occurred' when error has no message", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    function NoMessageThrower(): never {
      throw new Error();
    }

    render(
      <ErrorBoundary>
        <NoMessageThrower />
      </ErrorBoundary>
    );

    expect(screen.getByText("An unexpected error occurred.")).toBeDefined();
  });
});
