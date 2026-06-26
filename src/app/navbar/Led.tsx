import { useState } from "react";
import { ss } from "@/features/shell/theme";
import type { LedColor } from "../navbar-types";

// ─── LED colors ────────────────────────────────────────────────
const LED_COLORS = {
  green: { bg: ss.ledGreen, shadow: `0 0 7px ${ss.ledGreenGlow}` },
  yellow: { bg: ss.ledYellow, shadow: `0 0 7px ${ss.ledYellowGlow}` },
  red: { bg: ss.ledRed, shadow: `0 0 7px ${ss.ledRedGlow}` },
  grey: { bg: "#484f58", shadow: "none" },
  na: { bg: "#2d333b", shadow: "none" },
} as const;

// ─── Led Component ────────────────────────────────────────────
interface LedProps {
  color: LedColor;
  label: string;
  pulse?: boolean;
  tip: string;
}

export function Led({ color, pulse, label, tip }: LedProps) {
  const [hovered, setHovered] = useState(false);
  const { bg, shadow } = LED_COLORS[color];

  return (
    <div
      onBlur={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setHovered((h) => !h);
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      role="tooltip"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        position: "relative",
        cursor: "default",
      }}
      tabIndex={0}
    >
      <div
        style={{
          width: 9,
          height: 9,
          borderRadius: "50%",
          background: bg,
          boxShadow: shadow,
          flexShrink: 0,
          transition: "background .3s, box-shadow .3s",
          animation: pulse ? "ledpulse 1.2s ease-in-out infinite" : "none",
        }}
      />
      <span
        style={{
          fontSize: 10,
          color: ss.textSecondary,
          fontFamily: ss.fontMono,
          letterSpacing: ".02em",
        }}
      >
        {label}
      </span>
      {hovered && (
        <div
          style={{
            position: "absolute",
            bottom: "calc(100% + 10px)",
            left: "50%",
            transform: "translateX(-50%)",
            background: ss.bgBase,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            padding: "6px 10px",
            fontSize: 11,
            color: ss.textSecondary,
            whiteSpace: "pre",
            zIndex: 9999,
            pointerEvents: "none",
            lineHeight: 1.6,
            minWidth: 180,
          }}
        >
          {tip}
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: "50%",
              transform: "translateX(-50%)",
              borderWidth: 5,
              borderStyle: "solid",
              borderColor: `${ss.bgBase} transparent transparent transparent`,
            }}
          />
        </div>
      )}
    </div>
  );
}

// ─── LedSep Component ─────────────────────────────────────────
export function LedSep() {
  return <div style={{ width: 1, height: 14, background: ss.border }} />;
}
