// src/app/sidenav/NavItem.tsx
//
// Individual navigation link item with hover state, keyboard a11y,
// and optional Tooltip wrapper when sidenav is collapsed.

import { useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useSs } from "@/features/shell/theme";
import type { NavItemDef } from "../sidenav-config";
import { NavBadge } from "./NavBadge";

interface NavItemProps {
  active: boolean;
  collapsed: boolean;
  disabled?: boolean;
  item: NavItemDef;
  onClick: () => void;
}

export function NavItem({ item, active, onClick, collapsed, disabled }: NavItemProps) {
  const ss = useSs();
  const [hovered, setHovered] = useState(false);

  const bg = active ? ss.bgActive : hovered ? (disabled ? "transparent" : ss.bgHover) : "transparent";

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