// src/components/common/SearchFilterBar.tsx
// F-19: Reusable search + filter bar for list pages.
import { type ReactNode, memo } from "react";
import { ss } from "@/features/shell/theme";

interface SearchFilterBarProps {
  /** Current search value */
  search: string;
  /** Called when search text changes */
  onSearchChange: (value: string) => void;
  /** Placeholder text for search input (default: "Search...") */
  placeholder?: string;
  /** Optional filter controls rendered after the search input */
  children?: ReactNode;
  /** Optional total count to display */
  count?: number;
}

/**
 * Reusable search bar with optional filter controls.
 * Memoized to prevent unnecessary re-renders.
 *
 * @example
 * ```tsx
 * <SearchFilterBar
 *   search={search}
 *   onSearchChange={setSearch}
 *   placeholder="Search processes..."
 *   count={filtered.length}
 * >
 *   <select onChange={(e) => setFilter(e.target.value)}>
 *     <option value="All">All</option>
 *     <option value="Running">Running</option>
 *   </select>
 * </SearchFilterBar>
 * ```
 */
export const SearchFilterBar = memo(function SearchFilterBar({
  search,
  onSearchChange,
  placeholder = "Search...",
  children,
  count,
}: SearchFilterBarProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
      }}
    >
      {/* Search input */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          background: ss.bgRaised,
          border: `1px solid ${ss.border}`,
          borderRadius: 6,
          padding: "0 10px",
          height: 34,
          flex: "0 1 220px",
        }}
      >
        <svg
          fill="none"
          height="11"
          stroke={ss.textMuted}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="11"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" x2="16.65" y1="21" y2="16.65" />
        </svg>
        <input
          aria-label={placeholder}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          style={{
            background: "none",
            border: "none",
            outline: "none",
            fontFamily: ss.fontUI,
            fontSize: 11,
            color: ss.textPrimary,
            width: "100%",
          }}
          value={search}
        />
        {search && (
          <button
            onClick={() => onSearchChange("")}
            style={{
              background: "none",
              border: "none",
              color: ss.textMuted,
              cursor: "pointer",
              fontSize: 14,
              padding: 0,
              lineHeight: 1,
            }}
            type="button"
          >
            ×
          </button>
        )}
      </div>

      {/* Optional filter controls */}
      {children}

      {/* Optional count badge */}
      {count !== undefined && (
        <span
          style={{
            fontSize: 10,
            color: ss.textMuted,
            marginLeft: "auto",
            whiteSpace: "nowrap",
          }}
        >
          {count} item{count !== 1 ? "s" : ""}
        </span>
      )}
    </div>
  );
});

export default SearchFilterBar;
