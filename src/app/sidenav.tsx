// src/app/sidenav.tsx
//
// Collapsible left sidebar navigation — container only.
// v2 — Added connected host indicator at top of sidebar.
// Sub-components: NavBadge, NavItem, SidenavToggle, SectionRenderer
// Config lives in sidenav-config.tsx
//
// ⚠️ CRITICAL: toggleCollapse MUST use functional setState(prev => !prev)
// to avoid stale closure bug that causes "collapses once, never re-expands".

import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { useSs } from "@/features/shell/theme";
import { NAV_SECTIONS } from "./sidenav-config";
import { SectionRenderer } from "./sidenav/SectionRenderer";
import { SidenavToggle } from "./sidenav/SidenavToggle";

export function ShiroSidenav() {
  const ss = useSs();
  const navigate = useNavigate();
  const location = useLocation();
  const { pcName, env } = useEnvironment();
  const hasHost = !!pcName && pcName !== "" && pcName !== "LOCALHOST";

  // Start EXPANDED (false = expanded). No localStorage — that was causing sticky "collapsed by default".
  const [collapsed, setCollapsed] = useState(false);

  const width = collapsed ? 60 : ss.navWidth;

  return (
    <nav
      key={width} // Force re-render when width changes
      style={{
        width,
        position: "relative",
        zIndex: 50,
        background: ss.bgSurface + "bf",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderRight: `1px solid ${ss.border}`,
        boxShadow: `4px 0 24px rgba(0,0,0,0.3)`,
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        fontFamily: ss.fontUI,
        transition: "width 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
        overflow: "hidden",
      }}
    >
      {/* Connected Host Indicator */}
      {!collapsed && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 12px",
            borderBottom: `1px solid ${ss.border}`,
            fontSize: 10,
            color: ss.textMuted,
            flexShrink: 0,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: hasHost
                ? env.online === "online"
                  ? "#3fb950"
                  : env.online === "slow"
                    ? "#d29922"
                    : "#f85149"
                : "#6b7280",
              flexShrink: 0,
            }}
          />
          <span
            style={{
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              fontWeight: hasHost ? 600 : 400,
              color: hasHost ? ss.textPrimary : ss.textMuted,
            }}
          >
            {hasHost ? pcName : "No host connected"}
          </span>
          {hasHost && (
            <span style={{ marginLeft: "auto", fontSize: 9, opacity: 0.6 }}>
              {env.latency}ms
            </span>
          )}
        </div>
      )}

      {/* Scrollable Nav Area */}
      <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden" }}>
        {NAV_SECTIONS.map((section, si) => (
          <SectionRenderer
            collapsed={collapsed}
            isLast={si === NAV_SECTIONS.length - 1}
            key={si}
            location={location}
            navigate={navigate}
            section={section}
          />
        ))}
      </div>

      {/* Sidenav Footer Toggle — must be clickable at ALL sizes */}
      <div style={{ height: 1, background: ss.border, flexShrink: 0 }} />
      <SidenavToggle collapsed={collapsed} onToggle={setCollapsed} />
    </nav>
  );
}
