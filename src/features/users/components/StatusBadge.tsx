import { ss } from "@/features/shell/theme";

export type UserStatus = "Active" | "Locked" | "Disabled" | "PasswordExpired";

const STATUS_COLORS: Record<UserStatus, { bg: string; color: string }> = {
  Active: { bg: ss.badgeOkBg, color: ss.badgeOk },
  Locked: { bg: ss.badgeErrBg, color: ss.badgeErr },
  Disabled: { bg: ss.bgRaised, color: ss.textMuted },
  PasswordExpired: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
};

interface StatusBadgeProps {
  status: UserStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const { bg, color } = STATUS_COLORS[status];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 5, height: 5, borderRadius: "50%", background: color }}
      />
      {status}
    </span>
  );
}
