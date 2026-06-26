// src/app/sidenav/SectionRenderer.tsx
//
// Renders a single navigation section (title + items + optional separator).
// Consumed by ShiroSidenav's map over NAV_SECTIONS.

import type { Location } from "react-router";
import type { NavigateFunction } from "react-router";
import { useSs } from "@/features/shell/theme";
import type { NavSectionDef } from "../sidenav-config";
import { NavItem } from "./NavItem";

interface SectionRendererProps {
  collapsed: boolean;
  isLast: boolean;
  location: Location;
  navigate: NavigateFunction;
  section: NavSectionDef;
  si: number;
}

export function SectionRenderer({
  collapsed,
  isLast,
  location,
  navigate,
  section,
  si,
}: SectionRendererProps) {
  const ss = useSs();

  return (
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

      {/* Section separator (not after the last section) */}
      {!isLast && (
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
  );
}