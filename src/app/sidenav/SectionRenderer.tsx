// src/app/sidenav/SectionRenderer.tsx
//
// Renders a single navigation section (title + items + optional separator).
// v2 — Supports hostRequired / hostLocked section states.

import type { Location } from "react-router";
import type { NavigateFunction } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { useSs } from "@/features/shell/theme";
import type { NavSectionDef } from "../sidenav-config";
import { NavItem } from "./NavItem";

interface SectionRendererProps {
  collapsed: boolean;
  isLast: boolean;
  location: Location;
  navigate: NavigateFunction;
  section: NavSectionDef;
}

export function SectionRenderer({
  collapsed,
  isLast,
  location,
  navigate,
  section,
}: SectionRendererProps) {
  const ss = useSs();
  const { pcName } = useEnvironment();
  const hasHost = !!pcName && pcName !== "" && pcName !== "LOCALHOST";

  // Determine if this section should be dimmed/locked
  const isDimmed = section.hostRequired && !hasHost;
  const showLock = section.hostLocked && hasHost;

  return (
    <div
      title={
        isDimmed
          ? "Connect to a host first to use these tools"
          : showLock
            ? "Runs on local machine regardless of connected host"
            : undefined
      }
      style={{
        opacity: isDimmed ? 0.4 : 1,
        cursor: isDimmed ? "default" : undefined,
        transition: "opacity 0.2s ease",
      }}
    >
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
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          {collapsed ? "—" : section.title}
          {showLock && !collapsed && (
            <svg
              fill="none"
              height="9"
              stroke={ss.textMuted}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="9"
              style={{ opacity: 0.5 }}
            >
              <rect height="11" rx="2" width="18" x="3" y="11" />
              <path d="M7 11V7a5 5 0 0110 0v4" />
            </svg>
          )}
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
            disabled={isDimmed}
            item={item}
            key={item.path}
            onClick={() => {
              if (isDimmed) return;
              navigate(item.path);
            }}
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