import { useCallback, useState } from "react";
import { useSs } from "@/features/shell/theme";
import type { ReadinessResult } from "./types";
import { ledColor, ledGlow } from "./utils";
import { useTarget } from "./TargetContext";

interface TargetReadinessProps {
  readiness: ReadinessResult | null;
  readinessLoading: boolean;
  selectedCheck: string | null;
  setSelectedCheck: (name: string | null) => void;
  onRecheck: () => void;
}

export function TargetReadiness({
  readiness,
  readinessLoading,
  selectedCheck,
  setSelectedCheck,
  onRecheck,
}: TargetReadinessProps) {
  const ss = useSs();
  const { target } = useTarget();
  const [copiedFix, setCopiedFix] = useState<string | null>(null);

  const handleCopyFix = useCallback((fixText: string) => {
    navigator.clipboard
      .writeText(fixText)
      .then(() => {
        setCopiedFix(fixText);
        setTimeout(() => setCopiedFix(null), 2000);
      })
      .catch(() => {});
  }, []);

  if (!(readiness || readinessLoading)) {
    if (target.hostname && !readinessLoading) {
      return (
        <span
          style={{
            fontSize: 10,
            color: ss.textMuted,
            fontFamily: ss.fontMono,
          }}
        >
          READINESS — Click Discover to check connectivity
        </span>
      );
    }
    return null;
  }

  const checks = readiness?.Checks ?? [];

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "4px 0",
        flexWrap: "wrap",
      }}
    >
      <span
        style={{
          fontSize: 10,
          color: ss.textMuted,
          fontFamily: ss.fontMono,
          marginRight: 4,
        }}
      >
        READINESS
      </span>

      {readinessLoading && (
        <span style={{ fontSize: 11, color: ss.textMuted }}>
          Checking connectivity...
        </span>
      )}

      {!readinessLoading && checks.length === 0 && (
        <span style={{ fontSize: 11, color: ss.textMuted }}>
          No checks available
        </span>
      )}

      {!readinessLoading &&
        checks.map((check) => {
          const color = ledColor(check.Status);
          const glow = ledGlow(check.Status);
          const isSelected = selectedCheck === check.Name;
          const needsAction = check.Status === "warn" || check.Status === "fail";

          return (
            <div key={check.Name} style={{ position: "relative" }}>
              {/* LED button */}
              <button
                onClick={() => {
                  if (needsAction) {
                    setSelectedCheck(isSelected ? null : check.Name);
                  } else {
                    setSelectedCheck(isSelected ? null : check.Name);
                  }
                }}
                onMouseEnter={() => {
                  if (!needsAction) {
                    setSelectedCheck(check.Name);
                  }
                }}
                onMouseLeave={() => {
                  if (!needsAction) {
                    setSelectedCheck(null);
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  background: "none",
                  border: isSelected
                    ? `1px solid ${color}`
                    : "1px solid transparent",
                  borderRadius: 4,
                  padding: "2px 5px",
                  cursor: needsAction ? "pointer" : "default",
                  color: ss.textSecondary,
                  fontSize: 10,
                  fontFamily: ss.fontMono,
                }}
                title={check.Detail}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: color,
                    boxShadow: glow,
                    flexShrink: 0,
                  }}
                />
                <span>{check.Name}</span>
              </button>

              {/* Tooltip on hover — green LEDs only */}
              {selectedCheck === check.Name && !needsAction && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 6px)",
                    left: "50%",
                    transform: "translateX(-50%)",
                    background: ss.bgBase,
                    border: `1px solid ${ss.border}`,
                    borderRadius: 5,
                    padding: "6px 10px",
                    fontSize: 11,
                    color: ss.textSecondary,
                    whiteSpace: "nowrap",
                    zIndex: 9999,
                    pointerEvents: "none",
                    lineHeight: 1.5,
                  }}
                >
                  ✓ {check.Detail}
                </div>
              )}

              {/* Info panel for orange/red LEDs — shown on click */}
              {isSelected && needsAction && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 6px)",
                    left: "50%",
                    transform: "translateX(-50%)",
                    background: ss.bgBase,
                    border: `1px solid ${color}`,
                    borderRadius: 5,
                    padding: 8,
                    fontSize: 11,
                    color: ss.textSecondary,
                    zIndex: 9999,
                    minWidth: 320,
                    maxWidth: 450,
                    lineHeight: 1.5,
                    pointerEvents: "auto",
                  }}
                >
                  <div style={{ fontWeight: 600, marginBottom: 4, color }}>
                    {check.Status === "warn" ? "⚠ Warning" : "✗ Failed"}:{" "}
                    {check.Name}
                  </div>
                  <div
                    style={{
                      marginBottom: 6,
                      fontSize: 10,
                      color: ss.textMuted,
                    }}
                  >
                    {check.Detail}
                  </div>
                  {check.Fix && (
                    <>
                      <div
                        style={{
                          fontSize: 10,
                          color: ss.textPrimary,
                          marginBottom: 4,
                          fontWeight: 500,
                        }}
                      >
                        Fix command:
                      </div>
                      <div
                      style={{
                        background: ss.bgBase,
                        border: `1px solid ${ss.border}`,
                        borderRadius: 4,
                        padding: "6px 8px",
                        fontSize: 10,
                        fontFamily: ss.fontMono,
                        color: ss.textSecondary,
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-all",
                        marginBottom: 6,
                      }}
                      >
                        {check.Fix}
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          onClick={() => handleCopyFix(check.Fix)}
                          style={{
                            padding: "3px 10px",
                            background:
                              copiedFix === check.Fix
                                ? "#22c55e"
                                : ss.accentBlue,
                            color: "#fff",
                            border: "none",
                            borderRadius: 3,
                            cursor: "pointer",
                            fontSize: 10,
                            fontWeight: 600,
                          }}
                        >
                          {copiedFix === check.Fix
                            ? "Copied!"
                            : "Copy Command"}
                        </button>
                        <span
                          style={{
                            fontSize: 9,
                            color: ss.textMuted,
                            alignSelf: "center",
                          }}
                        >
                          {check.Status === "warn"
                            ? "Run on App Host (local)"
                            : "Run on Remote Host"}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}

      {/* Re-check button for readiness */}
      {!readinessLoading && readiness && (
        <button
          onClick={onRecheck}
          style={{
            background: "none",
            border: "none",
            color: ss.textMuted,
            cursor: "pointer",
            fontSize: 10,
            fontFamily: ss.fontMono,
            padding: "2px 6px",
          }}
          title="Re-check readiness"
        >
          ↻
        </button>
      )}
    </div>
  );
}
