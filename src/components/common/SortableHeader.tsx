// src/components/common/SortableHeader.tsx
// F-20: Reusable sortable column header with sort direction indicator.
import { memo, type CSSProperties } from "react";
import { ss } from "@/features/shell/theme";

interface SortableHeaderProps {
  /** Column key (passed to toggleSort) */
  column: string;
  /** Currently active sort column */
  sortBy: string;
  /** Current sort direction */
  sortDir: "asc" | "desc";
  /** Called when column header is clicked */
  onToggle: (column: string) => void;
  /** Display label */
  label: string;
  /** Flex value (default: 1) */
  flex?: number | string;
  /** Additional styles */
  style?: CSSProperties;
}

/**
 * A clickable column header that displays sort direction indicator.
 * Memoized to prevent re-renders when other columns change.
 *
 * @example
 * ```tsx
 * <SortableHeader column="name" sortBy={sortBy} sortDir={sortDir} onToggle={toggleSort} label="Name" flex={2} />
 * ```
 */
export const SortableHeader = memo(function SortableHeader({
  column,
  sortBy,
  sortDir,
  onToggle,
  label,
  flex = 1,
  style,
}: SortableHeaderProps) {
  const active = sortBy === column;
  const indicator = active ? (sortDir === "asc" ? " ↑" : " ↓") : "";

  return (
    <div
      onClick={() => onToggle(column)}
      role="columnheader"
      aria-sort={
        active ? (sortDir === "asc" ? "ascending" : "descending") : "none"
      }
      style={{
        flex,
        padding: "7px 10px",
        cursor: "pointer",
        userSelect: "none",
        fontSize: 10,
        fontWeight: 600,
        color: active ? ss.accentBlue : ss.textMuted,
        textTransform: "uppercase",
        letterSpacing: ".06em",
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {label}
      {indicator}
    </div>
  );
});

export default SortableHeader;
