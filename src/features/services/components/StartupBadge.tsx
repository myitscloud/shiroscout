import { ss } from "@/features/shell/theme";

export type StartupType = "Automatic" | "Manual" | "Disabled" | "Automatic (Delayed)";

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
    <span
      style={{ fontSize: 10, color, fontFamily: ss.fontMono }}
    >
      {type}
    </span>
  );
}