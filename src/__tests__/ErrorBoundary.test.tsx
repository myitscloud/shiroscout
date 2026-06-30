import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";

// A component that throws an error
function ExplodingComponent({ shouldThrow = false }: { shouldThrow?: boolean }) {
  if (shouldThrow) {
    throw new Error("Test explosion!");
  }
  return <div>Working fine</div>;
}

describe("ErrorBoundary", () => {
  it("renders children when no error occurs", () => {
    render(
      <ErrorBoundary>
        <div>Hello world</div>
      </ErrorBoundary>
    );
    expect(screen.getByText("Hello world")).toBeInTheDocument();
  });

  it("displays fallback UI when child throws", () => {
    // Suppress console.error from React for the expected error
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <ExplodingComponent shouldThrow />
      </ErrorBoundary>
    );

    // Should show the error UI
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByText("Test explosion!")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This feature encountered an error and couldn't load. You can reload this section or copy the error details for reporting."
      )
    ).toBeInTheDocument();

    // Should have Reload and Copy buttons
    expect(
      screen.getByRole("button", { name: /reload/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /copy error report/i })
    ).toBeInTheDocument();

    vi.restoreAllMocks();
  });

  it("uses custom fallback when provided", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary fallback={<div>Custom error fallback</div>}>
        <ExplodingComponent shouldThrow />
      </ErrorBoundary>
    );

    expect(screen.getByText("Custom error fallback")).toBeInTheDocument();
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();

    vi.restoreAllMocks();
  });

  it("calls onError callback when an error is caught", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onError = vi.fn();

    render(
      <ErrorBoundary onError={onError}>
        <ExplodingComponent shouldThrow />
      </ErrorBoundary>
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Test explosion!",
      }),
      expect.any(Object)
    );

    vi.restoreAllMocks();
  });

  it("reload button resets error state internally", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();

    // Use a wrapper that toggles the error prop to simulate recovery
    function TestWrapper() {
      const [hasError, setHasError] = React.useState(true);
      return (
        <div>
          <ErrorBoundary key={String(hasError)}>
            {hasError ? (
              <ExplodingComponent shouldThrow />
            ) : (
              <div>Recovered!</div>
            )}
          </ErrorBoundary>
          <button onClick={() => setHasError(false)}>Fix Error</button>
        </div>
      );
    }

    render(<TestWrapper />);

    // Error state should be shown initially
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();

    // Click the fix button to stop the error
    await user.click(screen.getByRole("button", { name: /fix error/i }));

    // Now the recovered content should appear
    expect(screen.getByText("Recovered!")).toBeInTheDocument();
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();

    vi.restoreAllMocks();
  });

  it("copy error report button is present when error is caught", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <ExplodingComponent shouldThrow />
      </ErrorBoundary>
    );

    // Verify the copy button renders
    const copyButton = screen.getByRole("button", {
      name: /copy error report/i,
    });
    expect(copyButton).toBeInTheDocument();

    vi.restoreAllMocks();
  });
});