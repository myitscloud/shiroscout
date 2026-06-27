// src/features/processes/components/RamBar.tsx
// F-15: Memoized RAM usage bar component
import { memo } from "react";
import { ss } from "@/features/shell/theme";

interface RamBarProps {
  value: number;
}

export const RamBar = memo(function RamBar({ value }: RamBarProps) {
  const display = value >= 1024
    ? `${(value / 1024).toFixed(1)} GB`
    : `${value} MB`;
  return (
    <span
      style={{
        fontFamily: ss.fontMono,
        fontSize: 11,
        color: ss.textMuted,
      }}
    >
      {display}
    </span>
  );
});

export default RamBar;
