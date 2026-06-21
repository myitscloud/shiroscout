import { ss } from "@/features/shell/theme";
import type { TicketStatus } from "../ticket-types";

// ─── StatusBadge Component ───────────────────────────────────
interface StatusBadgeProps {
  status: TicketStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const map: Record<TicketStatus, { bg: string; color: string }> = {
    Draft: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
    Sent: { bg: ss.badgeOkBg, color: ss.badgeOk },
    Failed: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Skipped: { bg: ss.bgRaised, color: ss.textMuted },
  };
  const { bg, color } = map[status];
  return (
    <span
      style={{
        fontSize: 10,
        padding: "2px 8px",
        borderRadius: 10,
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
