// src/app/sidenav.tsx
//
// Collapsible left sidebar navigation — container only.
// Sub-components: NavBadge, NavItem, SidenavToggle, SectionRenderer
// Config lives in sidenav-config.tsx
//
// ⚠️ CRITICAL: toggleCollapse MUST use functional setState(prev => !prev)
// to avoid stale closure bug that causes "collapses once, never re-expands".

import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useSs } from "@/features/shell/theme";
import { NAV_SECTIONS } from "./sidenav-config";
import { SectionRenderer } from "./sidenav/SectionRenderer";
import { SidenavToggle } from "./sidenav/SidenavToggle";

export function ShiroSidenav() {
  const ss = useSs();
  const navigate = useNavigate();
  const location = useLocation();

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
            si={si}
          />
        ))}
      </div>

      {/* Sidenav Footer Toggle — must be clickable at ALL sizes */}
      <div style={{ height: 1, background: ss.border, flexShrink: 0 }} />
      <SidenavToggle collapsed={collapsed} onToggle={setCollapsed} />
    </nav>
  );
}
