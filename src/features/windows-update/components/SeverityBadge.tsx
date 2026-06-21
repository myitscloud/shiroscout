import { ss } from "@/features/shell/theme";
import type { WindowsUpdate } from "../windows-update-types";

interface SeverityBadgeProps {
  severity: WindowsUpdate["severity"];
}

export function SeverityBadge({ severity }: SeverityBadgeProps) {
  const map = {
    Critical: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Important: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    Optional: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
    Low: { bg: ss.bgRaised, color: ss.textMuted },
  };
  const { bg, color } = map[severity];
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
      {severity}
    </span>
  );
}
