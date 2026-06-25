// src/features/registry-browser/registry-browser.tsx
//
// Remote Registry Browser — browse, view, and edit the Windows registry.
// Item 3 of Phase 2 roadmap.

import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  deleteRegistryKey,
  deleteRegistryValue,
  getRegistryKeys,
  getRegistryValues,
  type RegistryKeyInfo,
  type RegistryValueInfo,
  setRegistryValue,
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
  const bgMap = {
    default: ss.bgHover,
    danger: "rgba(248,81,73,.12)",
    primary: ss.accentBlueBg,
  };
  const colorMap = {
    default: ss.textPrimary,
    danger: "#f85149",
    primary: ss.accentBlue,
  };
  const borderMap = {
    default: ss.border,
    danger: "rgba(248,81,73,.3)",
    primary: `1px solid ${ss.accentBlue}`,
  };
  return (
    <button
      disabled={disabled}
      onClick={onClick}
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
      title={title}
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
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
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
        value={value}
      />
    </div>
  );
}

function SelectField({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { label: string; value: string }[];
  label?: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {label && (
        <span style={{ fontSize: 10, color: ss.textMuted, fontWeight: 600 }}>
          {label}
        </span>
      )}
      <select
        onChange={(e) => onChange(e.target.value)}
        style={{
          padding: "6px 10px",
          borderRadius: 5,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          color: ss.textPrimary,
          fontSize: 12,
          fontFamily: ss.fontUI,
          outline: "none",
        }}
        value={value}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// ─── Bookmark helpers (localStorage-persisted) ─────────────────

const BOOKMARK_KEY = "shiroduck-registry-bookmarks";

function getBookmarks(): string[] {
  try {
    return JSON.parse(localStorage.getItem(BOOKMARK_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveBookmarks(list: string[]): void {
  localStorage.setItem(BOOKMARK_KEY, JSON.stringify(list));
}

// ─── .reg file export ─────────────────────────────────────────

function regEncodeValue(value: string, type: string): string {
  switch (type) {
    case "String":
      return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
    case "DWord": {
      const n = Number.parseInt(value, 10) || 0;
      return `dword:${n.toString(16).padStart(8, "0")}`;
    }
    case "QWord": {
      const n = BigInt(value || "0");
      return `qword:${n.toString(16).padStart(16, "0")}`;
    }
    case "Binary": {
      const hex = value.replace(/\s+/g, "");
      const bytes = hex.match(/.{1,2}/g) || [];
      return `hex:${bytes.join(",")}`;
    }
    case "MultiString":
      return `hex(7):${value
        .split(",")
        .map((s) =>
          s
            .split("")
            .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
            .join(",")
        )
        .concat("00,00")
        .join(",")}`;
    default:
      return `"${value}"`;
  }
}

function generateRegContent(path: string, values: RegistryValueInfo[]): string {
  const lines: string[] = ["Windows Registry Editor Version 5.00", ""];
  const regPath = path
    .replace(/^HKCR\\/, "HKEY_CLASSES_ROOT\\")
    .replace(/^HKCU\\/, "HKEY_CURRENT_USER\\")
    .replace(/^HKLM\\/, "HKEY_LOCAL_MACHINE\\")
    .replace(/^HKU\\/, "HKEY_USERS\\")
    .replace(/^HKCC\\/, "HKEY_CURRENT_CONFIG\\");
  lines.push(`[${regPath}]`);
  for (const v of values) {
    if (v.name === "(Default)") {
      lines.push(`@=${regEncodeValue(v.data, v.type)}`);
    } else {
      lines.push(`"${v.name}"=${regEncodeValue(v.data, v.type)}`);
    }
  }
  lines.push("");
  return lines.join("\r\n");
}

function downloadRegFile(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-16le" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Binary hex dump formatter ────────────────────────────────

function formatHexDump(hexStr: string): string {
  const clean = hexStr.replace(/\s+/g, "");
  const bytes: string[] = [];
  for (let i = 0; i < clean.length; i += 2) {
    bytes.push(clean.substring(i, i + 2));
  }
  const lines: string[] = [];
  for (let row = 0; row < bytes.length; row += 16) {
    const offset = row.toString(16).padStart(8, "0");
    const hex = bytes
      .slice(row, row + 16)
      .map((b) => b.padEnd(2, "  "))
      .join(" ")
      .padEnd(47, " ");
    const ascii = bytes
      .slice(row, row + 16)
      .map((b) => {
        const code = Number.parseInt(b, 16);
        return code >= 32 && code <= 126 ? String.fromCharCode(code) : ".";
      })
      .join(" ");
    lines.push(`${offset}  ${hex}  |${ascii}|`);
  }
  return lines.join("\n");
}

// ─── Registry hive shortcuts ──────────────────────────────────

const HIVES: { label: string; path: string }[] = [
  { label: "HKCR", path: "HKCR:\\" },
  { label: "HKCU", path: "HKCU:\\" },
  { label: "HKLM", path: "HKLM:\\" },
  { label: "HKU", path: "HKU:\\" },
  { label: "HKCC", path: "HKCC:\\" },
];

// ─── Main Component ───────────────────────────────────────────

export default function RegistryBrowserPage() {
  const { addLog } = useEnvironment();

  // Navigation state
  const [currentPath, setCurrentPath] = useState("HKLM:\\SOFTWARE");
  const [history, setHistory] = useState<string[]>(["HKLM:\\SOFTWARE"]);
  const [historyIdx, setHistoryIdx] = useState(0);

  // Data
  const [keys, setKeys] = useState<RegistryKeyInfo[]>([]);
  const [values, setValues] = useState<RegistryValueInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Value editor modal
  const [showEditor, setShowEditor] = useState(false);
  const [editPath, setEditPath] = useState("");
  const [editName, setEditName] = useState("");
  const [editValue, setEditValue] = useState("");
  const [editType, setEditType] = useState("String");

  // Confirm dialog
  const [confirmMsg, setConfirmMsg] = useState("");
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);

  // Search
  const [searchQuery, setSearchQuery] = useState("");

  // Bookmarks
  const [bookmarks, setBookmarks] = useState<string[]>(() => getBookmarks());

  // Binary viewer modal
  const [binaryViewerData, setBinaryViewerData] = useState<string | null>(null);

  // ─── Load data ──────────────────────────────────────────────

  const loadData = useCallback(
    async (path: string) => {
      setLoading(true);
      setError("");
      try {
        const [k, v] = await Promise.all([
          getRegistryKeys(path),
          getRegistryValues(path),
        ]);
        setKeys(k);
        setValues(v);
      } catch (err) {
        setError(String(err));
        addLog("log-err", `Registry: ${err}`);
      } finally {
        setLoading(false);
      }
    },
    [addLog]
  );

  useEffect(() => {
    loadData(currentPath);
  }, [currentPath, loadData]);

  // ─── Navigation ─────────────────────────────────────────────

  const navigateTo = useCallback(
    (path: string) => {
      const newHistory = history.slice(0, historyIdx + 1);
      newHistory.push(path);
      setHistory(newHistory);
      setHistoryIdx(newHistory.length - 1);
      setCurrentPath(path);
    },
    [history, historyIdx]
  );

  const goBack = useCallback(() => {
    if (historyIdx > 0) {
      const idx = historyIdx - 1;
      setHistoryIdx(idx);
      setCurrentPath(history[idx]);
    }
  }, [history, historyIdx]);

  const goForward = useCallback(() => {
    if (historyIdx < history.length - 1) {
      const idx = historyIdx + 1;
      setHistoryIdx(idx);
      setCurrentPath(history[idx]);
    }
  }, [history, historyIdx]);

  const goUp = useCallback(() => {
    const parts = (currentPath ?? "").split("\\");
    if (parts.length > 1) {
      parts.pop();
      navigateTo(parts.join("\\"));
    }
  }, [currentPath, navigateTo]);

  const openKey = useCallback(
    (name: string) => {
      const newPath = `${currentPath}\\${name}`;
      navigateTo(newPath);
    },
    [currentPath, navigateTo]
  );

  // ─── Value editor ───────────────────────────────────────────

  const openNewValueEditor = useCallback(() => {
    setEditPath(currentPath);
    setEditName("");
    setEditValue("");
    setEditType("String");
    setShowEditor(true);
  }, [currentPath]);

  const openEditValueEditor = useCallback(
    (v: RegistryValueInfo) => {
      setEditPath(currentPath);
      setEditName(v.name);
      setEditValue(v.data);
      setEditType(v.type);
      setShowEditor(true);
    },
    [currentPath]
  );

  const saveValue = useCallback(async () => {
    if (!editName) {
      setError("Value name is required");
      return;
    }
    try {
      await setRegistryValue(editPath, editName, editValue, editType);
      addLog("log-ok", `Registry value set: ${editPath}\\${editName}`);
      setShowEditor(false);
      loadData(currentPath);
    } catch (err) {
      setError(String(err));
      addLog("log-err", `Registry set failed: ${err}`);
    }
  }, [editPath, editName, editValue, editType, currentPath, addLog, loadData]);

  // ─── Delete operations ──────────────────────────────────────

  const confirmDeleteValue = useCallback(
    (name: string) => {
      setConfirmMsg(`Delete registry value "${name}"?`);
      setConfirmAction(() => async () => {
        try {
          await deleteRegistryValue(currentPath, name);
          addLog("log-ok", `Registry value deleted: ${name}`);
          loadData(currentPath);
        } catch (err) {
          setError(String(err));
          addLog("log-err", `Registry delete failed: ${err}`);
        }
        setConfirmAction(null);
        setConfirmMsg("");
      });
    },
    [currentPath, addLog, loadData]
  );

  const confirmDeleteKey = useCallback(
    (name: string) => {
      setConfirmMsg(`Delete registry key "${name}" and all subkeys/values?`);
      setConfirmAction(() => async () => {
        try {
          await deleteRegistryKey(`${currentPath}\\${name}`);
          addLog("log-ok", `Registry key deleted: ${name}`);
          loadData(currentPath);
        } catch (err) {
          setError(String(err));
          addLog("log-err", `Registry delete failed: ${err}`);
        }
        setConfirmAction(null);
        setConfirmMsg("");
      });
    },
    [currentPath, addLog, loadData]
  );

  // ─── Bookmark toggle ────────────────────────────────────────

  const toggleBookmark = useCallback((path: string) => {
    setBookmarks((prev) => {
      const exists = prev.includes(path);
      const next = exists ? prev.filter((b) => b !== path) : [...prev, path];
      saveBookmarks(next);
      return next;
    });
  }, []);

  // ─── Export ─────────────────────────────────────────────────

  const handleExport = useCallback(() => {
    const name = currentPath.replace(/[\\:]/g, "_");
    const content = generateRegContent(currentPath, values);
    downloadRegFile(content, `reg_${name}.reg`);
    addLog("log-ok", `Registry exported: ${currentPath}`);
  }, [currentPath, values, addLog]);

  // ─── Filtered data ──────────────────────────────────────────

  const filteredKeys = searchQuery
    ? keys.filter((k) =>
        k.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : keys;

  const filteredValues = searchQuery
    ? values.filter((v) =>
        v.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : values;

  // ─── Render ─────────────────────────────────────────────────

  return (
    <div style={{ padding: 24, maxWidth: 1200, fontFamily: ss.fontUI }}>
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
          <SectionTitle>Registry Browser</SectionTitle>
          <div style={{ fontSize: 11, color: ss.textMuted }}>
            Browse, view, and edit the Windows registry
          </div>
        </div>
      </div>

      {/* Hive shortcuts + bookmark toggle */}
      <Card style={{ marginBottom: 12, padding: "8px 12px" }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span
            style={{
              fontSize: 10,
              color: ss.textMuted,
              fontWeight: 600,
              marginRight: 4,
            }}
          >
            HIVES:
          </span>
          {HIVES.map((h) => (
            <ActionBtn
              key={h.path}
              label={h.label}
              onClick={() => navigateTo(h.path)}
              variant={currentPath.startsWith(h.path) ? "primary" : "default"}
            />
          ))}
          <div style={{ flex: 1 }} />
          <ActionBtn
            label={bookmarks.includes(currentPath) ? "★" : "☆"}
            onClick={() => toggleBookmark(currentPath)}
            title={
              bookmarks.includes(currentPath)
                ? "Remove bookmark"
                : "Bookmark this path"
            }
            variant={bookmarks.includes(currentPath) ? "primary" : "default"}
          />
        </div>
        {/* Bookmark pills */}
        {bookmarks.length > 0 && (
          <div
            style={{
              display: "flex",
              gap: 4,
              flexWrap: "wrap",
              marginTop: 8,
              paddingTop: 8,
              borderTop: `1px solid ${ss.border}`,
            }}
          >
            <span
              style={{
                fontSize: 9,
                color: ss.textMuted,
                marginRight: 4,
                lineHeight: "24px",
              }}
            >
              BOOKMARKS:
            </span>
            {bookmarks.map((b) => (
              <button
                key={b}
                onClick={() => navigateTo(b)}
                style={{
                  padding: "2px 8px",
                  borderRadius: 12,
                  background: currentPath === b ? ss.accentBlueBg : ss.bgHover,
                  border: `1px solid ${currentPath === b ? ss.accentBlueBorder : ss.border}`,
                  color: currentPath === b ? ss.accentBlue : ss.textSecondary,
                  fontSize: 10,
                  fontFamily: ss.fontMono,
                  cursor: "pointer",
                }}
                title={b}
              >
                {b.replace(/\\[^\\]*$/, "/…")}
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Navigation bar */}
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
          <div style={{ flex: 1, minWidth: 200 }}>
            <InputField
              onChange={(v) => setCurrentPath(v)}
              placeholder="HKLM:\SOFTWARE\..."
              value={currentPath}
            />
          </div>
          <ActionBtn
            label="Go"
            onClick={() => loadData(currentPath)}
            variant="primary"
          />
          <ActionBtn
            label="Export .reg"
            onClick={handleExport}
            variant="primary"
          />
          <ActionBtn
            label="+ New Value"
            onClick={openNewValueEditor}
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

      {/* Error */}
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
          {/* Subkeys panel */}
          <Card style={{ flex: 1, minWidth: 0 }}>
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
              Subkeys ({filteredKeys.length})
            </div>
            {filteredKeys.length === 0 ? (
              <div style={{ fontSize: 11, color: ss.textMuted, padding: 8 }}>
                (empty)
              </div>
            ) : (
              <div style={{ maxHeight: 500, overflowY: "auto" }}>
                {filteredKeys.map((k) => (
                  <div
                    key={k.name}
                    onClick={() => openKey(k.name)}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.background =
                        ss.bgHover;
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.background =
                        "transparent";
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "5px 8px",
                      borderRadius: 4,
                      cursor: "pointer",
                      fontSize: 11,
                      fontFamily: ss.fontMono,
                      color: ss.textPrimary,
                      transition: "background .1s",
                    }}
                  >
                    <svg
                      fill="none"
                      height="12"
                      stroke="#d29922"
                      strokeWidth="2"
                      style={{ flexShrink: 0 }}
                      viewBox="0 0 24 24"
                      width="12"
                    >
                      <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
                    </svg>
                    <span style={{ flex: 1 }}>{k.name}</span>
                    <span style={{ fontSize: 9, color: ss.textMuted }}>
                      {k.subkeyCount} sub {k.valueCount} vals
                    </span>
                    <div onClick={(e) => e.stopPropagation()}>
                      <ActionBtn
                        label="🗑"
                        onClick={() => confirmDeleteKey(k.name)}
                        title="Delete key"
                        variant="danger"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Values panel */}
          <Card style={{ flex: 1, minWidth: 0 }}>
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
              Values ({filteredValues.length})
            </div>
            {filteredValues.length === 0 ? (
              <div style={{ fontSize: 11, color: ss.textMuted, padding: 8 }}>
                (default)
              </div>
            ) : (
              <div style={{ maxHeight: 500, overflowY: "auto" }}>
                {filteredValues.map((v) => (
                  <div
                    key={v.name}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 8,
                      padding: "5px 8px",
                      borderRadius: 4,
                      fontSize: 11,
                      fontFamily: ss.fontMono,
                      color: ss.textPrimary,
                      borderBottom: `1px solid ${ss.border}`,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: "#58a6ff", marginBottom: 2 }}>
                        {v.name}
                      </div>
                      <div
                        style={{
                          fontSize: 10,
                          color: ss.textMuted,
                          wordBreak: "break-all",
                        }}
                      >
                        <span
                          style={{
                            background: ss.bgHover,
                            padding: "1px 4px",
                            borderRadius: 3,
                            marginRight: 4,
                          }}
                        >
                          {v.type}
                        </span>
                        {v.data}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                      {v.type === "Binary" && (
                        <ActionBtn
                          label="🔍"
                          onClick={() => setBinaryViewerData(v.data)}
                          title="View hex dump"
                        />
                      )}
                      <ActionBtn
                        label="Edit"
                        onClick={() => openEditValueEditor(v)}
                      />
                      <ActionBtn
                        label="Del"
                        onClick={() => confirmDeleteValue(v.name)}
                        variant="danger"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Value Editor Modal */}
      {showEditor && (
        <div
          onClick={() => setShowEditor(false)}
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
            onClick={(e) => e.stopPropagation()}
            style={{ width: 480, maxHeight: "80vh", overflowY: "auto" }}
          >
            <SectionTitle>
              {editName ? "Edit Registry Value" : "New Registry Value"}
            </SectionTitle>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <InputField
                label="Path"
                onChange={setEditPath}
                value={editPath}
              />
              <InputField
                label="Name"
                onChange={setEditName}
                placeholder="ValueName"
                value={editName}
              />
              <SelectField
                label="Type"
                onChange={setEditType}
                options={[
                  { label: "String (REG_SZ)", value: "String" },
                  { label: "DWord (REG_DWORD)", value: "DWord" },
                  { label: "QWord (REG_QWORD)", value: "QWord" },
                  { label: "Binary (REG_BINARY)", value: "Binary" },
                  { label: "MultiString (REG_MULTI_SZ)", value: "MultiString" },
                ]}
                value={editType}
              />
              <InputField
                label="Value"
                onChange={setEditValue}
                placeholder={
                  editType === "DWord"
                    ? "0 or positive integer"
                    : editType === "QWord"
                      ? "0 or positive integer (64-bit)"
                      : editType === "Binary"
                        ? "Hex bytes separated by spaces (e.g. 00 01 FF)"
                        : editType === "MultiString"
                          ? "Comma-separated strings"
                          : "Value data"
                }
                value={editValue}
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
              <ActionBtn label="Cancel" onClick={() => setShowEditor(false)} />
              <ActionBtn label="Save" onClick={saveValue} variant="primary" />
            </div>
          </Card>
        </div>
      )}

      {/* Binary Viewer Modal */}
      {binaryViewerData && (
        <div
          onClick={() => setBinaryViewerData(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}
        >
          <Card
            onClick={(e) => e.stopPropagation()}
            style={{ width: 700, maxHeight: "80vh", overflow: "auto" }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <SectionTitle>Binary Hex Viewer</SectionTitle>
              <ActionBtn
                label="Close"
                onClick={() => setBinaryViewerData(null)}
              />
            </div>
            <pre
              style={{
                fontFamily: ss.fontMono,
                fontSize: 9,
                lineHeight: 1.5,
                background: "#0d1117",
                color: "#c9d1d9",
                padding: 12,
                borderRadius: 6,
                overflow: "auto",
                margin: 0,
                whiteSpace: "pre",
              }}
            >
              {formatHexDump(binaryViewerData)}
            </pre>
          </Card>
        </div>
      )}

      {/* Confirm Dialog */}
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
          <Card onClick={(e) => e.stopPropagation()} style={{ width: 400 }}>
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
