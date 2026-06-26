// src/app/sidenav/NavBadge.tsx
//
// Color-coded badge for nav items (err/warn/info/ai/new/ad).
// Consumed by NavItem and SidenavTooltip.

import { useSs } from "@/features/shell/theme";

export interface NavBadgeProps {
  text: string;
  variant: string;
}

export function NavBadge({ text, variant }: NavBadgeProps) {
  const ss = useSs();
  const styles: Record<string, React.CSSProperties> = {
    err: { background: ss.badgeErrBg, color: ss.badgeErr },
    warn: { background: ss.badgeWarnBg, color: ss.badgeWarn },
    info: { background: ss.badgeInfoBg, color: ss.badgeInfo },
    ai: { background: ss.badgePurpleBg, color: ss.badgePurple },
    new: { background: ss.accentBlueBg, color: ss.accentBlue },
    ad: { background: ss.accentBlueBg, color: ss.accentBlue },
  };

  return (
    <span
      style={{
        fontSize: 9,
        padding: "1px 6px",
        borderRadius: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        ...(styles[variant] ?? styles.info),
      }}
    >
      {text}
    </span>
  );
}