import { useCallback, useEffect, useState } from "react";
import { useConfirm } from "@/components/common/ConfirmDialog";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { launchRdp } from "@/lib/tauri-commands";
import { ActionBtn } from "./components/ActionBtn";
import { Card } from "./components/Card";
import { CheckboxField } from "./components/CheckboxField";
import { InputField } from "./components/InputField";
import { SectionTitle } from "./components/SectionTitle";
import type { ActionStatus, RdpHistoryEntry, RdpProfile } from "./rdm-types";
import {
  DEFAULT_PROFILE,
  generateId,
  loadHistory,
  loadProfiles,
  saveHistory,
  saveProfiles,
} from "./rdm-utils";

// ─── Main RDM Page ────────────────────────────────────────────
export default function RdmPage() {
  const { addLog } = useEnvironment();

  const [quickHost, setQuickHost] = useState("");
  const [quickStatus, setQuickStatus] = useState<ActionStatus>("idle");
  const [profiles, setProfiles] = useState<RdpProfile[]>(loadProfiles);
  const [editingProfile, setEditingProfile] = useState<RdpProfile | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editorDraft, setEditorDraft] = useState<
    Omit<RdpProfile, "id" | "createdAt" | "lastUsed">
  >({ ...DEFAULT_PROFILE });
  const [history, setHistory] = useState<RdpHistoryEntry[]>(loadHistory);

  useEffect(() => {
    saveProfiles(profiles);
  }, [profiles]);
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  const handleQuickConnect = useCallback(async () => {
    const host = quickHost.trim();
    if (!host) {
      return;
    }
    setQuickStatus("running");
    try {
      const msg = await launchRdp(host);
      addLog("log-info", `RDP quick connect: ${host} — ${msg}`);
      setHistory((prev) => [
        { hostname: host, timestamp: new Date().toISOString() },
        ...prev,
      ]);
      setQuickStatus("done");
      setTimeout(() => setQuickStatus("idle"), 1500);
    } catch (err) {
      addLog("log-err", `RDP quick connect failed: ${err}`);
      setQuickStatus("error");
      setTimeout(() => setQuickStatus("idle"), 3000);
    }
  }, [quickHost, addLog]);

  const handleProfileConnect = useCallback(
    async (profile: RdpProfile) => {
      try {
        const msg = await launchRdp(profile.hostname);
        addLog("log-info", `RDP profile '${profile.name}': ${msg}`);
        setProfiles((prev) =>
          prev.map((p) =>
            p.id === profile.id
              ? { ...p, lastUsed: new Date().toISOString() }
              : p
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
    if (!(editorDraft.name.trim() && editorDraft.hostname.trim())) {
      return;
    }
    if (editingProfile) {
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === editingProfile.id
            ? { ...p, ...editorDraft, lastUsed: p.lastUsed }
            : p
        )
      );
    } else {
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
  const deleteProfile = useCallback(
    async (id: string) => {
      const profile = profiles.find((p) => p.id === id);
      const ok = await confirm({
        title: "Delete RDP Profile",
        message: `Delete connection profile "${profile?.name || id}"?`,
        confirmLabel: "Delete",
        severity: "error",
      });
      if (ok) {
        setProfiles((prev) => prev.filter((p) => p.id !== id));
        addLog("log-warn", `[RDM] Deleted RDP profile: ${profile?.name || id}`);
      }
    },
    [profiles, confirm, addLog]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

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

      <Card style={{ marginBottom: 16 }}>
        <SectionTitle>Quick Connect</SectionTitle>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <InputField
              label="Hostname or IP"
              onChange={setQuickHost}
              placeholder="e.g. pc-01.corp.local or 10.0.0.50"
              value={quickHost}
            />
          </div>
          <ActionBtn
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
            label="Connect"
            onClick={handleQuickConnect}
            status={quickStatus}
            variant="success"
          />
        </div>
      </Card>

      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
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
              label="New Profile"
              onClick={openNewProfile}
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
                No saved connections yet.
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
                        label="Connect"
                        onClick={() => handleProfileConnect(profile)}
                        variant="success"
                      />
                      <ActionBtn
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
                        label="Edit"
                        onClick={() => openEditProfile(profile)}
                      />
                      <ActionBtn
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
                        label="Delete"
                        onClick={() => deleteProfile(profile.id)}
                        variant="danger"
                      />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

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
                label="Clear"
                onClick={clearHistory}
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
                    <span style={{ fontSize: 9, color: ss.textMuted }}>
                      {new Date(entry.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {showEditor && (
        <div
          onClick={() => setShowEditor(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 10,
              padding: 24,
              width: 480,
              maxHeight: "80vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: ss.textPrimary,
                marginBottom: 16,
              }}
            >
              {editingProfile ? "Edit Connection" : "New Connection"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <InputField
                label="Profile Name"
                onChange={(v) => setEditorDraft((p) => ({ ...p, name: v }))}
                placeholder="e.g. Work PC"
                value={editorDraft.name}
              />
              <InputField
                label="Hostname / IP"
                onChange={(v) => setEditorDraft((p) => ({ ...p, hostname: v }))}
                placeholder="e.g. pc-01.corp.local"
                value={editorDraft.hostname}
              />
              <div style={{ display: "flex", gap: 8 }}>
                <InputField
                  label="Port"
                  onChange={(v) =>
                    setEditorDraft((p) => ({
                      ...p,
                      port: Number.parseInt(v) || 3389,
                    }))
                  }
                  style={{ flex: 1 }}
                  type="number"
                  value={String(editorDraft.port)}
                />
                <InputField
                  label="Username"
                  onChange={(v) =>
                    setEditorDraft((p) => ({ ...p, username: v }))
                  }
                  style={{ flex: 1 }}
                  value={editorDraft.username ?? ""}
                />
                <InputField
                  label="Domain"
                  onChange={(v) => setEditorDraft((p) => ({ ...p, domain: v }))}
                  style={{ flex: 1 }}
                  value={editorDraft.domain ?? ""}
                />
              </div>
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
                  }}
                >
                  RD Gateway (Optional)
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <InputField
                    label="Gateway Host"
                    onChange={(v) =>
                      setEditorDraft((p) => ({ ...p, gatewayHost: v }))
                    }
                    style={{ flex: 1 }}
                    value={editorDraft.gatewayHost ?? ""}
                  />
                  <InputField
                    label="Port"
                    onChange={(v) =>
                      setEditorDraft((p) => ({
                        ...p,
                        gatewayPort: Number.parseInt(v) || 443,
                      }))
                    }
                    style={{ width: 80 }}
                    type="number"
                    value={String(editorDraft.gatewayPort ?? 443)}
                  />
                </div>
              </div>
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
                  }}
                >
                  Display Options
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  <CheckboxField
                    checked={editorDraft.multiMonitor}
                    label="Multi-Monitor"
                    onChange={(v) =>
                      setEditorDraft((p) => ({ ...p, multiMonitor: v }))
                    }
                  />
                  <CheckboxField
                    checked={editorDraft.adminSession}
                    label="Admin Session"
                    onChange={(v) =>
                      setEditorDraft((p) => ({ ...p, adminSession: v }))
                    }
                  />
                  <CheckboxField
                    checked={editorDraft.fullScreen}
                    label="Full Screen"
                    onChange={(v) =>
                      setEditorDraft((p) => ({ ...p, fullScreen: v }))
                    }
                  />
                </div>
                {!editorDraft.fullScreen && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <InputField
                      label="Width"
                      onChange={(v) =>
                        setEditorDraft((p) => ({
                          ...p,
                          desktopWidth: Number.parseInt(v) || 1280,
                        }))
                      }
                      style={{ flex: 1 }}
                      type="number"
                      value={String(editorDraft.desktopWidth)}
                    />
                    <InputField
                      label="Height"
                      onChange={(v) =>
                        setEditorDraft((p) => ({
                          ...p,
                          desktopHeight: Number.parseInt(v) || 720,
                        }))
                      }
                      style={{ flex: 1 }}
                      type="number"
                      value={String(editorDraft.desktopHeight)}
                    />
                  </div>
                )}
              </div>
            </div>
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
              <ActionBtn label="Cancel" onClick={() => setShowEditor(false)} />
              <ActionBtn
                disabled={
                  !(editorDraft.name.trim() && editorDraft.hostname.trim())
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
                label={editingProfile ? "Save Changes" : "Create Profile"}
                onClick={saveEditor}
                variant="success"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
