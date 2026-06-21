import type { FileEntry } from "@/lib/tauri-commands";

interface FileIconProps {
  entry: FileEntry;
}

export function FileIcon({ entry }: FileIconProps) {
  if (entry.isDir) {
    return (
      <svg
        fill="none"
        height="14"
        stroke="#d29922"
        strokeWidth="2"
        style={{ flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="14"
      >
        <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
      </svg>
    );
  }
  const ext = (entry.name ?? "").split(".").pop()?.toLowerCase() ?? "";
  const isImage = ["png", "jpg", "jpeg", "gif", "bmp", "svg", "ico"].includes(
    ext
  );
  const isDoc = [
    "txt",
    "md",
    "json",
    "xml",
    "csv",
    "log",
    "ps1",
    "bat",
    "cmd",
  ].includes(ext);
  const isArchive = ["zip", "rar", "7z", "tar", "gz"].includes(ext);
  const isExe = ["exe", "msi", "dll"].includes(ext);

  if (isImage) {
    return (
      <svg
        fill="none"
        height="14"
        stroke="#58a6ff"
        strokeWidth="2"
        style={{ flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="14"
      >
        <rect height="18" rx="2" width="18" x="3" y="3" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="M21 15l-5-5L5 21" />
      </svg>
    );
  }
  if (isDoc) {
    return (
      <svg
        fill="none"
        height="14"
        stroke="#8b949e"
        strokeWidth="2"
        style={{ flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="14"
      >
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" x2="8" y1="13" y2="13" />
        <line x1="16" x2="8" y1="17" y2="17" />
      </svg>
    );
  }
  if (isArchive) {
    return (
      <svg
        fill="none"
        height="14"
        stroke="#f0883e"
        strokeWidth="2"
        style={{ flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="14"
      >
        <path d="M21 8v13a2 2 0 01-2 2H5a2 2 0 01-2-2V3a2 2 0 012-2h7l7 7z" />
        <polyline points="16 2 16 8 22 8" />
        <line x1="10" x2="14" y1="12" y2="12" />
        <line x1="12" x2="12" y1="10" y2="14" />
      </svg>
    );
  }
  if (isExe) {
    return (
      <svg
        fill="none"
        height="14"
        stroke="#3fb950"
        strokeWidth="2"
        style={{ flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="14"
      >
        <polygon points="5 3 19 12 5 21 5 3" />
      </svg>
    );
  }
  return (
    <svg
      fill="none"
      height="14"
      stroke="#8b949e"
      strokeWidth="2"
      style={{ flexShrink: 0 }}
      viewBox="0 0 24 24"
      width="14"
    >
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}
