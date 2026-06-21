// src/features/remote-tools/remote-registry.tsx
//
// Remote Registry Browser — browse, view, and edit the Windows registry
// on a remote PC using the pcName from the environment context.
// Phase 2 — Item 3 (Remote Registry)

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

// ─── Registry hive shortcuts ──────────────────────────────────

const HIVES: { label: string; path: string }[] = [
  { label: "HKCR", path: "HKCR:\\" },
  { label: "HKCU", path: "HKCU:\\" },
  { label: "HKLM", path: "HKLM:\\" },
  { label: "HKU", path: "HKU:\\" },
  { label: "HKCC", path: "HKCC:\\" },
];

// ─── Main Component ───────────────────────────────────────────

export default function RemoteRegistryBrowser() {
  const { pcName, env, addLog } = useEnvironment();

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

  const target = pcName || undefined;
  const isOnline = env.online === "online" || env.online === "slow";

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
        addLog("log-err", `[REMOTE-REG] Registry: ${err}`);
      } finally {
        setLoading(false);
      }
    },
    [addLog]
  );

  useEffect(() => {
    if (target && isOnline) {
      loadData(currentPath);
    } else {
      setLoading(false);
    }
  }, [currentPath, loadData, target, isOnline]);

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
      addLog(
        "log-ok",
        `[REMOTE-REG] Registry value set: ${editPath}\\${editName} on ${target}`
      );
      setShowEditor(false);
      loadData(currentPath);
    } catch (err) {
      setError(String(err));
      addLog("log-err", `[REMOTE-REG] Registry set failed: ${err}`);
    }
  }, [
    editPath,
    editName,
    editValue,
    editType,
    currentPath,
    addLog,
    loadData,
    target,
  ]);

  // ─── Delete operations ──────────────────────────────────────

  const confirmDeleteValue = useCallback(
    (name: string) => {
      setConfirmMsg(`Delete registry value "${name}"?`);
      setConfirmAction(() => async () => {
        try {
          await deleteRegistryValue(currentPath, name);
          addLog(
            "log-ok",
            `[REMOTE-REG] Registry value deleted: ${name} on ${target}`
          );
          loadData(currentPath);
        } catch (err) {
          setError(String(err));
          addLog("log-err", `[REMOTE-REG] Registry delete failed: ${err}`);
        }
        setConfirmAction(null);
        setConfirmMsg("");
      });
    },
    [currentPath, addLog, loadData, target]
  );

  const confirmDeleteKey = useCallback(
    (name: string) => {
      setConfirmMsg(`Delete registry key "${name}" and all subkeys/values?`);
      setConfirmAction(() => async () => {
        try {
          await deleteRegistryKey(`${currentPath}\\${name}`);
          addLog(
            "log-ok",
            `[REMOTE-REG] Registry key deleted: ${name} on ${target}`
          );
          loadData(currentPath);
        } catch (err) {
          setError(String(err));
          addLog("log-err", `[REMOTE-REG] Registry delete failed: ${err}`);
        }
        setConfirmAction(null);
        setConfirmMsg("");
      });
    },
    [currentPath, addLog, loadData, target]
  );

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
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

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
          <SectionTitle>Remote Registry Browser</SectionTitle>
          <div style={{ fontSize: 11, color: ss.textMuted }}>
            Browse, view, and edit the Windows registry on{" "}
            {target || "a remote PC"}
          </div>
        </div>
      </div>

      {/* Connection status */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 14px",
          marginBottom: 14,
          background: isOnline ? ss.badgeOkBg : ss.badgeErrBg,
          border: `1px solid ${isOnline ? "rgba(63,185,80,.25)" : "rgba(248,81,73,.25)"}`,
          borderRadius: 8,
        }}
      >
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            flexShrink: 0,
            background: isOnline ? ss.ledGreen : ss.ledRed,
            boxShadow: isOnline
              ? `0 0 6px ${ss.ledGreenGlow}`
              : `0 0 6px ${ss.ledRedGlow}`,
          }}
        />
        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: isOnline ? ss.ledGreen : ss.ledRed,
            }}
          >
            {isOnline
              ? `${target} is reachable — ${env.latency}ms`
              : `${target || "No target PC"} is unreachable`}
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 1 }}>
            {isOnline
              ? "Remote registry access available — WinRM must be enabled on target"
              : "Connect to a remote PC first to browse its registry"}
          </div>
        </div>
      </div>

      {/* Hive shortcuts */}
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
        </div>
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
          <svg
            fill="none"
            height="16"
            stroke={ss.accentBlue}
            strokeWidth="2.5"
            style={{
              animation: "ss-spin .8s linear infinite",
              marginRight: 8,
              verticalAlign: "middle",
            }}
            viewBox="0 0 24 24"
            width="16"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          Loading registry from {target}…
        </div>
      )}

      {/* No target */}
      {!(loading || target) && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            padding: 48,
            color: ss.textMuted,
            fontSize: 12,
          }}
        >
          <svg
            fill="none"
            height="32"
            stroke="currentColor"
            strokeWidth="1.5"
            style={{ opacity: 0.4 }}
            viewBox="0 0 24 24"
            width="32"
          >
            <rect height="14" rx="2" width="20" x="2" y="5" />
            <line x1="2" x2="22" y1="10" y2="10" />
          </svg>
          <div style={{ fontWeight: 600, color: ss.textSecondary }}>
            No Remote PC Connected
          </div>
          <div style={{ textAlign: "center", maxWidth: 320, lineHeight: 1.6 }}>
            Connect to a remote PC from the Dashboard or Remote Tools page
            first. Registry will be loaded automatically from the connected
            target.
          </div>
        </div>
      )}

      {/* Main content */}
      {!loading && target && (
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
