// src/components/common/VirtualizedTable.tsx
// F-16: Virtualized table wrapper using react-window List (v2.2.7 API).
// Renders only visible rows, dramatically reducing DOM nodes for long lists.
import { type CSSProperties, memo } from "react";
import { List } from "react-window";

interface VirtualizedTableProps<T> {
  itemCount: number;
  itemSize?: number;
  height?: number;
  width?: number | string;
  children: React.ComponentType<{ data: T; index: number; style: CSSProperties }>;
  itemData: T;
  overscanCount?: number;
  style?: CSSProperties;
  className?: string;
}

export function VirtualizedTable<T>({
  itemCount,
  itemSize = 48,
  height = 500,
  width = "100%",
  children,
  itemData,
  overscanCount = 5,
  style: outerStyle,
  className,
}: VirtualizedTableProps<T>) {
  if (itemCount === 0) return null;

  const RowComponent = children as React.ComponentType<any>;
  // In react-window v2, height and width are set via CSS (style prop instead of direct props)
  // rowProps and rowComponent are still the v2 API for passing data to row renderers
  return (
    <div style={{ height, width, ...outerStyle }} className={className}>
      <List
        style={{ height: "100%", width: "100%" }}
        rowCount={itemCount}
        rowHeight={itemSize}
        overscanCount={overscanCount}
        rowComponent={RowComponent as any}
        rowProps={{ data: itemData } as any}
      />
    </div>
  );
}

export default VirtualizedTable;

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