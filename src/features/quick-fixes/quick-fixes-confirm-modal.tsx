// Confirmation modal for destructive Quick Fix actions.
// Rendered inside FixBtn when the user clicks a warning/danger button.

import { ss } from "@/features/shell/theme";

interface ConfirmModalProps {
  info?: string;
  label: string;
  onCancel: () => void;
  onConfirm: () => void;
  variant: "warning" | "danger";
}

export function ConfirmModal({
  label,
  variant,
  info,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const isDanger = variant === "danger";
  const accentColor = isDanger ? ss.ledRed : ss.ledYellow;
  const accentBg = isDanger ? ss.badgeErrBg : ss.badgeWarnBg;

  return (
    <div
      onClick={onCancel}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.7)",
        backdropFilter: "blur(2px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10_000,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: "20px 24px",
          width: 400,
          boxShadow: "0 16px 48px rgba(0,0,0,.6)",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: accentBg,
              border: `1px solid ${accentColor}33`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <svg
              fill="none"
              height="16"
              stroke={accentColor}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="16"
            >
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              <line x1="12" x2="12" y1="9" y2="13" />
              <line x1="12" x2="12.01" y1="17" y2="17" />
            </svg>
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: accentColor }}>
              {isDanger ? "⚠️ Dangerous Action" : "⚠️ Confirm Action"}
            </div>
            <div
              style={{
                fontSize: 11,
                color: ss.textMuted,
                fontFamily: ss.fontMono,
              }}
            >
              {isDanger ? "HIGH RISK" : "CAUTION"}
            </div>
          </div>
        </div>

        {/* Action description */}
        <div
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "10px 12px",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: ss.textPrimary,
              marginBottom: 4,
            }}
          >
            {label}
          </div>
          {info && (
            <div style={{ fontSize: 11, color: ss.textMuted, lineHeight: 1.5 }}>
              {info}
            </div>
          )}
        </div>

        {/* Warning text */}
        <div
          style={{
            fontSize: 11,
            color: isDanger ? ss.ledRed : ss.ledYellow,
            lineHeight: 1.5,
            padding: "6px 10px",
            background: `${accentColor}15`,
            borderRadius: 4,
            border: `1px solid ${accentColor}30`,
          }}
        >
          {isDanger
            ? "This action is irreversible or requires a reboot. Are you sure you want to continue?"
            : "This action may briefly disrupt services or connections. Continue?"}
        </div>

        {/* Buttons */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 4,
          }}
        >
          <button
            onClick={onCancel}
            style={{
              padding: "7px 14px",
              borderRadius: 6,
              background: "none",
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
              fontSize: 11,
              cursor: "pointer",
              fontFamily: ss.fontUI,
            }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            style={{
              padding: "7px 18px",
              borderRadius: 6,
              background: accentBg,
              border: `1px solid ${accentColor}40`,
              color: accentColor,
              fontSize: 11,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              fontWeight: 600,
            }}
          >
            {isDanger ? "Yes, Execute" : "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
