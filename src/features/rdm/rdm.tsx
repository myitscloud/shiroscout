// src/features/rdm/rdm.tsx
//
// Remote Desktop Connection Manager — Item 1 of Phase 2 roadmap.
// Saved connection profiles, quick connect, multi-monitor, admin session,
// gateway config, and connection history.

import { useCallback, useEffect, useState } from "react";

import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { launchRdp } from "@/lib/tauri-commands";
import { useConfirm } from "@/components/common/ConfirmDialog";

// ─── Types ────────────────────────────────────────────────────

interface RdpProfile {
  id: string;
  name: string;
  hostname: string;
  port: number;
  multiMonitor: boolean;
  adminSession: boolean;
  gatewayHost?: string;
  gatewayPort?: number;
  username?: string;
  domain?: string;
  fullScreen: boolean;
  desktopWidth: number;
  desktopHeight: number;
  createdAt: string;
  lastUsed: string | null;
}

interface RdpHistoryEntry {
  hostname: string;
  timestamp: string;
}

type ActionStatus = "idle" | "running" | "done" | "error";

// ─── Defaults ─────────────────────────────────────────────────

const STORAGE_KEY_PROFILES = "shiroscout_rdp_profiles";
const STORAGE_KEY_HISTORY = "shiroscout_rdp_history";

const DEFAULT_PROFILE: Omit<RdpProfile, "id" | "createdAt" | "lastUsed"> = {
  name: "",
  hostname: "",
  port: 3389,
  multiMonitor: false,
  adminSession: false,
  gatewayHost: "",
  gatewayPort: 443,
  username: "",
  domain: "",
  fullScreen: false,
  desktopWidth: 1280,
  desktopHeight: 720,
};

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadProfiles(): RdpProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROFILES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveProfiles(profiles: RdpProfile[]) {
  localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(profiles));
}

function loadHistory(): RdpHistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory(history: RdpHistoryEntry[]) {
  // Keep last 50 entries
  const trimmed = history.slice(0, 50);
  localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(trimmed));
}

// ─── Micro-components ─────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: ss.textMuted,
        textTransform: "uppercase",
        letterSpacing: ".08em",
        marginBottom: 8,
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
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  maxLength?: number;
}) {
  return (
    <div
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

function InputField({
  maxLength,
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  style,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  style?: React.CSSProperties;
  maxLength?: number;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3, ...style }}>
      <label
        style={{
          fontSize: 10,
          color: ss.textMuted,
          fontFamily: ss.fontUI,
          fontWeight: 500,
        }}
      >
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        style={{
          padding: "5px 8px",
          fontSize: 11,
          fontFamily: ss.fontMono,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 5,
          color: ss.textPrimary,
          outline: "none",
          width: "100%",
          boxSizing: "border-box",
        }}
      />
    </div>
  );
}

function CheckboxField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: 11,
        color: ss.textSecondary,
        fontFamily: ss.fontUI,
        cursor: "pointer",
        userSelect: "none",
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ accentColor: ss.accentBlue }}
      />
      {label}
    </label>
  );
}

function ActionBtn({
  label,
  onClick,
  status,
  icon,
  variant = "default",
  disabled,
}: {
  label: string;
  onClick: () => void;
  status?: ActionStatus;
  icon?: React.ReactNode;
  variant?: "default" | "success" | "danger";
  disabled?: boolean;
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";

  const colorMap: Record<string, string> = {
    default: ss.textSecondary,
    success: ss.badgeOk,
    danger: ss.badgeErr,
  };

  const bgMap: Record<string, string> = {
    default: ss.bgActive,
    success: ss.badgeOkBg,
    danger: ss.badgeErrBg,
  };

  return (
    <button
      disabled={disabled || isRunning}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        padding: "5px 10px",
        fontSize: 10,
        fontFamily: ss.fontUI,
        background: isRunning ? ss.bgActive : hov ? bgMap[variant] : ss.bgSurface,
        border: `1px solid ${isRunning ? ss.accentBlueBorder : hov ? ss.border : ss.border}`,
        borderRadius: 5,
        color: isRunning ? ss.accentBlue : hov ? colorMap[variant] : ss.textSecondary,
        cursor: disabled || isRunning ? "not-allowed" : "pointer",
        opacity: disabled ? 0.4 : 1,
        transition: "all .12s",
      }}
    >
      {isRunning ? (
        <svg
          fill="none"
          height="10"
          stroke={ss.accentBlue}
          strokeWidth="2.5"
          style={{ animation: "ss-spin .8s linear infinite" }}
          viewBox="0 0 24 24"
          width="10"
        >
          <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
          <polyline points="21 3 21 9 15 9" />
        </svg>
      ) : (
        icon
      )}
      {label}
    </button>
  );
}

// ─── Main Component ───────────────────────────────────────────

export default function RdmPage() {
  const { addLog } = useEnvironment();

  // Quick connect
  const [quickHost, setQuickHost] = useState("");
  const [quickStatus, setQuickStatus] = useState<ActionStatus>("idle");

  // Profiles
  const [profiles, setProfiles] = useState<RdpProfile[]>(loadProfiles);
  const [editingProfile, setEditingProfile] = useState<RdpProfile | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editorDraft, setEditorDraft] = useState<Omit<RdpProfile, "id" | "createdAt" | "lastUsed">>({ ...DEFAULT_PROFILE });

  // History
  const [history, setHistory] = useState<RdpHistoryEntry[]>(loadHistory);

  // Save profiles when they change
  useEffect(() => {
    saveProfiles(profiles);
  }, [profiles]);

  // Save history when it changes
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // ── Quick Connect ──────────────────────────────────────────

  const handleQuickConnect = useCallback(async () => {
    const host = quickHost.trim();
    if (!host) return;
    setQuickStatus("running");
    try {
      const msg = await launchRdp(host);
      addLog("log-info", `RDP quick connect: ${host} — ${msg}`);

      setHistory((prev) => [{ hostname: host, timestamp: new Date().toISOString() }, ...prev]);
      setQuickStatus("done");
      setTimeout(() => setQuickStatus("idle"), 1500);
    } catch (err) {
      addLog("log-err", `RDP quick connect failed: ${err}`);

      setQuickStatus("error");
      setTimeout(() => setQuickStatus("idle"), 3000);
    }
  }, [quickHost, addLog]);

  // ── Profile Connect ────────────────────────────────────────

  const handleProfileConnect = useCallback(
    async (profile: RdpProfile) => {
      try {
        const msg = await launchRdp(profile.hostname);
        addLog("log-info", `RDP profile '${profile.name}': ${msg}`);
        setProfiles((prev) =>
          prev.map((p) =>
            p.id === profile.id ? { ...p, lastUsed: new Date().toISOString() } : p
          )
        );
        setHistory((prev) => [
          { hostname: profile.hostname, timestamp: new Date().toISOString() },
          ...prev,
        ]);
      } catch (err) {
        addLog("log-err", `RDP profile '${profile.name}' failed: ${err}`);
      }
    },
    [addLog]
  );

  // ── Profile CRUD ───────────────────────────────────────────

  const openNewProfile = useCallback(() => {
    setEditorDraft({ ...DEFAULT_PROFILE });
    setEditingProfile(null);
    setShowEditor(true);
  }, []);

  const openEditProfile = useCallback((profile: RdpProfile) => {
    setEditorDraft({
      name: profile.name,
      hostname: profile.hostname,
      port: profile.port,
      multiMonitor: profile.multiMonitor,
      adminSession: profile.adminSession,
      gatewayHost: profile.gatewayHost ?? "",
      gatewayPort: profile.gatewayPort ?? 443,
      username: profile.username ?? "",
      domain: profile.domain ?? "",
      fullScreen: profile.fullScreen,
      desktopWidth: profile.desktopWidth,
      desktopHeight: profile.desktopHeight,
    });
    setEditingProfile(profile);
    setShowEditor(true);
  }, []);

  const saveEditor = useCallback(() => {
    if (!editorDraft.name.trim() || !editorDraft.hostname.trim()) return;

    if (editingProfile) {
      // Update existing
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === editingProfile.id
            ? {
                ...p,
                ...editorDraft,
                lastUsed: p.lastUsed,
              }
            : p
        )
      );
    } else {
      // Create new
      const newProfile: RdpProfile = {
        id: generateId(),
        ...editorDraft,
        createdAt: new Date().toISOString(),
        lastUsed: null,
      };
      setProfiles((prev) => [newProfile, ...prev]);
    }
    setShowEditor(false);
    setEditingProfile(null);
  }, [editorDraft, editingProfile]);

  const confirm = useConfirm();

  const deleteProfile = useCallback(async (id: string) => {
    const profile = profiles.find((p) => p.id === id);
    const ok = await confirm({
      title: "Delete RDP Profile",
      message: `Delete connection profile "${profile?.name || id}"? This cannot be undone.`,
      confirmLabel: "Delete",
      severity: "error",
    });
    if (ok) {
      setProfiles((prev) => prev.filter((p) => p.id !== id));
      addLog("log-warn", `[RDM] Deleted RDP profile: ${profile?.name || id}`);
    }
  }, [profiles, confirm, addLog]);

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  // ── Render ─────────────────────────────────────────────────

  return (
    <div
      style={{
        padding: 20,
        fontFamily: ss.fontUI,
        color: ss.textPrimary,
        maxWidth: 1200,
        margin: "0 auto",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 20,
        }}
      >
        <svg
          fill="none"
          height="20"
          stroke={ss.accentBlue}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="20"
        >
          <rect height="14" rx="2" width="20" x="2" y="5" />
          <line x1="2" x2="22" y1="10" y2="10" />
          <line x1="8" x2="16" y1="2" y2="2" />
          <line x1="12" x2="12" y1="2" y2="5" />
        </svg>
        <span style={{ fontSize: 15, fontWeight: 600, color: ss.textPrimary }}>
          Remote Desktop Connection Manager
        </span>
      </div>

      {/* Quick Connect */}
      <Card style={{ marginBottom: 16 }}>
        <SectionTitle>Quick Connect</SectionTitle>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <InputField
              label="Hostname or IP"
              value={quickHost}
              onChange={setQuickHost}
              placeholder="e.g. pc-01.corp.local or 10.0.0.50"
            />
          </div>
          <ActionBtn
            label="Connect"
            onClick={handleQuickConnect}
            status={quickStatus}
            disabled={!quickHost.trim()}
            icon={
              <svg
                fill="none"
                height="10"
                stroke="currentColor"
                strokeWidth="2.5"
                viewBox="0 0 24 24"
                width="10"
              >
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
            }
            variant="success"
          />
        </div>
      </Card>

      {/* Profiles + History side by side */}
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        {/* Saved Profiles */}
        <div style={{ flex: 2, minWidth: 350 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 8,
            }}
          >
            <SectionTitle>Saved Connections</SectionTitle>
            <ActionBtn
              label="New Profile"
              onClick={openNewProfile}
              icon={
                <svg
                  fill="none"
                  height="10"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  viewBox="0 0 24 24"
                  width="10"
                >
                  <line x1="12" x2="12" y1="5" y2="19" />
                  <line x1="5" x2="19" y1="12" y2="12" />
                </svg>
              }
            />
          </div>

          {profiles.length === 0 ? (
            <Card>
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  textAlign: "center",
                  padding: "20px 0",
                }}
              >
                No saved connections yet. Create a profile to quickly connect to
                remote PCs.
              </div>
            </Card>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {profiles.map((profile) => (
                <Card key={profile.id} style={{ padding: 12 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: ss.textPrimary,
                          fontFamily: ss.fontMono,
                        }}
                      >
                        {profile.name}
                      </div>
                      <div
                        style={{
                          fontSize: 10,
                          color: ss.textMuted,
                          marginTop: 2,
                        }}
                      >
                        {profile.hostname}:{profile.port}
                        {profile.adminSession && " [Admin]"}
                        {profile.multiMonitor && " [Multi-Mon]"}
                        {profile.gatewayHost && ` via ${profile.gatewayHost}`}
                      </div>
                      {profile.lastUsed && (
                        <div
                          style={{
                            fontSize: 9,
                            color: ss.textMuted,
                            marginTop: 2,
                          }}
                        >
                          Last used:{" "}
                          {new Date(profile.lastUsed).toLocaleString()}
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 4 }}>
                      <ActionBtn
                        label="Connect"
                        onClick={() => handleProfileConnect(profile)}
                        icon={
                          <svg
                            fill="none"
                            height="9"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            viewBox="0 0 24 24"
                            width="9"
                          >
                            <polygon points="5 3 19 12 5 21 5 3" />
                          </svg>
                        }
                        variant="success"
                      />
                      <ActionBtn
                        label="Edit"
                        onClick={() => openEditProfile(profile)}
                        icon={
                          <svg
                            fill="none"
                            height="9"
                            stroke="currentColor"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="9"
                          >
                            <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                        }
                      />
                      <ActionBtn
                        label="Delete"
                        onClick={() => deleteProfile(profile.id)}
                        icon={
                          <svg
                            fill="none"
                            height="9"
                            stroke="currentColor"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="9"
                          >
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                          </svg>
                        }
                        variant="danger"
                      />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* History */}
        <div style={{ flex: 1, minWidth: 250 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 8,
            }}
          >
            <SectionTitle>Recent Connections</SectionTitle>
            {history.length > 0 && (
              <ActionBtn
                label="Clear"
                onClick={clearHistory}
                icon={
                  <svg
                    fill="none"
                    height="9"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="9"
                  >
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                  </svg>
                }
                variant="danger"
              />
            )}
          </div>

          <Card>
            {history.length === 0 ? (
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  textAlign: "center",
                  padding: "20px 0",
                }}
              >
                No recent connections.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {history.map((entry, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "4px 0",
                      borderBottom:
                        i < history.length - 1
                          ? `1px solid ${ss.border}`
                          : "none",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: ss.fontMono,
                        fontSize: 11,
                        color: ss.textPrimary,
                      }}
                    >
                      {entry.hostname}
                    </span>
                    <span
                      style={{
                        fontSize: 9,
                        color: ss.textMuted,
                      }}
                    >
                      {new Date(entry.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Profile Editor Modal */}
      {showEditor && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}
          onClick={() => setShowEditor(false)}
        >
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 10,
              padding: 24,
              width: 480,
              maxHeight: "80vh",
              overflowY: "auto",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: ss.textPrimary,
                marginBottom: 16,
                fontFamily: ss.fontUI,
              }}
            >
              {editingProfile ? "Edit Connection" : "New Connection"}
            </div>

            <div
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <InputField
                label="Profile Name"
                value={editorDraft.name}
                onChange={(v) =>
                  setEditorDraft((p) => ({ ...p, name: v }))
                }
                placeholder="e.g. Work PC"
              />
              <InputField
                label="Hostname / IP"
                value={editorDraft.hostname}
                onChange={(v) =>
                  setEditorDraft((p) => ({ ...p, hostname: v }))
                }
                placeholder="e.g. pc-01.corp.local"
              />
              <div style={{ display: "flex", gap: 8 }}>
                <InputField
                  label="Port"
                  value={String(editorDraft.port)}
                  onChange={(v) =>
                    setEditorDraft((p) => ({
                      ...p,
                      port: parseInt(v) || 3389,
                    }))
                  }
                  type="number"
                  style={{ flex: 1 }}
                />
                <InputField
                  label="Username"
                  value={editorDraft.username ?? ""}
                  onChange={(v) =>
                    setEditorDraft((p) => ({ ...p, username: v }))
                  }
                  placeholder="Optional"
                  style={{ flex: 1 }}
                />
                <InputField
                  label="Domain"
                  value={editorDraft.domain ?? ""}
                  onChange={(v) =>
                    setEditorDraft((p) => ({ ...p, domain: v }))
                  }
                  placeholder="Optional"
                  style={{ flex: 1 }}
                />
              </div>

              {/* Gateway */}
              <div
                style={{
                  borderTop: `1px solid ${ss.border}`,
                  paddingTop: 10,
                  marginTop: 4,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    color: ss.textMuted,
                    marginBottom: 8,
                    fontFamily: ss.fontUI,
                  }}
                >
                  RD Gateway (Optional)
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <InputField
                    label="Gateway Host"
                    value={editorDraft.gatewayHost ?? ""}
                    onChange={(v) =>
                      setEditorDraft((p) => ({ ...p, gatewayHost: v }))
                    }
                    placeholder="e.g. gateway.corp.local"
                    style={{ flex: 1 }}
                  />
                  <InputField
                    label="Port"
                    value={String(editorDraft.gatewayPort ?? 443)}
                    onChange={(v) =>
                      setEditorDraft((p) => ({
                        ...p,
                        gatewayPort: parseInt(v) || 443,
                      }))
                    }
                    type="number"
                    style={{ width: 80 }}
                  />
                </div>
              </div>

              {/* Options */}
              <div
                style={{
                  borderTop: `1px solid ${ss.border}`,
                  paddingTop: 10,
                  marginTop: 4,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    color: ss.textMuted,
                    marginBottom: 8,
                    fontFamily: ss.fontUI,
                  }}
                >
                  Display Options
                </div>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 10,
                  }}
                >
                  <CheckboxField
                    label="Multi-Monitor"
                    checked={editorDraft.multiMonitor}
                    onChange={(v) =>
                      setEditorDraft((p) => ({ ...p, multiMonitor: v }))
                    }
                  />
                  <CheckboxField
                    label="Admin Session"
                    checked={editorDraft.adminSession}
                    onChange={(v) =>
                      setEditorDraft((p) => ({ ...p, adminSession: v }))
                    }
                  />
                  <CheckboxField
                    label="Full Screen"
                    checked={editorDraft.fullScreen}
                    onChange={(v) =>
                      setEditorDraft((p) => ({ ...p, fullScreen: v }))
                    }
                  />
                </div>
                {!editorDraft.fullScreen && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <InputField
                      label="Width"
                      value={String(editorDraft.desktopWidth)}
                      onChange={(v) =>
                        setEditorDraft((p) => ({
                          ...p,
                          desktopWidth: parseInt(v) || 1280,
                        }))
                      }
                      type="number"
                      style={{ flex: 1 }}
                    />
                    <InputField
                      label="Height"
                      value={String(editorDraft.desktopHeight)}
                      onChange={(v) =>
                        setEditorDraft((p) => ({
                          ...p,
                          desktopHeight: parseInt(v) || 720,
                        }))
                      }
                      type="number"
                      style={{ flex: 1 }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Actions */}
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 16,
                borderTop: `1px solid ${ss.border}`,
                paddingTop: 12,
              }}
            >
              <ActionBtn
                label="Cancel"
                onClick={() => setShowEditor(false)}
              />
              <ActionBtn
                label={editingProfile ? "Save Changes" : "Create Profile"}
                onClick={saveEditor}
                variant="success"
                disabled={
                  !editorDraft.name.trim() || !editorDraft.hostname.trim()
                }
                icon={
                  <svg
                    fill="none"
                    height="10"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                    width="10"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}








