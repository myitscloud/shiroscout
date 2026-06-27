// src/features/processes/components/CpuBar.tsx
// F-15: Memoized CPU usage bar component
import { memo } from "react";
import { ss } from "@/features/shell/theme";

interface CpuBarProps {
  value: number;
}

export const CpuBar = memo(function CpuBar({ value }: CpuBarProps) {
  const color =
    value > 80 ? ss.ledRed : value > 40 ? ss.ledYellow : ss.ledGreen;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
      <div
        style={{
          width: 50,
          height: 5,
          background: ss.borderSubtle,
          borderRadius: 3,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${Math.min(value, 100)}%`,
            height: "100%",
            background: color,
            borderRadius: 3,
            transition: "width .3s",
          }}
        />
      </div>
      <span
        style={{
          fontFamily: ss.fontMono,
          fontSize: 10,
          color: ss.textMuted,
        }}
      >
        {value.toFixed(1)}%
      </span>
    </div>
  );
});

export default CpuBar;
