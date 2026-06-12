// src/features/file-explorer/file-explorer.tsx
//
// File Explorer Integration — browse, view, copy, move, and delete files/folders.
// Item 8 of Phase 2 roadmap.

import { useState, useEffect, useCallback } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  getDirectoryContents,
  getFileInfo,
  openFileLocation,
  deleteFile,
  copyFile,
  moveFile,
  type FileEntry,
  type FileInfoDetail,
} from "@/lib/tauri-commands";

// ─── Micro-components ─────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 13,
        fontWeight: 600,
        color: ss.textPrimary,
        marginBottom: 12,
        fontFamily: ss.fontUI,
      }}
    >
      {children}
    </div>
  );
}

function Card({
  children,
  style,
  onClick,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  maxLength?: number;
  onClick?: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      onClick={onClick}
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 16,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function ActionBtn({
  label,
  onClick,
  variant = "default",
  disabled,
  title,
}: {
  label: string;
  onClick: () => void;
  variant?: "default" | "danger" | "primary";
  disabled?: boolean;
  title?: string;
}) {
  const bgMap: Record<string, string> = {
    default: ss.bgHover,
    danger: "rgba(248,81,73,.12)",
    primary: ss.accentBlueBg,
  };
  const colorMap: Record<string, string> = {
    default: ss.textPrimary,
    danger: "#f85149",
    primary: ss.accentBlue,
  };
  const borderMap: Record<string, string> = {
    default: ss.border,
    danger: "rgba(248,81,73,.3)",
    primary: `1px solid ${ss.accentBlue}`,
  };
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      title={title}
      style={{
        padding: "5px 12px",
        borderRadius: 5,
        background: bgMap[variant],
        border: borderMap[variant],
        color: colorMap[variant],
        fontSize: 11,
        cursor: disabled ? "not-allowed" : "pointer",
        fontFamily: ss.fontUI,
        opacity: disabled ? 0.5 : 1,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  );
}

function InputField({
  maxLength,
  value,
  onChange,
  placeholder,
  label,
  style,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
  style?: React.CSSProperties;
  maxLength?: number;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, ...style }}>
      {label && (
        <span style={{ fontSize: 10, color: ss.textMuted, fontWeight: 600 }}>
          {label}
        </span>
      )}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        style={{
          padding: "6px 10px",
          borderRadius: 5,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          color: ss.textPrimary,
          fontSize: 12,
          fontFamily: ss.fontMono,
          outline: "none",
          width: "100%",
          boxSizing: "border-box",
        }}
      />
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────

function formatSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const s = (bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0);
  return `${s} ${units[i]}`;
}

function formatDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getFileIcon(entry: FileEntry): React.ReactNode {
  if (entry.isDir) {
    return (
      <svg
        fill="none"
        height="14"
        stroke="#d29922"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="14"
        style={{ flexShrink: 0 }}
      >
        <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
      </svg>
    );
  }
  const ext = entry.name.split(".").pop()?.toLowerCase() ?? "";
  const isImage = ["png", "jpg", "jpeg", "gif", "bmp", "svg", "ico"].includes(ext);
  const isDoc = ["txt", "md", "json", "xml", "csv", "log", "ps1", "bat", "cmd"].includes(ext);
  const isArchive = ["zip", "rar", "7z", "tar", "gz"].includes(ext);
  const isExe = ["exe", "msi", "dll"].includes(ext);

  if (isImage) {
    return (
      <svg
        fill="none"
        height="14"
        stroke="#58a6ff"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="14"
        style={{ flexShrink: 0 }}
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
        viewBox="0 0 24 24"
        width="14"
        style={{ flexShrink: 0 }}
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
        viewBox="0 0 24 24"
        width="14"
        style={{ flexShrink: 0 }}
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
        viewBox="0 0 24 24"
        width="14"
        style={{ flexShrink: 0 }}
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
      viewBox="0 0 24 24"
      width="14"
      style={{ flexShrink: 0 }}
    >
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

// ─── Quick-access shortcuts ───────────────────────────────────

const QUICK_ACCESS: { label: string; path: string }[] = [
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

// ─── Main Component ───────────────────────────────────────────

export default function FileExplorerPage() {
  const { addLog } = useEnvironment();

  // Navigation state
  const [currentPath, setCurrentPath] = useState("C:\\");
  const [history, setHistory] = useState<string[]>(["C:\\"]);
  const [historyIdx, setHistoryIdx] = useState(0);

  // Data
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Selection
  const [selectedEntry, setSelectedEntry] = useState<FileEntry | null>(null);
  const [fileInfo, setFileInfo] = useState<FileInfoDetail | null>(null);
  const [infoLoading, setInfoLoading] = useState(false);

  // Search
  const [searchQuery, setSearchQuery] = useState("");

  // Copy/Move dialog
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [transferMode, setTransferMode] = useState<"copy" | "move">("copy");
  const [transferSource, setTransferSource] = useState("");
  const [transferDest, setTransferDest] = useState("");

  // Confirm dialog
  const [confirmMsg, setConfirmMsg] = useState("");
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);

  // ─── Load data ──────────────────────────────────────────────

  const loadData = useCallback(async (path: string) => {
    setLoading(true);
    setError("");
    try {
      const result = await getDirectoryContents(path);
      setEntries(result);
    } catch (err) {
      setError(String(err));
      addLog("log-err", `File Explorer: ${err}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    loadData(currentPath);
  }, [currentPath, loadData]);

  // ─── Navigation ─────────────────────────────────────────────

  const navigateTo = useCallback((path: string) => {
    const newHistory = history.slice(0, historyIdx + 1);
    newHistory.push(path);
    setHistory(newHistory);
    setHistoryIdx(newHistory.length - 1);
    setCurrentPath(path);
    setSelectedEntry(null);
    setFileInfo(null);
  }, [history, historyIdx]);

  const goBack = useCallback(() => {
    if (historyIdx > 0) {
      const idx = historyIdx - 1;
      setHistoryIdx(idx);
      setCurrentPath(history[idx]);
      setSelectedEntry(null);
      setFileInfo(null);
    }
  }, [history, historyIdx]);

  const goForward = useCallback(() => {
    if (historyIdx < history.length - 1) {
      const idx = historyIdx + 1;
      setHistoryIdx(idx);
      setCurrentPath(history[idx]);
      setSelectedEntry(null);
      setFileInfo(null);
    }
  }, [history, historyIdx]);

  const goUp = useCallback(() => {
    const normalized = currentPath.endsWith("\\") ? currentPath.slice(0, -1) : currentPath;
    const lastSep = normalized.lastIndexOf("\\");
    if (lastSep > 0) {
      navigateTo(normalized.slice(0, lastSep + 1));
    } else if (lastSep === 0) {
      navigateTo("C:\\");
    }
  }, [currentPath, navigateTo]);

  const openEntry = useCallback((entry: FileEntry) => {
    if (entry.isDir) {
      const newPath = currentPath.endsWith("\\")
        ? `${currentPath}${entry.name}`
        : `${currentPath}\\${entry.name}`;
      navigateTo(newPath);
    }
  }, [currentPath, navigateTo]);

  // ─── File info ──────────────────────────────────────────────

  const showFileInfo = useCallback(async (entry: FileEntry) => {
    setSelectedEntry(entry);
    setInfoLoading(true);
    try {
      const fullPath = currentPath.endsWith("\\")
        ? `${currentPath}${entry.name}`
        : `${currentPath}\\${entry.name}`;
      const info = await getFileInfo(fullPath);
      setFileInfo(info);
    } catch (err) {
      setError(String(err));
      addLog("log-err", `File info failed: ${err}`);
    } finally {
      setInfoLoading(false);
    }
  }, [currentPath, addLog]);

  // ─── Open in Explorer ───────────────────────────────────────

  const handleOpenInExplorer = useCallback(async () => {
    try {
      await openFileLocation(currentPath);
      addLog("log-ok", `Opened in Explorer: ${currentPath}`);
    } catch (err) {
      setError(String(err));
      addLog("log-err", `Open in Explorer failed: ${err}`);
    }
  }, [currentPath, addLog]);

  // ─── Delete ─────────────────────────────────────────────────

  const confirmDeleteEntry = useCallback((entry: FileEntry) => {
    const type = entry.isDir ? "folder" : "file";
    setConfirmMsg(`Delete ${type} "${entry.name}"?`);
    setConfirmAction(() => async () => {
      try {
        const fullPath = currentPath.endsWith("\\")
          ? `${currentPath}${entry.name}`
          : `${currentPath}\\${entry.name}`;
        await deleteFile(fullPath);
        addLog("log-ok", `Deleted: ${entry.name}`);
        loadData(currentPath);
        setSelectedEntry(null);
        setFileInfo(null);
      } catch (err) {
        setError(String(err));
        addLog("log-err", `Delete failed: ${err}`);
      }
      setConfirmAction(null);
      setConfirmMsg("");
    });
  }, [currentPath, addLog, loadData]);

  // ─── Copy / Move ────────────────────────────────────────────

  const openCopyDialog = useCallback((entry: FileEntry) => {
    const fullPath = currentPath.endsWith("\\")
      ? `${currentPath}${entry.name}`
      : `${currentPath}\\${entry.name}`;
    setTransferSource(fullPath);
    setTransferDest("");
    setTransferMode("copy");
    setShowTransferDialog(true);
  }, [currentPath]);

  const openMoveDialog = useCallback((entry: FileEntry) => {
    const fullPath = currentPath.endsWith("\\")
      ? `${currentPath}${entry.name}`
      : `${currentPath}\\${entry.name}`;
    setTransferSource(fullPath);
    setTransferDest("");
    setTransferMode("move");
    setShowTransferDialog(true);
  }, [currentPath]);

  const executeTransfer = useCallback(async () => {
    if (!transferDest) {
      setError("Destination path is required");
      return;
    }
    try {
      if (transferMode === "copy") {
        await copyFile(transferSource, transferDest);
        addLog("log-ok", `Copied: ${transferSource} → ${transferDest}`);
      } else {
        await moveFile(transferSource, transferDest);
        addLog("log-ok", `Moved: ${transferSource} → ${transferDest}`);
      }
      setShowTransferDialog(false);
      loadData(currentPath);
    } catch (err) {
      setError(String(err));
      addLog("log-err", `Transfer failed: ${err}`);
    }
  }, [transferSource, transferDest, transferMode, currentPath, addLog, loadData]);

  // ─── Filtered data ──────────────────────────────────────────

  const filteredEntries = searchQuery
    ? entries.filter((e) =>
        e.name.toLowerCase().includes(searchQuery.toLowerCase()),
      )
    : entries;

  // ─── Render ─────────────────────────────────────────────────

  return (
    <div style={{ padding: 24, maxWidth: 1400, fontFamily: ss.fontUI }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 16,
        }}
      >
        <div>
          <SectionTitle>File Explorer</SectionTitle>
          <div style={{ fontSize: 11, color: ss.textMuted }}>
            Browse, view, copy, move, and delete files and folders
          </div>
        </div>
      </div>

      {/* Quick access bar */}
      <Card style={{ marginBottom: 12, padding: "8px 12px" }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 10, color: ss.textMuted, fontWeight: 600, marginRight: 4 }}>
            QUICK ACCESS:
          </span>
          {QUICK_ACCESS.map((q) => (
            <ActionBtn
              key={q.path}
              label={q.label}
              onClick={() => navigateTo(q.path)}
              variant={currentPath === q.path ? "primary" : "default"}
            />
          ))}
        </div>
      </Card>

      {/* Navigation bar */}
      <Card style={{ marginBottom: 12, padding: "8px 12px" }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <ActionBtn label="← Back" onClick={goBack} disabled={historyIdx <= 0} />
          <ActionBtn label="→ Forward" onClick={goForward} disabled={historyIdx >= history.length - 1} />
          <ActionBtn label="↑ Up" onClick={goUp} />
          <ActionBtn label="Open in Explorer" onClick={handleOpenInExplorer} variant="primary" />
          <div style={{ flex: 1, minWidth: 200 }}>
            <InputField
              value={currentPath}
              onChange={(v) => setCurrentPath(v)}
              placeholder="C:\..."
            />
          </div>
          <ActionBtn label="Go" onClick={() => loadData(currentPath)} variant="primary" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter..."
            style={{
              padding: "5px 10px",
              borderRadius: 5,
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              color: ss.textPrimary,
              fontSize: 11,
              fontFamily: ss.fontMono,
              outline: "none",
              width: 140,
            }}
          />
        </div>
      </Card>

      {/* Error */}
      {error && (
        <Card
          style={{
            marginBottom: 12,
            border: "1px solid rgba(248,81,73,.3)",
            background: "rgba(248,81,73,.08)",
          }}
        >
          <div style={{ fontSize: 11, color: "#f85149", fontFamily: ss.fontMono }}>
            {error}
          </div>
        </Card>
      )}

      {/* Loading */}
      {loading && (
        <div
          style={{
            textAlign: "center",
            padding: 40,
            fontSize: 12,
            color: ss.textMuted,
          }}
        >
          Loading…
        </div>
      )}

      {!loading && (
        <div style={{ display: "flex", gap: 12 }}>
          {/* File listing panel */}
          <Card style={{ flex: 2, minWidth: 0 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: ss.textMuted,
                marginBottom: 8,
                textTransform: "uppercase",
                letterSpacing: ".05em",
              }}
            >
              {currentPath} ({filteredEntries.length} items)
            </div>

            {/* Column headers */}
            <div
              style={{
                display: "flex",
                gap: 8,
                padding: "4px 8px",
                fontSize: 10,
                color: ss.textMuted,
                fontWeight: 600,
                borderBottom: `1px solid ${ss.border}`,
                marginBottom: 4,
              }}
            >
              <span style={{ flex: 1 }}>Name</span>
              <span style={{ width: 80, textAlign: "right" }}>Size</span>
              <span style={{ width: 140, textAlign: "right" }}>Modified</span>
              <span style={{ width: 80, textAlign: "right" }}>Actions</span>
            </div>

            {filteredEntries.length === 0 ? (
              <div style={{ fontSize: 11, color: ss.textMuted, padding: 16, textAlign: "center" }}>
                (empty directory)
              </div>
            ) : (
              <div style={{ maxHeight: 500, overflowY: "auto" }}>
                {filteredEntries.map((entry) => (
                  <div
                    key={entry.name}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "4px 8px",
                      borderRadius: 4,
                      cursor: "pointer",
                      fontSize: 11,
                      fontFamily: ss.fontMono,
                      color: ss.textPrimary,
                      background:
                        selectedEntry?.name === entry.name ? ss.bgActive : "transparent",
                      transition: "background .1s",
                    }}
                    onMouseEnter={(e) => {
                      if (selectedEntry?.name !== entry.name) {
                        (e.currentTarget as HTMLElement).style.background = ss.bgHover;
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (selectedEntry?.name !== entry.name) {
                        (e.currentTarget as HTMLElement).style.background = "transparent";
                      }
                    }}
                    onClick={() => {
                      if (entry.isDir) {
                        openEntry(entry);
                      } else {
                        showFileInfo(entry);
                      }
                    }}
                    onDoubleClick={() => entry.isDir && openEntry(entry)}
                  >
                    {getFileIcon(entry)}
                    <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {entry.name}
                    </span>
                    <span style={{ width: 80, textAlign: "right", color: ss.textMuted, fontSize: 10 }}>
                      {entry.isDir ? "—" : formatSize(entry.sizeBytes)}
                    </span>
                    <span style={{ width: 140, textAlign: "right", color: ss.textMuted, fontSize: 10 }}>
                      {formatDate(entry.lastModified)}
                    </span>
                    <div
                      style={{ width: 80, display: "flex", gap: 4, justifyContent: "flex-end" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ActionBtn
                        label="📋"
                        onClick={() => openCopyDialog(entry)}
                        title="Copy"
                      />
                      <ActionBtn
                        label="✂"
                        onClick={() => openMoveDialog(entry)}
                        title="Move"
                      />
                      <ActionBtn
                        label="🗑"
                        onClick={() => confirmDeleteEntry(entry)}
                        variant="danger"
                        title="Delete"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* File info panel */}
          <Card style={{ flex: 1, minWidth: 280, maxWidth: 360 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: ss.textMuted,
                marginBottom: 8,
                textTransform: "uppercase",
                letterSpacing: ".05em",
              }}
            >
              Properties
            </div>

            {!selectedEntry ? (
              <div style={{ fontSize: 11, color: ss.textMuted, padding: 8 }}>
                Click a file to view properties
              </div>
            ) : infoLoading ? (
              <div style={{ fontSize: 11, color: ss.textMuted, padding: 8 }}>
                Loading…
              </div>
            ) : fileInfo ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {/* Icon + Name */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  {getFileIcon({ ...fileInfo, isDir: fileInfo.isDir, sizeBytes: fileInfo.sizeBytes, lastModified: fileInfo.lastModified, attributes: fileInfo.attributes })}
                  <span style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary, wordBreak: "break-all" }}>
                    {fileInfo.name}
                  </span>
                </div>

                <div style={{ height: 1, background: ss.border }} />

                {/* Details */}
                <DetailRow label="Type" value={fileInfo.isDir ? "File folder" : `${fileInfo.extension.toUpperCase()} file`} />
                <DetailRow label="Size" value={fileInfo.sizeDisplay} />
                <DetailRow label="Path" value={fileInfo.fullPath} />
                <DetailRow label="Owner" value={fileInfo.owner} />
                <DetailRow label="Attributes" value={fileInfo.attributes} />
                <DetailRow label="Created" value={formatDate(fileInfo.created)} />
                <DetailRow label="Modified" value={formatDate(fileInfo.lastModified)} />
                <DetailRow label="Accessed" value={formatDate(fileInfo.lastAccessed)} />

                <div style={{ height: 1, background: ss.border }} />

                {/* Actions */}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <ActionBtn
                    label="Open in Explorer"
                    onClick={async () => {
                      try {
                        await openFileLocation(fileInfo.fullPath);
                        addLog("log-ok", `Opened: ${fileInfo.fullPath}`);
                      } catch (err) {
                        setError(String(err));
                      }
                    }}
                    variant="primary"
                  />
                  <ActionBtn
                    label="Copy"
                    onClick={() => openCopyDialog(selectedEntry!)}
                  />
                  <ActionBtn
                    label="Move"
                    onClick={() => openMoveDialog(selectedEntry!)}
                  />
                  <ActionBtn
                    label="Delete"
                    onClick={() => confirmDeleteEntry(selectedEntry!)}
                    variant="danger"
                  />
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      )}

      {/* Copy/Move Dialog */}
      {showTransferDialog && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}
          onClick={() => setShowTransferDialog(false)}
        >
          <Card
            style={{ width: 520 }}
            onClick={(e) => e.stopPropagation()}
          >
            <SectionTitle>
              {transferMode === "copy" ? "Copy" : "Move"}
            </SectionTitle>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <InputField
                label="Source"
                value={transferSource}
                onChange={setTransferSource}
              />
              <InputField
                label="Destination"
                value={transferDest}
                onChange={setTransferDest}
                placeholder="C:\Destination\Path"
              />
            </div>

            <div
              style={{
                display: "flex",
                gap: 8,
                justifyContent: "flex-end",
                marginTop: 16,
              }}
            >
              <ActionBtn label="Cancel" onClick={() => setShowTransferDialog(false)} />
              <ActionBtn
                label={transferMode === "copy" ? "Copy" : "Move"}
                onClick={executeTransfer}
                variant="primary"
              />
            </div>
          </Card>
        </div>
      )}

      {/* Confirm Dialog */}
      {confirmMsg && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}
          onClick={() => {
            setConfirmMsg("");
            setConfirmAction(null);
          }}
        >
          <Card
            style={{ width: 400 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: ss.textPrimary,
                marginBottom: 12,
              }}
            >
              Confirm
            </div>
            <div style={{ fontSize: 12, color: ss.textSecondary, marginBottom: 16 }}>
              {confirmMsg}
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <ActionBtn
                label="Cancel"
                onClick={() => {
                  setConfirmMsg("");
                  setConfirmAction(null);
                }}
              />
              <ActionBtn
                label="Confirm"
                onClick={() => confirmAction?.()}
                variant="danger"
              />
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

// ─── Detail row sub-component ─────────────────────────────────

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <span style={{ fontSize: 9, color: ss.textMuted, fontWeight: 600, textTransform: "uppercase" }}>
        {label}
      </span>
      <span
        style={{
          fontSize: 11,
          color: ss.textPrimary,
          fontFamily: ss.fontMono,
          wordBreak: "break-all",
          lineHeight: 1.4,
        }}
      >
        {value}
      </span>
    </div>
  );
}




