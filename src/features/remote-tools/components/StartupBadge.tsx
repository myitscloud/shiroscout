import { ss } from "@/features/shell/theme";
import type { StartupType } from "../remote-service-manager-types";

// ─── StartupBadge Component ───────────────────────────────────
interface StartupBadgeProps {
  type: StartupType;
}

export function StartupBadge({ type }: StartupBadgeProps) {
  const color =
    type === "Disabled"
      ? ss.textMuted
      : type === "Manual"
        ? ss.textSecondary
        : type.startsWith("Automatic")
          ? ss.badgeInfo
          : ss.textSecondary;
  return (
    <span style={{ fontSize: 10, color, fontFamily: ss.fontMono }}>
      {type}
    </span>
  );
}