// src/lib/export-utils.ts
//
// Reusable browser-based export utilities for ShiroScout.
// Uses Blob + URL.createObjectURL + temporary <a> download pattern.
// No external dependencies — works in any modern browser.

/**
 * Convert an array of objects to CSV string.
 * - Extracts headers from the keys of the first object.
 * - Escapes commas, quotes, and newlines in cell values.
 * - Returns the CSV text content.
 */
function toCsvString(data: Record<string, unknown>[]): string {
  if (data.length === 0) {
    return "";
  }

  const headers = Object.keys(data[0]);

  const escapeCell = (val: unknown): string => {
    const str = val == null ? "" : String(val);
    // If the value contains commas, double-quotes, or newlines, wrap in quotes
    if (
      str.includes(",") ||
      str.includes('"') ||
      str.includes("\n") ||
      str.includes("\r")
    ) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [];

  // Header row
  lines.push(headers.map(escapeCell).join(","));

  // Data rows
  for (const row of data) {
    lines.push(headers.map((h) => escapeCell(row[h])).join(","));
  }

  return lines.join("\r\n");
}

/**
 * Trigger a browser file download from a Blob.
 *
 * @param blob - The Blob to download.
 * @param filename - The suggested filename for the download.
 */
function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export data as a CSV file download.
 *
 * @param data - Array of flat objects. Keys become CSV column headers.
 * @param filename - The output filename (e.g. "services.csv").
 *
 * @example
 * ```ts
 * exportToCsv(
 *   services.map(s => ({ Name: s.name, Status: s.status, Startup: s.startup })),
 *   "services.csv"
 * );
 * ```
 */
export function exportToCsv(
  data: Record<string, unknown>[],
  filename: string
): void {
  const csv = toCsvString(data);
  const bom = "\uFEFF"; // UTF-8 BOM so Excel recognises UTF-8
  const blob = new Blob([bom + csv], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, filename);
}

/**
 * Export data as a JSON file download.
 *
 * @param data - Any JSON serialisable value.
 * @param filename - The output filename (e.g. "drives.json").
 *
 * @example
 * ```ts
 * exportToJson(drives, "drives.json");
 * ```
 */
export function exportToJson(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
  triggerDownload(blob, filename);
}
