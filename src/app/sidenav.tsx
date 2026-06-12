// src/app/sidenav.tsx
//
// Collapsible left sidebar navigation.
// Config lives in sidenav-config.tsx — this file handles rendering only.

import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ss } from "@/features/shell/theme";
import { useThemeMode } from "@/features/shell/theme-mode";
import type { NavItemDef } from "./sidenav-config";
import { NAV_SECTIONS } from "./sidenav-config";

// ─── Badge component ──────────────────────────────────────────
function NavBadge({ text, variant }: { text: string; variant: string }) {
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

// ─── Main Sidenav ─────────────────────────────────────────────
export function ShiroSidenav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { mode, toggleMode } = useThemeMode();

  return (
    <nav
      style={{
        width: ss.navWidth,
        background: ss.bgSurface,
        borderRight: `1px solid ${ss.border}`,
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

      {/* Footer */}
      <div
        style={{
          marginTop: "auto",
          padding: "10px 14px",
          borderTop: `1px solid ${ss.border}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            width: "100%",
          }}
        >
          {/* Dark mode toggle */}
          <button
            onClick={toggleMode}
            title={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 26,
              height: 26,
              borderRadius: 6,
              background: "transparent",
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
              cursor: "pointer",
              flexShrink: 0,
              transition: "all .12s",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = ss.bgHover;
              (e.currentTarget as HTMLElement).style.color = ss.textPrimary;
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = "transparent";
              (e.currentTarget as HTMLElement).style.color = ss.textSecondary;
            }}
          >
            {mode === "dark" ? (
              <svg fill="none" height="13" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="13">
                <title>Light mode</title>
                <circle cx="12" cy="12" r="5" />
                <line x1="12" x2="12" y1="1" y2="3" />
                <line x1="12" x2="12" y1="21" y2="23" />
                <line x1="4.22" x2="5.64" y1="4.22" y2="5.64" />
                <line x1="18.36" x2="19.78" y1="18.36" y2="19.78" />
                <line x1="1" x2="3" y1="12" y2="12" />
                <line x1="21" x2="23" y1="12" y2="12" />
                <line x1="4.22" x2="5.64" y1="19.78" y2="18.36" />
                <line x1="18.36" x2="19.78" y1="5.64" y2="4.22" />
              </svg>
            ) : (
              <svg fill="none" height="13" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="13">
                <title>Dark mode</title>
                <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </nav>
  );
}