import { ss } from "@/features/shell/theme";
import type { EventCategory } from "../security-logs-types";
import { CATEGORY_LABELS } from "../security-logs-utils";

interface CategoryBadgeProps {
  category: EventCategory;
}

export function CategoryBadge({ category }: CategoryBadgeProps) {
  const colorMap: Record<EventCategory, string> = {
    Logon: ss.accentBlue,
    Logoff: ss.textSecondary,
    AccountLockout: ss.badgeErr,
    PrivilegeUse: ss.badgePurple,
    PolicyChange: ss.badgeWarn,
    ObjectAccess: ss.textSecondary,
  };
  return (
    <span
      style={{
        fontSize: 9,
        padding: "2px 7px",
        borderRadius: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: ss.bgRaised,
        color: colorMap[category],
        border: `1px solid ${ss.border}`,
      }}
    >
      {CATEGORY_LABELS[category]}
    </span>
  );
}
