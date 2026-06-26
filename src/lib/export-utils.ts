// ─── Export utilities: CSV / JSON download blobs ─────────────
//
// Both functions create a temporary anchor element in the DOM and
// trigger a file download — no extra dependencies required.

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToCsv(
  data: Record<string, unknown>[],
  filename: string
): void {
  if (!data.length) {
    return;
  }
  const headers = Object.keys(data[0]);
  function esc(val: unknown): string {
    const s = val == null ? "" : String(val);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }
  const rows = [headers.map(esc).join(",")];
  for (const row of data) {
    rows.push(headers.map((h) => esc(row[h])).join(","));
  }
  const bom = "\uFEFF";
  const blob = new Blob([bom + rows.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerDownload(blob, filename);
}

export function exportToJson(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  triggerDownload(blob, filename);
}