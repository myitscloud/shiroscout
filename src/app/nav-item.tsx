import { useState } from "react";
import { ss } from "@/features/shell/theme";
import type { NavItemDef } from "./sidenav";

// ─── Badge ──────────────────────────────────────────────────

export function NavBadge({ text, variant }: { text: string; variant: string }) {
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

// ─── Lock icon ──────────────────────────────────────────────

export function LockIcon() {
  return (
    <svg
      fill="none"
      height="11"
      stroke="currentColor"
      strokeWidth="2"
      style={{ flexShrink: 0, color: ss.textMuted }}
      viewBox="0 0 24 24"
      width="11"
    >
      <rect height="11" rx="2" width="18" x="3" y="11" />
      <path d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
  );
}

// ─── NavItem ────────────────────────────────────────────────

interface NavItemProps {
  active: boolean;
  item: NavItemDef;
  locked: boolean;
  onClick: () => void;
  tooltip: string;
}

export function NavItem({ item, active, locked, tooltip, onClick }: NavItemProps) {
  const [hovered, setHovered] = useState(false);
  const [tipVisible, setTipVisible] = useState(false);

  const bg = active ? ss.bgActive : hovered ? ss.bgHover : "transparent";

  const color = active
    ? ss.accentBlue
    : hovered
      ? ss.textPrimary
      : ss.textSecondary;

  const opacity = locked ? 0.45 : 1;
  const cursor = locked ? "not-allowed" : "pointer";

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => {
        setHovered(true);
        if (locked) setTipVisible(true);
      }}
      onMouseLeave={() => {
        setHovered(false);
        setTipVisible(false);
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 14px",
        background: locked ? "transparent" : bg,
        color: locked ? ss.textSecondary : color,
        cursor,
        borderLeft: `2px solid ${active && !locked ? ss.accentBlue : "transparent"}`,
        opacity,
        transition: "all .12s",
        userSelect: "none",
        position: "relative",
      }}
    >
      {item.icon}
      <span style={{ flex: 1, fontSize: 12 }}>{item.label}</span>
      {locked ? (
        <LockIcon />
      ) : (
        item.badge && (
          <NavBadge text={item.badge.text} variant={item.badge.variant} />
        )
      )}

      {/* Lock tooltip */}
      {locked && tipVisible && tooltip && (
        <div
          style={{
            position: "absolute",
            left: "calc(100% + 8px)",
            top: "50%",
            transform: "translateY(-50%)",
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.3)",
            borderRadius: 5,
            padding: "6px 10px",
            fontSize: 11,
            color: ss.badgeErr,
            whiteSpace: "pre",
            zIndex: 9999,
            pointerEvents: "none",
            lineHeight: 1.5,
            maxWidth: 220,
          }}
        >
          <svg
            fill="none"
            height="11"
            stroke="currentColor"
            strokeWidth="2"
            style={{ marginRight: 4, verticalAlign: "middle" }}
            viewBox="0 0 24 24"
            width="11"
          >
            <rect height="11" rx="2" width="18" x="3" y="11" />
            <path d="M7 11V7a5 5 0 0110 0v4" />
          </svg>
          {tooltip}
        </div>
      )}
    </div>
  );
}