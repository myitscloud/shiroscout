import { ss } from "@/features/shell/theme";

interface ModuleMissingBannerProps {
  moduleMissing: boolean;
}

export function ModuleMissingBanner({
  moduleMissing,
}: ModuleMissingBannerProps) {
  if (!moduleMissing) {
    return null;
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 10,
        padding: "12px 14px",
        marginBottom: 14,
        background: ss.badgeWarnBg,
        border: "1px solid rgba(210,153,34,.3)",
        borderRadius: 8,
      }}
    >
      <svg
        fill="none"
        height="14"
        stroke={ss.badgeWarn}
        strokeWidth="2"
        style={{ flexShrink: 0, marginTop: 1 }}
        viewBox="0 0 24 24"
        width="14"
      >
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        <line x1="12" x2="12" y1="9" y2="13" />
        <line x1="12" x2="12.01" y1="17" y2="17" />
      </svg>
      <div>
        <div
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: ss.badgeWarn,
            marginBottom: 4,
          }}
        >
          PSWindowsUpdate module not installed
        </div>
        <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 6 }}>
          Run the following command in an elevated PowerShell, then refresh:
        </div>
        <div
          style={{
            fontFamily: ss.fontMono,
            fontSize: 11,
            color: ss.textPrimary,
            background: "#090c10",
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            padding: "6px 10px",
            userSelect: "text",
          }}
        >
          Install-Module PSWindowsUpdate -Force
        </div>
      </div>
    </div>
  );
}
