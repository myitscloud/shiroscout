/**
 * HITLGateDialog — Human-in-the-Loop confirmation dialog for remote agent execution
 *
 * Phase 18.4 — GUI: Button + Confirmation
 * Items 18.4.2, 18.4.3
 *
 * WCAG 2.2 AA compliance:
 * - role="alertdialog" for screen reader identification
 * - aria-labelledby pointing to the dialog title
 * - aria-describedby for the scope summary
 * - Focus trap: Tab/Shift+Tab cycle within dialog, first focusable element on open
 * - ESC closes via cancel action
 * - Visible focus indicators on all interactive elements
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ss } from "@/features/shell/theme";

// ─── Types ─────────────────────────────────────────────────────────────────

export interface HITLGateScope {
  /** Human-readable scope name (e.g., "Diagnose & Fix Disk Issues"). */
  name: string;
  /** Brief description of what the agent will do. */
  description: string;
  /** Number of diagnostic actions planned. */
  diagnosticCount: number;
  /** Number of fix/execution actions planned. */
  fixCount: number;
  /** Risk level: "low" | "medium" | "high" */
  riskLevel: "low" | "medium" | "high";
  /** Whether the agent requires network access. */
  requiresNetwork: boolean;
  /** Whether the agent will modify system state (registry, services, etc.). */
  modifiesSystem: boolean;
  /** Estimated TTL (seconds) for the agent session. */
  ttlSeconds: number;
  /** Specific permissions the agent needs (read-only → diagnostic → maintenance). */
  permissionMode: "ReadOnly" | "Diagnostic" | "Maintenance" | "Destructive";
}

export interface HITLGateDialogProps {
  /** The scope summary shown in the dialog. */
  scope: HITLGateScope;
  /** Called when the user confirms. */
  onConfirm: () => void;
  /** Called when the user cancels or presses ESC. */
  onCancel: () => void;
  /** Whether the dialog is currently open. */
  open: boolean;
}

// ─── Focus Trap Hook ───────────────────────────────────────────────────────

function useFocusTrap(
  containerRef: React.RefObject<HTMLDivElement | null>,
  open: boolean
) {
  useEffect(() => {
    if (!open || !containerRef.current) return;

    const container = containerRef.current;
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function getFocusableElements(): HTMLElement[] {
      if (!container) return [];
      return Array.from(container.querySelectorAll<HTMLElement>(focusableSelector));
    }

    // Focus first focusable element on open
    const initialFocus = setTimeout(() => {
      const elements = getFocusableElements();
      if (elements.length > 0) {
        elements[0].focus();
      }
    }, 50);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        // ESC is handled by the parent via onCancel
        return;
      }

      if (e.key !== "Tab") return;

      const elements = getFocusableElements();
      if (elements.length === 0) return;

      const firstElement = elements[0];
      const lastElement = elements[elements.length - 1];

      if (e.shiftKey) {
        // Shift+Tab: if focus is on the first element, wrap to last
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
        }
      } else {
        // Tab: if focus is on the last element, wrap to first
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      clearTimeout(initialFocus);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, containerRef]);
}

// ─── Sub-components ────────────────────────────────────────────────────────

function RiskBadge({ level }: { level: "low" | "medium" | "high" }) {
  const colors: Record<string, { bg: string; text: string; border: string; label: string }> = {
    low: {
      bg: ss.badgeOkBg,
      text: ss.badgeOk,
      border: "rgba(63,185,80,.35)",
      label: "Low Risk",
    },
    medium: {
      bg: ss.badgeWarnBg,
      text: ss.badgeWarn,
      border: "rgba(210,153,34,.35)",
      label: "Medium Risk",
    },
    high: {
      bg: ss.badgeErrBg,
      text: ss.badgeErr,
      border: "rgba(248,81,73,.35)",
      label: "High Risk",
    },
  };

  const c = colors[level] ?? colors.medium;

  return (
    <span
      style={{
        fontSize: 10,
        padding: "2px 8px",
        borderRadius: 8,
        fontWeight: 700,
        fontFamily: ss.fontMono,
        background: c.bg,
        color: c.text,
        border: `1px solid ${c.border}`,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
      }}
    >
      <svg
        fill="none"
        height="10"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="10"
        aria-hidden="true"
      >
        {level === "high" ? (
          <>
            <path d="M12 2L2 7l10 5 10-5-10-5z" />
            <path d="M2 17l10 5 10-5" />
            <path d="M2 12l10 5 10-5" />
          </>
        ) : (
          <>
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </>
        )}
      </svg>
      {c.label}
    </span>
  );
}

function PermissionBadge({ mode }: { mode: string }) {
  const colors: Record<string, { bg: string; text: string; label: string }> = {
    ReadOnly: { bg: ss.badgeInfoBg, text: ss.badgeInfo, label: "Read Only" },
    Diagnostic: { bg: ss.badgeOkBg, text: ss.badgeOk, label: "Diagnostic" },
    Maintenance: { bg: ss.badgeWarnBg, text: ss.badgeWarn, label: "Maintenance" },
    Destructive: { bg: ss.badgeErrBg, text: ss.badgeErr, label: "Destructive" },
  };

  const c = colors[mode] ?? colors.ReadOnly;

  return (
    <span
      style={{
        fontSize: 10,
        padding: "2px 8px",
        borderRadius: 8,
        fontWeight: 700,
        fontFamily: ss.fontMono,
        background: c.bg,
        color: c.text,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
      }}
    >
      <svg
        fill="none"
        height="10"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="10"
        aria-hidden="true"
      >
        <rect height="11" rx="2" width="18" x="3" y="11" />
        <path d="M7 11V7a5 5 0 0110 0v4" />
      </svg>
      {c.label}
    </span>
  );
}

// ─── Main Dialog ───────────────────────────────────────────────────────────

export default function HITLGateDialog({
  scope,
  onConfirm,
  onCancel,
  open,
}: HITLGateDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [checked, setChecked] = useState(false);

  // Reset checkbox when dialog opens
  useEffect(() => {
    if (open) {
      setChecked(false);
    }
  }, [open]);

  // Focus trap
  useFocusTrap(dialogRef, open);

  // ESC key handler
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    },
    [onCancel]
  );

  if (!open) return null;

  const scopeId = "hitl-dialog-scope";
  const descId = "hitl-dialog-description";

  // ─── Styles ──────────────────────────────────────────────────
  const overlayStyle: React.CSSProperties = {
    position: "fixed",
    inset: 0,
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(0,0,0,0.55)",
    backdropFilter: "blur(2px)",
  };

  const dialogStyle: React.CSSProperties = {
    background: ss.bgSurface,
    border: `1px solid ${ss.border}`,
    borderRadius: 12,
    width: "min(520px, 90vw)",
    maxHeight: "85vh",
    overflowY: "auto",
    padding: 0,
    boxShadow: "0 12px 48px rgba(0,0,0,.4)",
    outline: "none",
  };

  const headerStyle: React.CSSProperties = {
    padding: "16px 20px 12px",
    borderBottom: `1px solid ${ss.border}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  };

  const bodyStyle: React.CSSProperties = {
    padding: "16px 20px",
  };

  const footerStyle: React.CSSProperties = {
    padding: "12px 20px",
    borderTop: `1px solid ${ss.border}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
  };

  const rowStyle: React.CSSProperties = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "6px 0",
    fontSize: 11,
    color: ss.textSecondary,
    borderBottom: `1px solid ${ss.borderSubtle}`,
  };

  const checkboxRowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "flex-start",
    gap: 10,
    padding: "12px 20px",
    background: ss.bgRaised,
    borderTop: `1px solid ${ss.border}`,
    fontSize: 11,
    color: ss.textPrimary,
    lineHeight: 1.5,
  };

  const btnBase: React.CSSProperties = {
    padding: "8px 18px",
    borderRadius: 7,
    fontSize: 11,
    fontFamily: ss.fontUI,
    fontWeight: 600,
    cursor: "pointer",
    border: "none",
    transition: "all .15s",
    display: "flex",
    alignItems: "center",
    gap: 6,
  };

  return (
    <div
      style={overlayStyle}
      onClick={(e) => {
        // Close if clicking the overlay backdrop
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={scopeId}
        aria-describedby={descId}
        style={dialogStyle}
        tabIndex={-1}
      >
        {/* ─── Header ────────────────────────────────────────── */}
        <div style={headerStyle}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <svg
              fill="none"
              height="18"
              stroke="#a371f7"
              strokeWidth="1.5"
              viewBox="0 0 24 24"
              width="18"
              aria-hidden="true"
            >
              <rect height="14" rx="2" width="20" x="2" y="3" />
              <path d="M8 21h8M12 17v4" />
              <path d="M9 8l2 2-2 2M13 10h3" />
            </svg>
            <span
              id={scopeId}
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: ss.textPrimary,
              }}
            >
              Remote Agent Confirmation
            </span>
          </div>
          <RiskBadge level={scope.riskLevel} />
        </div>

        {/* ─── Body: Scope Summary ───────────────────────────── */}
        <div style={bodyStyle}>
          <div
            id={descId}
            style={{
              fontSize: 11,
              color: ss.textSecondary,
              marginBottom: 12,
              lineHeight: 1.6,
            }}
          >
            {scope.description}
          </div>

          {/* Scope Details Table */}
          <div
            style={{
              background: ss.bgBase,
              borderRadius: 8,
              padding: "4px 12px",
              border: `1px solid ${ss.border}`,
            }}
          >
            <div style={rowStyle}>
              <span style={{ color: ss.textMuted }}>Scope Name</span>
              <span style={{ color: ss.textPrimary, fontWeight: 600, textAlign: "right" }}>
                {scope.name}
              </span>
            </div>
            <div style={rowStyle}>
              <span style={{ color: ss.textMuted }}>Permission Mode</span>
              <PermissionBadge mode={scope.permissionMode} />
            </div>
            <div style={rowStyle}>
              <span style={{ color: ss.textMuted }}>Diagnostic Actions</span>
              <span style={{ color: ss.textPrimary, fontFamily: ss.fontMono }}>
                {scope.diagnosticCount}
              </span>
            </div>
            <div style={rowStyle}>
              <span style={{ color: ss.textMuted }}>Fix/Execute Actions</span>
              <span style={{ color: ss.textPrimary, fontFamily: ss.fontMono }}>
                {scope.fixCount}
              </span>
            </div>
            <div style={rowStyle}>
              <span style={{ color: ss.textMuted }}>Network Access</span>
              <span
                style={{
                  color: scope.requiresNetwork ? ss.badgeWarn : ss.badgeOk,
                  fontFamily: ss.fontMono,
                }}
              >
                {scope.requiresNetwork ? "Required" : "Not required"}
              </span>
            </div>
            <div style={rowStyle}>
              <span style={{ color: ss.textMuted }}>System Modification</span>
              <span
                style={{
                  color: scope.modifiesSystem ? ss.badgeWarn : ss.badgeOk,
                  fontFamily: ss.fontMono,
                }}
              >
                {scope.modifiesSystem ? "Yes" : "No"}
              </span>
            </div>
            <div style={{ ...rowStyle, borderBottom: "none" }}>
              <span style={{ color: ss.textMuted }}>Session Duration</span>
              <span style={{ color: ss.textPrimary, fontFamily: ss.fontMono }}>
                {scope.ttlSeconds >= 3600
                  ? `${(scope.ttlSeconds / 3600).toFixed(1)}h`
                  : `${scope.ttlSeconds}s`}
              </span>
            </div>
          </div>
        </div>

        {/* ─── Confirmation Checkbox ─────────────────────────── */}
        <div style={checkboxRowStyle}>
          <input
            id="hitl-confirm-checkbox"
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            style={{
              marginTop: 2,
              accentColor: ss.accentBlue,
              width: 16,
              height: 16,
              cursor: "pointer",
              flexShrink: 0,
            }}
            aria-label="I understand and approve the scope of actions"
          />
          <label
            htmlFor="hitl-confirm-checkbox"
            style={{
              cursor: "pointer",
              color: ss.textPrimary,
              fontSize: 11,
              lineHeight: 1.5,
              userSelect: "none",
            }}
          >
            I understand the scope of actions listed above and approve the agent
            to proceed within these boundaries.
          </label>
        </div>

        {/* ─── Footer ────────────────────────────────────────── */}
        <div style={footerStyle}>
          {/* Cancel button: always shown */}
          <button
            onClick={onCancel}
            style={{
              ...btnBase,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = ss.bgHover;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = ss.bgRaised;
            }}
            aria-label="Cancel and do not proceed"
          >
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
              aria-hidden="true"
            >
              <line x1="18" x2="6" y1="6" y2="18" />
              <line x1="6" x2="18" y1="6" y2="18" />
            </svg>
            Cancel
          </button>

          {/* Confirm button: only enabled when checkbox is checked */}
          <button
            onClick={onConfirm}
            disabled={!checked}
            style={{
              ...btnBase,
              background: checked ? ss.accentBlue : ss.bgRaised,
              border: checked ? "none" : `1px solid ${ss.border}`,
              color: checked ? "#fff" : ss.textMuted,
              cursor: checked ? "pointer" : "default",
            }}
            onMouseEnter={(e) => {
              if (checked) e.currentTarget.style.opacity = "0.85";
            }}
            onMouseLeave={(e) => {
              if (checked) e.currentTarget.style.opacity = "1";
            }}
            aria-label={
              checked
                ? "Confirm and proceed with agent execution"
                : "Check the confirmation box to enable"
            }
          >
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2.5"
              viewBox="0 0 24 24"
              width="12"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            Confirm & Proceed
          </button>
        </div>
      </div>
    </div>
  );
}