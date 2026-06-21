// src/app/sidenav.tsx
//
// Collapsible left sidebar navigation.
// Config lives in sidenav-config.tsx — this file handles rendering only.

import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useSs } from "@/features/shell/theme";
import type { NavItemDef } from "./sidenav-config";
import { NAV_SECTIONS } from "./sidenav-config";

// ─── Badge component ──────────────────────────────────────────
function NavBadge({ text, variant }: { text: string; variant: string }) {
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

// ─── Individual nav item ──────────────────────────────────────
interface NavItemProps {
  active: boolean;
  item: NavItemDef;
  onClick: () => void;
}

function NavItem({ item, active, onClick }: NavItemProps) {
  const ss = useSs();
  const [hovered, setHovered] = useState(false);

  const bg = active ? ss.bgActive : hovered ? ss.bgHover : "transparent";

  const color = active
    ? ss.accentBlue
    : hovered
      ? ss.textPrimary
      : ss.textSecondary;

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 14px",
        background: bg,
        color,
        cursor: "pointer",
        borderLeft: `2px solid ${active ? ss.accentBlue : "transparent"}`,
        transition: "all .12s",
        userSelect: "none",
        position: "relative",
      }}
    >
      {item.icon}
      <span style={{ flex: 1, fontSize: 12 }}>{item.label}</span>
      {item.badge && (
        <NavBadge text={item.badge.text} variant={item.badge.variant} />
      )}
    </div>
  );
}

export function ShiroSidenav() {
  const ss = useSs();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <nav
      style={{
        width: ss.navWidth,
        background: "rgba(22, 27, 34, 0.75)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderRight: "1px solid rgba(255,255,255,0.06)",
        boxShadow: "4px 0 24px rgba(0,0,0,0.3)",
        display: "flex",
        flexDirection: "column",
        overflowY: "auto",
        flexShrink: 0,
        fontFamily: ss.fontUI,
      }}
    >
      {NAV_SECTIONS.map((section, si) => (
        <div key={si}>
          {/* Section header */}
          {section.title && (
            <div
              style={{
                padding: "14px 14px 4px",
                fontSize: 10,
                fontWeight: 600,
                color: ss.textMuted,
                letterSpacing: ".09em",
                textTransform: "uppercase",
              }}
            >
              {section.title}
            </div>
          )}

          {/* Items */}
          {section.items.map((item) => {
            const active =
              location.pathname === item.path ||
              (item.path === "/dashboard" && location.pathname === "/");

            return (
              <NavItem
                active={active}
                item={item}
                key={item.path}
                onClick={() => navigate(item.path)}
              />
            );
          })}

          {/* Section separator */}
          {si < NAV_SECTIONS.length - 1 && (
            <div
              style={{ height: 1, background: ss.border, margin: "6px 14px" }}
            />
          )}
        </div>
      ))}
    </nav>
  );
}
