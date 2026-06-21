import { useSs } from "@/features/shell/theme";

// ─── Badge Component ──────────────────────────────────────────
interface BadgeProps {
  text: string;
  variant: "ok" | "warn" | "err" | "info" | "purple";
}

export function Badge({ text, variant }: BadgeProps) {
  const ss = useSs();
  const map = {
    ok: { bg: ss.badgeOkBg, color: ss.badgeOk },
    warn: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    err: { bg: ss.badgeErrBg, color: ss.badgeErr },
    info: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
    purple: { bg: ss.badgePurpleBg, color: ss.badgePurple },
  }[variant];

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: map.bg,
        color: map.color,
        flexShrink: 0,
      }}
    >
      {text}
    </span>
  );
}
