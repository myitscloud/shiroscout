// src/hooks/useSortable.ts
//
// Reusable column sorting hook for ShiroScout tables.
// Provides sorted data, sort key, sort direction, and a toggle function
// with ▲/▼ indicator helpers.

import { useCallback, useMemo, useState } from "react";

export type SortDir = "asc" | "desc";

export interface SortableResult<T> {
  /**
   * Returns the appropriate sort indicator for a column header.
   * Returns " ▲" if this column is sorted ascending,
   * " ▼" if descending, or "" if not the active sort column.
   */
  indicator: (key: string) => string;
  /** The currently active sort key */
  sortBy: string;
  /** The current sort direction */
  sortDir: SortDir;
  /** The sorted copy of the data array */
  sorted: T[];
  /**
   * Toggle sorting by the given key.
   * If the key is already active, the direction is reversed.
   * If a different key is clicked, direction resets to "asc".
   */
  toggleSort: (key: string) => void;
}

/**
 * A generic hook for column sorting on any array of objects.
 *
 * @param data - The source array to sort (will not be mutated).
 * @param defaultSortBy - Optional initial sort key (default "").
 * @param defaultSortDir - Optional initial sort direction (default "asc").
 * @param compareFn - Optional custom comparator.
 *   If omitted, values are compared as strings via localeCompare.
 */
export function useSortable<T>(
  data: T[],
  defaultSortBy = "",
  defaultSortDir: SortDir = "asc",
  compareFn?: (a: T, b: T, key: string, dir: SortDir) => number
): SortableResult<T> {
  const [sortBy, setSortBy] = useState<string>(defaultSortBy);
  const [sortDir, setSortDir] = useState<SortDir>(defaultSortDir);

  const toggleSort = useCallback((key: string) => {
    setSortBy((prev) => {
      if (prev === key) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        return prev;
      }
      setSortDir("asc");
      return key;
    });
  }, []);

  const sorted = useMemo(() => {
    if (!sortBy) {
      return data;
    }

    return [...data].sort((a, b) => {
      if (compareFn) {
        return compareFn(a, b, sortBy, sortDir);
      }

      // Access properties via bracket notation with internal cast
      // (T is no longer constrained to Record<string, unknown> to avoid index signature issues)
      const aVal = (a as Record<string, unknown>)[sortBy] as string | number | boolean | null | undefined;
      const bVal = (b as Record<string, unknown>)[sortBy] as string | number | boolean | null | undefined;

      // Handle null/undefined — push to end regardless of direction
      if (aVal == null && bVal == null) {
        return 0;
      }
      if (aVal == null) {
        return 1;
      }
      if (bVal == null) {
        return -1;
      }

      let cmp = 0;

      if (typeof aVal === "number" && typeof bVal === "number") {
        cmp = aVal - bVal;
      } else if (typeof aVal === "boolean" && typeof bVal === "boolean") {
        cmp = aVal === bVal ? 0 : aVal ? -1 : 1;
      } else {
        cmp = String(aVal).localeCompare(String(bVal), undefined, {
          sensitivity: "base",
        });
      }

      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [data, sortBy, sortDir, compareFn]);

  const indicator = useCallback(
    (key: string): string => {
      if (sortBy !== key) {
        return "";
      }
      return sortDir === "asc" ? " ▲" : " ▼";
    },
    [sortBy, sortDir]
  );

  return { sorted, sortBy, sortDir, toggleSort, indicator };
}
