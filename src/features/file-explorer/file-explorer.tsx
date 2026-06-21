import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  copyFile,
  deleteFile,
  type FileEntry,
  type FileInfoDetail,
  getDirectoryContents,
  getFileInfo,
  moveFile,
  openFileLocation,
} from "@/lib/tauri-commands";
import { ActionBtn } from "./components/ActionBtn";
import { Card } from "./components/Card";
import { DetailRow } from "./components/DetailRow";
import { FileIcon } from "./components/FileIcon";
import { InputField } from "./components/InputField";
import { SectionTitle } from "./components/SectionTitle";
import {
  filterEntries,
  formatDate,
  formatSize,
  QUICK_ACCESS,
} from "./file-explorer-utils";

export default function FileExplorerPage() {
  const { addLog } = useEnvironment();

  const [currentPath, setCurrentPath] = useState("C:\\");
  const [history, setHistory] = useState<string[]>(["C:\\"]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<FileEntry | null>(null);
  const [fileInfo, setFileInfo] = useState<FileInfoDetail | null>(null);
  const [infoLoading, setInfoLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [transferMode, setTransferMode] = useState<"copy" | "move">("copy");
  const [transferSource, setTransferSource] = useState("");
  const [transferDest, setTransferDest] = useState("");
  const [confirmMsg, setConfirmMsg] = useState("");
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);

  const loadData = useCallback(
    async (path: string) => {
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
    },
    [addLog]
  );

  useEffect(() => {
    loadData(currentPath);
  }, [currentPath, loadData]);

  const navigateTo = useCallback(
    (path: string) => {
      const newHistory = history.slice(0, historyIdx + 1);
      newHistory.push(path);
      setHistory(newHistory);
      setHistoryIdx(newHistory.length - 1);
      setCurrentPath(path);
      setSelectedEntry(null);
      setFileInfo(null);
    },
    [history, historyIdx]
  );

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
    const normalized = currentPath.endsWith("\\")
      ? currentPath.slice(0, -1)
      : currentPath;
    const lastSep = normalized.lastIndexOf("\\");
    if (lastSep > 0) {
      navigateTo(normalized.slice(0, lastSep + 1));
    } else if (lastSep === 0) {
      navigateTo("C:\\");
    }
  }, [currentPath, navigateTo]);

  const openEntry = useCallback(
    (entry: FileEntry) => {
      if (entry.isDir) {
        const newPath = currentPath.endsWith("\\")
          ? `${currentPath}${entry.name}`
          : `${currentPath}\\${entry.name}`;
        navigateTo(newPath);
      }
    },
    [currentPath, navigateTo]
  );

  const showFileInfo = useCallback(
    async (entry: FileEntry) => {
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
    },
    [currentPath, addLog]
  );

  const handleOpenInExplorer = useCallback(async () => {
    try {
      await openFileLocation(currentPath);
      addLog("log-ok", `Opened in Explorer: ${currentPath}`);
    } catch (err) {
      setError(String(err));
      addLog("log-err", `Open in Explorer failed: ${err}`);
    }
  }, [currentPath, addLog]);

  const confirmDeleteEntry = useCallback(
    (entry: FileEntry) => {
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
    },
    [currentPath, addLog, loadData]
  );

  const openCopyDialog = useCallback(
    (entry: FileEntry) => {
      const fullPath = currentPath.endsWith("\\")
        ? `${currentPath}${entry.name}`
        : `${currentPath}\\${entry.name}`;
      setTransferSource(fullPath);
      setTransferDest("");
      setTransferMode("copy");
      setShowTransferDialog(true);
    },
    [currentPath]
  );

  const openMoveDialog = useCallback(
    (entry: FileEntry) => {
      const fullPath = currentPath.endsWith("\\")
        ? `${currentPath}${entry.name}`
        : `${currentPath}\\${entry.name}`;
      setTransferSource(fullPath);
      setTransferDest("");
      setTransferMode("move");
      setShowTransferDialog(true);
    },
    [currentPath]
  );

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
  }, [
    transferSource,
    transferDest,
    transferMode,
    currentPath,
    addLog,
    loadData,
  ]);

  const filteredEntries = filterEntries(entries, searchQuery);

  return (
    <div style={{ padding: 24, maxWidth: 1400, fontFamily: ss.fontUI }}>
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

      <Card style={{ marginBottom: 12, padding: "8px 12px" }}>
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              fontSize: 10,
              color: ss.textMuted,
              fontWeight: 600,
              marginRight: 4,
            }}
          >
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

      <Card style={{ marginBottom: 12, padding: "8px 12px" }}>
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <ActionBtn
            disabled={historyIdx <= 0}
            label="← Back"
            onClick={goBack}
          />
          <ActionBtn
            disabled={historyIdx >= history.length - 1}
            label="→ Forward"
            onClick={goForward}
          />
          <ActionBtn label="↑ Up" onClick={goUp} />
          <ActionBtn
            label="Open in Explorer"
            onClick={handleOpenInExplorer}
            variant="primary"
          />
          <div style={{ flex: 1, minWidth: 200 }}>
            <InputField
              onChange={(v) => setCurrentPath(v)}
              placeholder="C:\..."
              value={currentPath}
            />
          </div>
          <ActionBtn
            label="Go"
            onClick={() => loadData(currentPath)}
            variant="primary"
          />
          <input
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
            value={searchQuery}
          />
        </div>
      </Card>

      {error && (
        <Card
          style={{
            marginBottom: 12,
            border: "1px solid rgba(248,81,73,.3)",
            background: "rgba(248,81,73,.08)",
          }}
        >
          <div
            style={{ fontSize: 11, color: "#f85149", fontFamily: ss.fontMono }}
          >
            {error}
          </div>
        </Card>
      )}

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
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  padding: 16,
                  textAlign: "center",
                }}
              >
                (empty directory)
              </div>
            ) : (
              <div style={{ maxHeight: 500, overflowY: "auto" }}>
                {filteredEntries.map((entry) => (
                  <div
                    key={entry.name}
                    onClick={() => {
                      if (entry.isDir) {
                        openEntry(entry);
                      } else {
                        showFileInfo(entry);
                      }
                    }}
                    onDoubleClick={() => entry.isDir && openEntry(entry)}
                    onMouseEnter={(e) => {
                      if (selectedEntry?.name !== entry.name) {
                        (e.currentTarget as HTMLElement).style.background =
                          ss.bgHover;
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (selectedEntry?.name !== entry.name) {
                        (e.currentTarget as HTMLElement).style.background =
                          "transparent";
                      }
                    }}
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
                        selectedEntry?.name === entry.name
                          ? ss.bgActive
                          : "transparent",
                      transition: "background .1s",
                    }}
                  >
                    <FileIcon entry={entry} />
                    <span
                      style={{
                        flex: 1,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {entry.name}
                    </span>
                    <span
                      style={{
                        width: 80,
                        textAlign: "right",
                        color: ss.textMuted,
                        fontSize: 10,
                      }}
                    >
                      {entry.isDir ? "—" : formatSize(entry.sizeBytes)}
                    </span>
                    <span
                      style={{
                        width: 140,
                        textAlign: "right",
                        color: ss.textMuted,
                        fontSize: 10,
                      }}
                    >
                      {formatDate(entry.lastModified)}
                    </span>
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        width: 80,
                        display: "flex",
                        gap: 4,
                        justifyContent: "flex-end",
                      }}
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
                        title="Delete"
                        variant="danger"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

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
            {selectedEntry ? (
              infoLoading ? (
                <div style={{ fontSize: 11, color: ss.textMuted, padding: 8 }}>
                  Loading…
                </div>
              ) : fileInfo ? (
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 8 }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      marginBottom: 4,
                    }}
                  >
                    <FileIcon
                      entry={{
                        ...fileInfo,
                        isDir: fileInfo.isDir,
                        sizeBytes: fileInfo.sizeBytes,
                        lastModified: fileInfo.lastModified,
                        attributes: fileInfo.attributes,
                      }}
                    />
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: ss.textPrimary,
                        wordBreak: "break-all",
                      }}
                    >
                      {fileInfo.name}
                    </span>
                  </div>
                  <div style={{ height: 1, background: ss.border }} />
                  <DetailRow
                    label="Type"
                    value={
                      fileInfo.isDir
                        ? "File folder"
                        : `${fileInfo.extension.toUpperCase()} file`
                    }
                  />
                  <DetailRow label="Size" value={fileInfo.sizeDisplay} />
                  <DetailRow label="Path" value={fileInfo.fullPath} />
                  <DetailRow label="Owner" value={fileInfo.owner} />
                  <DetailRow label="Attributes" value={fileInfo.attributes} />
                  <DetailRow
                    label="Created"
                    value={formatDate(fileInfo.created)}
                  />
                  <DetailRow
                    label="Modified"
                    value={formatDate(fileInfo.lastModified)}
                  />
                  <DetailRow
                    label="Accessed"
                    value={formatDate(fileInfo.lastAccessed)}
                  />
                  <div style={{ height: 1, background: ss.border }} />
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
              ) : null
            ) : (
              <div style={{ fontSize: 11, color: ss.textMuted, padding: 8 }}>
                Click a file to view properties
              </div>
            )}
          </Card>
        </div>
      )}

      {showTransferDialog && (
        <div
          onClick={() => setShowTransferDialog(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}
        >
          <Card
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            style={{ width: 520 }}
          >
            <SectionTitle>
              {transferMode === "copy" ? "Copy" : "Move"}
            </SectionTitle>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <InputField
                label="Source"
                onChange={setTransferSource}
                value={transferSource}
              />
              <InputField
                label="Destination"
                onChange={setTransferDest}
                placeholder="C:\Destination\Path"
                value={transferDest}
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
              <ActionBtn
                label="Cancel"
                onClick={() => setShowTransferDialog(false)}
              />
              <ActionBtn
                label={transferMode === "copy" ? "Copy" : "Move"}
                onClick={executeTransfer}
                variant="primary"
              />
            </div>
          </Card>
        </div>
      )}

      {confirmMsg && (
        <div
          onClick={() => {
            setConfirmMsg("");
            setConfirmAction(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}
        >
          <Card
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            style={{ width: 400 }}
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
            <div
              style={{
                fontSize: 12,
                color: ss.textSecondary,
                marginBottom: 16,
              }}
            >
              {confirmMsg}
            </div>
            <div
              style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}
            >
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
