import type { FileEntry } from "@/lib/tauri-commands";

export function formatSize(bytes: number): string {
  if (bytes === 0) {
    return "0 B";
  }
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const s = (bytes / 1024 ** i).toFixed(i > 0 ? 1 : 0);
  return `${s} ${units[i]}`;
}

export function formatDate(iso: string): string {
  if (!iso) {
    return "";
  }
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function filterEntries(
  entries: FileEntry[],
  query: string
): FileEntry[] {
  if (!query) {
    return entries;
  }
  return entries.filter((e) =>
    e.name.toLowerCase().includes(query.toLowerCase())
  );
}

export const QUICK_ACCESS: { label: string; path: string }[] = [
  { label: "Desktop", path: "C:\\Users\\Public\\Desktop" },
  { label: "Downloads", path: "C:\\Users\\Public\\Downloads" },
  { label: "Documents", path: "C:\\Users\\Public\\Documents" },
  { label: "C:\\", path: "C:\\" },
  { label: "D:\\", path: "D:\\" },
  { label: "Temp", path: "C:\\Windows\\Temp" },
  { label: "System32", path: "C:\\Windows\\System32" },
  { label: "Program Files", path: "C:\\Program Files" },
  { label: "Program Files (x86)", path: "C:\\Program Files (x86)" },
  { label: "AppData", path: "C:\\Users\\Public\\AppData" },
];
