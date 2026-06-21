import { ss } from "@/features/shell/theme";
import type { UpdateStatus } from "../windows-update-types";

interface StatusBadgeProps {
  status: UpdateStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const map = {
    Installed: { bg: ss.badgeOkBg, color: ss.badgeOk },
    Pending: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    Failed: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Downloading: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
  };
  const { bg, color } = map[status];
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
      {status}
    </span>
  );
}
