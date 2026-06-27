// src/components/common/VirtualizedTable.tsx
// F-16: Virtualized table wrapper using react-window FixedSizeList.
// Renders only visible rows, dramatically reducing DOM nodes for long lists.
import { type CSSProperties, memo } from "react";
import { type ListChildComponentProps, FixedSizeList as List } from "react-window";

interface VirtualizedTableProps<T> {
  /** Total number of rows */
  itemCount: number;
  /** Row height in pixels */
  itemSize?: number;
  /** Height of the virtualized container in pixels */
  height?: number;
  /** Width of the virtualized container (default: "100%") */
  width?: number | string;
  /** Render function for each row */
  children: React.ComponentType<ListChildComponentProps<T>>;
  /** Item data passed to the row renderer */
  itemData: T;
  /** Optional overscan count (default: 5) */
  overscanCount?: number;
  /** Optional outer element style */
  style?: CSSProperties;
  /** Optional className */
  className?: string;
}

/**
 * Virtualized table body — renders only visible rows using react-window.
 * Wraps FixedSizeList for type-safe usage.
 *
 * @example
 * ```tsx
 * <VirtualizedTable
 *   itemCount={filtered.length}
 *   itemSize={48}
 *   height={600}
 *   itemData={filtered}
 * >
 *   {ProcessRow}
 * </VirtualizedTable>
 * ```
 */
export function VirtualizedTable<T>({
  itemCount,
  itemSize = 48,
  height = 500,
  width = "100%",
  children: RowComponent,
  itemData,
  overscanCount = 5,
  style,
  className,
}: VirtualizedTableProps<T>) {
  if (itemCount === 0) {
    return null;
  }

  return (
    <div style={{ ...style }} className={className}>
      <List
        height={height}
        itemCount={itemCount}
        itemSize={itemSize}
        width={width}
        itemData={itemData}
        overscanCount={overscanCount}
      >
        {RowComponent}
      </List>
    </div>
  );
}

export default VirtualizedTable;

/**
 * Memoized process row component to prevent re-renders of unchanged rows.
 * Wrapped with React.memo so it only re-renders when its specific data changes.
 */
export const MemoizedRow = memo(function MemoizedRow<T extends { id?: string | number }>({
  data,
  index,
  style,
  render,
}: {
  data: T[];
  index: number;
  style: CSSProperties;
  render: (item: T, index: number, style: CSSProperties) => React.ReactNode;
}) {
  const item = data[index];
  return <>{render(item, index, style)}</>;
});
