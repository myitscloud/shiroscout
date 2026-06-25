// src/app/sidenav.tsx
//
// Collapsible left sidebar navigation.
// Config lives in sidenav-config.tsx — this file handles rendering only.
//
// ⚠️ CRITICAL: toggleCollapse MUST use functional setState(prev => !prev)
// to avoid stale closure bug that causes "collapses once, never re-expands".

import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  collapsed: boolean;
  item: NavItemDef;
  onClick: () => void;
}

function NavItem({ item, active, onClick, collapsed }: NavItemProps) {
  const ss = useSs();
  const [hovered, setHovered] = useState(false);

  const bg = active ? ss.bgActive : hovered ? ss.bgHover : "transparent";

  const color = active
    ? ss.accentBlue
    : hovered
      ? ss.textPrimary
      : ss.textSecondary;

  const content = (
    <div
      aria-label={item.label}
      onBlur={() => setHovered(false)}
      onClick={onClick}
      onFocus={() => setHovered(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      role="link"
      style={{
        display: "flex",
        alignItems: "center",
        gap: collapsed ? 0 : 10,
        padding: collapsed ? "10px 0" : "8px 14px",
        background: bg,
        color,
        cursor: "pointer",
        borderLeft: `2px solid ${active ? ss.accentBlue : "transparent"}`,
        transition: "all 0.15s ease",
        userSelect: "none",
        position: "relative",
        justifyContent: collapsed ? "center" : "flex-start",
        width: "100%",
        outline: "none",
      }}
      tabIndex={0}
    >
      {/* Icon wrapper to ensure centered and consistent size */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 24,
          height: 24,
          flexShrink: 0,
        }}
      >
        {item.icon}
      </div>

      {/* Label with scale/opacity/width transition */}
      <span
        style={{
          flex: collapsed ? "0 0 0px" : "1 1 auto",
          fontSize: 12,
          opacity: collapsed ? 0 : 1,
          transform: collapsed
            ? "scale(0.9) translateX(-6px)"
            : "scale(1) translateX(0)",
          transition:
            "opacity 0.15s ease, transform 0.15s ease, flex 0.15s ease",
          whiteSpace: "nowrap",
          overflow: "hidden",
          marginLeft: collapsed ? 0 : 2,
        }}
      >
        {item.label}
      </span>

      {/* Badge */}
      {item.badge && !collapsed && (
        <NavBadge text={item.badge.text} variant={item.badge.variant} />
      )}
    </div>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{content}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={12}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span>{item.label}</span>
            {item.badge && (
              <NavBadge text={item.badge.text} variant={item.badge.variant} />
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    );
  }

  return content;
}

export function ShiroSidenav() {
  const ss = useSs();
  const navigate = useNavigate();
  const location = useLocation();

  // Start EXPANDED (false = expanded). No localStorage - that was causing sticky "collapsed by default".
  const [collapsed, setCollapsed] = useState(false);

  const width = collapsed ? 60 : ss.navWidth;

  return (
    <nav
      key={width} // Force re-render when width changes
      style={{
        width,
        position: "relative",
        zIndex: 50,
        background: "rgba(22, 27, 34, 0.75)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderRight: "1px solid rgba(255,255,255,0.06)",
        boxShadow: "4px 0 24px rgba(0,0,0,0.3)",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        fontFamily: ss.fontUI,
        transition: "width 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
        overflow: "hidden",
      }}
    >
      {/* Scrollable Nav Area */}
      <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden" }}>
        {NAV_SECTIONS.map((section, si) => (
          <div key={si}>
            {/* Section header */}
            {section.title && (
              <div
                style={{
                  padding: collapsed ? "10px 0 0 0" : "14px 14px 4px",
                  fontSize: 10,
                  fontWeight: 600,
                  color: ss.textMuted,
                  letterSpacing: ".09em",
                  textTransform: "uppercase",
                  opacity: collapsed ? 0 : 1,
                  height: collapsed ? 10 : "auto",
                  transition:
                    "opacity 0.15s ease, height 0.15s ease, padding 0.15s ease",
                  whiteSpace: "nowrap",
                  textAlign: collapsed ? "center" : "left",
                  overflow: "hidden",
                }}
              >
                {collapsed ? "—" : section.title}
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
                  collapsed={collapsed}
                  item={item}
                  key={item.path}
                  onClick={() => navigate(item.path)}
                />
              );
            })}

            {/* Section separator */}
            {si < NAV_SECTIONS.length - 1 && (
              <div
                style={{
                  height: 1,
                  background: ss.border,
                  margin: collapsed ? "6px 12px" : "6px 14px",
                  transition: "margin 0.15s ease",
                }}
              />
            )}
          </div>
        ))}
      </div>

      {/* Sidenav Footer Toggle — must be clickable at ALL sizes */}
      <div style={{ height: 1, background: ss.border, flexShrink: 0 }} />
      <div
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        onClick={() => setCollapsed((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setCollapsed((prev) => !prev);
          }
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = ss.textPrimary;
          e.currentTarget.style.background = ss.bgHover;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = ss.textSecondary;
          e.currentTarget.style.background = "transparent";
        }}
        role="button"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "flex-end",
          padding: "10px 14px",
          cursor: "pointer",
          color: ss.textSecondary,
          background: "transparent",
          transition: "all 0.15s ease",
          userSelect: "none",
          outline: "none",
          flexShrink: 0,
        }}
        tabIndex={0}
      >
        {collapsed ? (
          <svg
            fill="none"
            height="16"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="16"
            xmlns="http://www.w3.org/2000/svg"
          >
            <title>Expand</title>
            <polyline points="9 18 15 12 9 6" />
          </svg>
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              width: "100%",
              justifyContent: "space-between",
            }}
          >
            <span style={{ fontSize: 11, color: ss.textMuted }}>
              Collapse Sidenav
            </span>
            <svg
              fill="none"
              height="16"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="16"
              xmlns="http://www.w3.org/2000/svg"
            >
              <title>Collapse</title>
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </div>
        )}
      </div>
    </nav>
  );
}