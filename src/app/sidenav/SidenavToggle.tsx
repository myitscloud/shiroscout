// src/app/sidenav/SidenavToggle.tsx
//
// Footer toggle button that expands/collapses the sidenav.
// Uses functional setState to avoid stale closure bug.

import type { Dispatch, SetStateAction } from "react";
import { useSs } from "@/features/shell/theme";

interface SidenavToggleProps {
  collapsed: boolean;
  onToggle: Dispatch<SetStateAction<boolean>>;
}

export function SidenavToggle({ collapsed, onToggle }: SidenavToggleProps) {
  const ss = useSs();

  return (
    <div
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      onClick={() => onToggle((prev) => !prev)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggle((prev) => !prev);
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
  );
}