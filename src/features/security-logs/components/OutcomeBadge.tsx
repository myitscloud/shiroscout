import { ss } from "@/features/shell/theme";
import type { SecurityEvent } from "../security-logs-types";

interface OutcomeBadgeProps {
  outcome: SecurityEvent["outcome"];
}

export function OutcomeBadge({ outcome }: OutcomeBadgeProps) {
  const map: Record<string, { bg: string; color: string }> = {
    Success: { bg: ss.badgeOkBg, color: ss.badgeOk },
    Failure: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Audit: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
  };
  const entry = map[outcome] ?? { bg: ss.bgRaised, color: ss.textMuted };
  const { bg, color } = entry;
  const label = outcome ?? "Unknown";
  return (
    <span
      style={{
        padding: "2px 7px",
        borderRadius: 10,
        fontSize: 9,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      {outcome === "Success"
        ? "✓ SUCCESS"
        : outcome === "Failure"
          ? "✖ FAILURE"
          : outcome === "Audit"
            ? "ℹ AUDIT"
            : label}
    </span>
  );
}
