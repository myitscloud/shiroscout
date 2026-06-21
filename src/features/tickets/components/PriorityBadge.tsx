import { ss } from "@/features/shell/theme";
import type { TicketPriority } from "../ticket-types";

// ─── PriorityBadge Component ──────────────────────────────────
interface PriorityBadgeProps {
  priority: TicketPriority;
}

export function PriorityBadge({ priority }: PriorityBadgeProps) {
  const map: Record<TicketPriority, { bg: string; color: string }> = {
    "P1-Critical": { bg: "#3d0f0f", color: "#ff6b6b" },
    "P2-High": { bg: ss.badgeErrBg, color: ss.badgeErr },
    "P3-Medium": { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    "P4-Low": { bg: ss.badgeInfoBg, color: ss.badgeInfo },
  };
  const { bg, color } = map[priority];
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
      {priority}
    </span>
  );
}
