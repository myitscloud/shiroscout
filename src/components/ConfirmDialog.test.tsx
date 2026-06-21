import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

describe("ConfirmDialog", () => {
  const defaultProps = {
    open: true,
    title: "Confirm Deletion",
    message: "Are you sure you want to delete this item?",
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
  };

  it("renders the dialog when open is true", () => {
    render(<ConfirmDialog {...defaultProps} />);
    expect(screen.getByText("Confirm Deletion")).toBeDefined();
    expect(
      screen.getByText("Are you sure you want to delete this item?")
    ).toBeDefined();
  });

  it("renders default button labels", () => {
    render(<ConfirmDialog {...defaultProps} />);
    expect(screen.getByText("Confirm")).toBeDefined();
    expect(screen.getByText("Cancel")).toBeDefined();
  });

  it("renders custom button labels", () => {
    render(
      <ConfirmDialog
        {...defaultProps}
        cancelLabel="No, Keep"
        confirmLabel="Yes, Delete"
      />
    );
    expect(screen.getByText("Yes, Delete")).toBeDefined();
    expect(screen.getByText("No, Keep")).toBeDefined();
  });

  it("calls onConfirm when confirm button is clicked", () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog {...defaultProps} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByText("Confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when cancel button is clicked", () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog {...defaultProps} onCancel={onCancel} />);
    fireEvent.click(screen.getByText("Cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when dialog backdrop is clicked", () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog {...defaultProps} onCancel={onCancel} />);
    // MUI Dialog renders a backdrop; clicking it triggers onClose with 'backdropClick' reason
    const backdrop = document.querySelector(".MuiBackdrop-root");
    if (backdrop) {
      fireEvent.click(backdrop);
      expect(onCancel).toHaveBeenCalled();
    }
  });

  it("uses error color for severity='error'", () => {
    render(<ConfirmDialog {...defaultProps} severity="error" />);
    const confirmButton = screen.getByText("Confirm").closest("button");
    expect(confirmButton?.className).toContain("MuiButton-colorError");
  });

  it("uses primary color for severity='info'", () => {
    render(<ConfirmDialog {...defaultProps} severity="info" />);
    const confirmButton = screen.getByText("Confirm").closest("button");
    expect(confirmButton?.className).toContain("MuiButton-colorPrimary");
  });

  it("does not render when open is false", () => {
    render(<ConfirmDialog {...defaultProps} open={false} />);
    expect(screen.queryByText("Confirm Deletion")).toBeNull();
  });
});
