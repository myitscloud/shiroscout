// src/components/common/ConfirmDialog.tsx
//
// Reusable confirmation dialog for destructive actions (delete, overwrite, etc.).
// Used via the useConfirm() hook which manages state through a promise-based API.

import React, {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from "react";
import { useSs } from "@/features/shell/theme";

// ─── Types ────────────────────────────────────────────────────
export interface ConfirmOptions {
  /** Cancel button text (default: "Cancel") */
  cancelLabel?: string;
  /** Confirm button text (default: "Confirm") */
  confirmLabel?: string;
  /** Optional destructive label rendered in red alongside the confirm text */
  destructiveLabel?: string;
  /** Body message */
  message: string;
  /** Severity level affects styling (default: "warning") */
  severity?: "warning" | "error" | "info";
  /** Dialog title */
  title: string;
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────
interface ConfirmProviderProps {
  children: ReactNode;
}

export function ConfirmProvider({
  children,
}: ConfirmProviderProps): React.ReactElement {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions): Promise<boolean> =>
      new Promise<boolean>((resolve) => {
        setPending({ ...options, resolve });
      }),
    []
  );

  const handleConfirm = useCallback(() => {
    pending?.resolve(true);
    setPending(null);
  }, [pending]);

  const handleCancel = useCallback(() => {
    pending?.resolve(false);
    setPending(null);
  }, [pending]);

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}
      {pending && (
        <ConfirmDialog
          {...pending}
          onCancel={handleCancel}
          onConfirm={handleConfirm}
        />
      )}
    </ConfirmContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────
export function useConfirm(): (options: ConfirmOptions) => Promise<boolean> {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm must be used within a <ConfirmProvider>");
  }
  return ctx.confirm;
}

// ─── Dialog Component ─────────────────────────────────────────
interface ConfirmDialogProps extends ConfirmOptions {
  onCancel: () => void;
  onConfirm: () => void;
}

function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  severity = "warning",
  destructiveLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ss = useSs();
  // Map severity to colors
  const severityStyles: Record<
    string,
    { border: string; bg: string; btnBg: string; btnHover: string }
  > = {
    error: {
      border: ss.badgeErr,
      bg: ss.badgeErrBg,
      btnBg: ss.badgeErr,
      btnHover: "#c0392b",
    },
    warning: {
      border: ss.badgeWarn,
      bg: ss.badgeWarnBg,
      btnBg: ss.badgeWarn,
      btnHover: "#d68910",
    },
    info: {
      border: ss.accentBlue,
      bg: ss.accentBlueBg,
      btnBg: ss.accentBlue,
      btnHover: "#1a6fd4",
    },
  };

  const { border, bg, btnBg, btnHover } = severityStyles[severity];

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onCancel}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.45)",
          zIndex: 10_000,
          backdropFilter: "blur(2px)",
        }}
      />

      {/* Dialog */}
      <div
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          zIndex: 10_001,
          width: 400,
          maxWidth: "calc(100vw - 40px)",
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderLeft: `4px solid ${border}`,
          borderRadius: 8,
          boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
          fontFamily: ss.fontUI,
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "16px 20px 0",
            fontSize: 13,
            fontWeight: 600,
            color: ss.textPrimary,
          }}
        >
          {title}
        </div>

        {/* Body */}
        <div
          style={{
            padding: "8px 20px 16px",
            fontSize: 12,
            color: ss.textSecondary,
            lineHeight: 1.5,
          }}
        >
          {message}
        </div>

        {/* Destructive warning label */}
        {destructiveLabel && (
          <div
            style={{
              margin: "0 20px 8px",
              padding: "6px 10px",
              background: bg,
              borderRadius: 4,
              fontSize: 10,
              fontWeight: 500,
              color: border,
              fontFamily: ss.fontMono,
            }}
          >
            ⚠ {destructiveLabel}
          </div>
        )}

        {/* Actions */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            padding: "12px 20px",
            borderTop: `1px solid ${ss.border}`,
            background: ss.bgRaised,
          }}
        >
          <button
            autoFocus
            onClick={onCancel}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = ss.bgHover;
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = "transparent";
            }}
            style={{
              padding: "6px 16px",
              fontSize: 11,
              fontFamily: ss.fontUI,
              fontWeight: 500,
              background: "transparent",
              border: `1px solid ${ss.border}`,
              borderRadius: 5,
              color: ss.textSecondary,
              cursor: "pointer",
              transition: "all .12s",
            }}
          >
            {cancelLabel}
          </button>

          <button
            onClick={onConfirm}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = btnHover;
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = btnBg;
            }}
            style={{
              padding: "6px 16px",
              fontSize: 11,
              fontFamily: ss.fontUI,
              fontWeight: 600,
              background: btnBg,
              border: "none",
              borderRadius: 5,
              color: "#fff",
              cursor: "pointer",
              transition: "all .12s",
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </>
  );
}
