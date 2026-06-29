// src/features/settings/settings.tsx
//
// Tabbed Settings page — organizes all configuration sections into
// a clean sidebar tab layout: General, AI Providers, Integrations,
// Shortcuts, Theme, About.

import { useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import LlmProvidersPanel from "@/features/settings/llm-providers";
import { ShortcutsManager } from "@/features/settings/ShortcutsManager";
import { ThemeStudio } from "@/features/shell/ThemeStudio";
import { ss } from "@/features/shell/theme";
import { loadConfig, saveConfig } from "@/lib/tauri-commands";
import { VaultSettingsPanel } from "@/features/vault/VaultSettingsPanel";
import { VaultSetupDialog } from "@/features/vault/VaultSetupDialog";
import { useVault } from "@/features/vault/VaultContext";
import { VaultUnlockScreen } from "@/features/vault/VaultUnlockScreen";

// ─── Tab definitions ──────────────────────────────────────────

interface TabDef {
  id: string;
  label: string;
  icon: React.ReactNode;
}

const TABS: TabDef[] = [
  {
    id: "general",
    label: "General",
    icon: (
      <svg fill="none" height="14" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="14">
        <title>General</title>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
      </svg>
    ),
  },
  {
    id: "ai",
    label: "AI Providers",
    icon: (
      <svg fill="none" height="14" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="14">
        <title>AI</title>
        <path d="M12 2a4 4 0 014 4c0 2-2 3-2 5h-4c0-2-2-3-2-5a4 4 0 014-4z" />
        <path d="M10 16h4l-1 4h-2l-1-4z" />
      </svg>
    ),
  },
  {
    id: "integrations",
    label: "Integrations",
    icon: (
      <svg fill="none" height="14" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="14">
        <title>Integrations</title>
        <circle cx="18" cy="18" r="3" />
        <circle cx="6" cy="6" r="3" />
        <path d="M13 6h3a2 2 0 012 2v7" />
        <line x1="6" x2="6" y1="9" y2="21" />
      </svg>
    ),
  },
  {
    id: "security",
    label: "Security",
    icon: (
      <svg fill="none" height="14" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="14">
        <title>Security</title>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
  {
    id: "shortcuts",
    label: "Shortcuts",
    icon: (
      <svg fill="none" height="14" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="14">
        <title>Shortcuts</title>
        <rect height="14" rx="2" width="20" x="2" y="5" />
        <path d="M6 9h4l-3.5 5H10" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: "theme",
    label: "Theme",
    icon: (
      <svg fill="none" height="14" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="14">
        <title>Theme</title>
        <circle cx="12" cy="12" r="5" />
        <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
      </svg>
    ),
  },
  {
    id: "about",
    label: "About",
    icon: (
      <svg fill="none" height="14" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="14">
        <title>About</title>
        <circle cx="12" cy="12" r="10" />
        <line x1="12" x2="12" y1="16" y2="12" />
        <line x1="12" x2="12.01" y1="8" y2="8" />
      </svg>
    ),
  },
];

// ─── Reusable UI building blocks ──────────────────────────────

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 16,
        marginBottom: 14,
      }}
    >
      {children}
    </div>
  );
}

function CardTitle({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: ss.textSecondary,
        marginBottom: 14,
        textTransform: "uppercase",
        letterSpacing: ".06em",
        display: "flex",
        alignItems: "center",
        gap: 6,
        paddingBottom: 10,
        borderBottom: `1px solid ${ss.border}`,
      }}
    >
      {children}
    </div>
  );
}

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "10px 0",
        borderBottom: `1px solid ${ss.borderSubtle}`,
        gap: 16,
      }}
    >
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: 12,
            color: ss.textPrimary,
            marginBottom: description ? 2 : 0,
          }}
        >
          {label}
        </div>
        {description && (
          <div style={{ fontSize: 11, color: ss.textMuted }}>{description}</div>
        )}
      </div>
      {children}
    </div>
  );
}

function Toggle({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      onClick={() => onChange(!value)}
      style={{
        width: 40,
        height: 22,
        borderRadius: 11,
        background: value ? ss.ledGreen : ss.bgActive,
        border: "none",
        cursor: "pointer",
        position: "relative",
        transition: "background .2s",
        flexShrink: 0,
      }}
      type="button"
    >
      <div
        style={{
          position: "absolute",
          top: 3,
          left: value ? 21 : 3,
          width: 16,
          height: 16,
          borderRadius: "50%",
          background: "white",
          transition: "left .2s",
          boxShadow: "0 1px 3px rgba(0,0,0,.3)",
        }}
      />
    </button>
  );
}

function NumberInput({
  value,
  onChange,
  min,
  max,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <input
      max={max}
      min={min}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        padding: "5px 10px",
        color: ss.textPrimary,
        fontSize: 11,
        fontFamily: ss.fontMono,
        outline: "none",
        width: 80,
      }}
      type="number"
      value={value}
    />
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
  type = "text",
  wide,
  maxLength,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  wide?: boolean;
  maxLength?: number;
}) {
  return (
    <input
      maxLength={maxLength}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        padding: "5px 10px",
        color: ss.textPrimary,
        fontSize: 11,
        fontFamily: type === "password" || !wide ? ss.fontMono : ss.fontUI,
        outline: "none",
        width: wide ? 260 : 160,
      }}
      type={type}
      value={value}
    />
  );
}

function SaveBtn({
  onClick,
  saved,
  saving,
  errored,
}: {
  onClick: () => void;
  saved: boolean;
  saving?: boolean;
  errored?: boolean;
}) {
  let bg: string = ss.accentBlueBg;
  if (errored) {
    bg = ss.badgeErrBg;
  } else if (saved) {
    bg = ss.badgeOkBg;
  }
  let borderColor: string = ss.accentBlueBorder;
  if (errored) {
    borderColor = "rgba(248,81,73,.35)";
  } else if (saved) {
    borderColor = "rgba(63,185,80,.35)";
  }
  let color: string = ss.accentBlue;
  if (errored) {
    color = ss.badgeErr;
  } else if (saved) {
    color = ss.badgeOk;
  }
  return (
    <button
      disabled={saving}
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        padding: "7px 16px",
        borderRadius: 6,
        marginTop: 14,
        background: bg,
        border: `1px solid ${borderColor}`,
        color,
        fontSize: 11,
        cursor: saving ? "wait" : "pointer",
        fontFamily: ss.fontUI,
        transition: "all .2s",
      }}
      type="button"
    >
      {errored && (
        <>
          <svg fill="none" height="11" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="11">
            <title>Error</title>
            <line x1="18" x2="6" y1="6" y2="18" />
            <line x1="6" x2="18" y1="6" y2="18" />
          </svg>
          Save Failed
        </>
      )}
      {!errored && saved && (
        <>
          <svg fill="none" height="11" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="11">
            <title>Saved</title>
            <polyline points="20 6 9 17 4 12" />
          </svg>
          Saved!
        </>
      )}
      {!(errored || saved) && (saving ? "Saving…" : "Save Settings")}
    </button>
  );
}

function useSaveTimer(setSaved: (v: boolean) => void, setErrored?: (v: boolean) => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );
  function flashSaved() {
    setErrored?.(false);
    setSaved(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setSaved(false), 2500);
  }
  function flashError() {
    setSaved(false);
    setErrored?.(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setErrored?.(false), 4000);
  }
  return { flashSaved, flashError };
}

// ─── Tab panels ───────────────────────────────────────────────

function GeneralTab({
  autoDetect,
  setAutoDetect,
  recheckOnChange,
  setRecheckOnChange,
  pingInterval,
  setPingInterval,
  latencyThreshold,
  setLatencyThreshold,
  labSimulationMode,
  setLabSimulationMode,
  detSaved,
  detErrored,
  detSaving,
  saveDetSection,
}: {
  autoDetect: boolean;
  setAutoDetect: (v: boolean) => void;
  recheckOnChange: boolean;
  setRecheckOnChange: (v: boolean) => void;
  pingInterval: number;
  setPingInterval: (v: number) => void;
  latencyThreshold: number;
  setLatencyThreshold: (v: number) => void;
  labSimulationMode: boolean;
  setLabSimulationMode: (v: boolean) => void;
  detSaved: boolean;
  detErrored: boolean;
  detSaving: boolean;
  saveDetSection: () => void;
}) {
  return (
    <Card>
      <CardTitle>
        <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
          <title>Detection</title>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
        </svg>
        Detection Settings
      </CardTitle>
      <SettingRow description="Run environment detection when app starts" label="Auto-detect on launch">
        <Toggle onChange={setAutoDetect} value={autoDetect} />
      </SettingRow>
      <SettingRow description="Auto re-detect when a new PC name is entered" label="Re-check on PC name change">
        <Toggle onChange={setRecheckOnChange} value={recheckOnChange} />
      </SettingRow>
      <SettingRow description="How often to check if the PC is online" label="Heartbeat ping interval (sec)">
        <NumberInput max={300} min={10} onChange={setPingInterval} value={pingInterval} />
      </SettingRow>
      <SettingRow description="Ping above this value turns LED yellow" label="Yellow LED latency threshold (ms)">
        <NumberInput max={1000} min={10} onChange={setLatencyThreshold} value={latencyThreshold} />
      </SettingRow>
      <SettingRow description="Bypass standalone system gates & simulate domain environment" label="Lab Simulation Mode (Entra/Intune/AD Mock)">
        <Toggle onChange={setLabSimulationMode} value={labSimulationMode} />
      </SettingRow>
      <SaveBtn errored={detErrored} onClick={saveDetSection} saved={detSaved} saving={detSaving} />
    </Card>
  );
}

function IntegrationsTab({
  smtpServer,
  setSmtpServer,
  smtpFrom,
  setSmtpFrom,
  snowInstance,
  setSnowInstance,
  intSaved,
  intErrored,
  intSaving,
  saveIntSection,
}: {
  smtpServer: string;
  setSmtpServer: (v: string) => void;
  smtpFrom: string;
  setSmtpFrom: (v: string) => void;
  snowInstance: string;
  setSnowInstance: (v: string) => void;
  intSaved: boolean;
  intErrored: boolean;
  intSaving: boolean;
  saveIntSection: () => void;
}) {
  return (
    <Card>
      <CardTitle>
        <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
          <title>Integrations</title>
          <circle cx="18" cy="18" r="3" />
          <circle cx="6" cy="6" r="3" />
          <path d="M13 6h3a2 2 0 012 2v7" />
          <line x1="6" x2="6" y1="9" y2="21" />
        </svg>
        SMTP & ServiceNow
      </CardTitle>
      <SettingRow description="Server for sending email reports" label="SMTP Server">
        <TextInput maxLength={255} onChange={setSmtpServer} placeholder="smtp.corp.local" value={smtpServer} wide />
      </SettingRow>
      <SettingRow description="Sender email address" label="From Address">
        <TextInput maxLength={254} onChange={setSmtpFrom} placeholder="helpdesk@corp.local" value={smtpFrom} wide />
      </SettingRow>
      <SettingRow description="Your ServiceNow instance URL" label="ServiceNow Instance">
        <TextInput maxLength={255} onChange={setSnowInstance} placeholder="corp.service-now.com" value={snowInstance} wide />
      </SettingRow>
      <div style={{ marginTop: 10 }}>
        <div style={{ fontSize: 11, color: ss.textMuted, marginBottom: 8 }}>
          Additional integrations (Jira, Zendesk, Slack/Teams) can be configured on the Integrations page.
        </div>
        <SaveBtn errored={intErrored} onClick={saveIntSection} saved={intSaved} saving={intSaving} />
      </div>
    </Card>
  );
}

function ShortcutsTab() {
  return (
    <Card>
      <CardTitle>
        <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
          <title>Shortcuts</title>
          <rect height="14" rx="2" width="20" x="2" y="5" />
          <path d="M6 9h4l-3.5 5H10" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Keyboard Shortcuts
      </CardTitle>
      <ShortcutsManager />
    </Card>
  );
}

function ThemeTab() {
  return (
    <Card>
      <CardTitle>
        <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
          <title>Theme Studio</title>
          <circle cx="12" cy="12" r="5" />
          <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
        </svg>
        Theme Studio / Custom Branding
      </CardTitle>
      <ThemeStudio />
    </Card>
  );
}

import { idleSetPin } from "@/lib/tauri-commands";

function SecurityTab({
  idleTimeoutMinutes,
  setIdleTimeoutMinutes,
  secSaved,
  secErrored,
  secSaving,
  saveSecSection,
}: {
  idleTimeoutMinutes: number;
  setIdleTimeoutMinutes: (v: number) => void;
  secSaved: boolean;
  secErrored: boolean;
  secSaving: boolean;
  saveSecSection: (pin: string) => void;
}) {
  const vault = useVault();
  const [pin, setPin] = useState("");
  const [setupOpen, setSetupOpen] = useState(false);

  return (
    <>
      {/* ── Credential Vault Section ── */}
      <VaultSetupDialog
        onClose={() => setSetupOpen(false)}
        open={setupOpen}
      />
      {vault.isUninitialized ? (
        <Card>
          <CardTitle>
            <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
              <title>Credential Vault</title>
              <rect height="14" rx="2" width="20" x="2" y="5" />
              <path d="M8 21h8M12 17v4" />
              <path d="M9 8l2 2-2 2M13 10h3" />
            </svg>
            Credential Vault
          </CardTitle>
          <div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginBottom: 10 }}>
              The credential vault encrypts API keys, SMTP passwords, and other secrets at rest using AES-256-GCM + Windows DPAPI. Set up a master password to get started.
            </div>
            <button
              onClick={() => setSetupOpen(true)}
              style={{
                fontSize: 11,
                padding: "6px 14px",
                borderRadius: 6,
                background: ss.accentBlueBg,
                border: `1px solid ${ss.accentBlueBorder}`,
                color: ss.accentBlue,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                fontWeight: 600,
              }}
              type="button"
            >
              🔐 Initialize Credential Vault
            </button>
          </div>
        </Card>
      ) : vault.isLocked ? (
        <Card>
          <CardTitle>
            <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
              <title>Credential Vault</title>
              <rect height="14" rx="2" width="20" x="2" y="5" />
              <path d="M8 21h8M12 17v4" />
              <path d="M9 8l2 2-2 2M13 10h3" />
            </svg>
            Credential Vault
          </CardTitle>
          <VaultUnlockScreen
            description="The credential vault is locked. Enter your master password to manage API keys and other secrets."
            onUnlocked={() => {}}
          />
        </Card>
      ) : (
        <Card>
          <CardTitle>
            <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
              <title>Credential Vault</title>
              <rect height="14" rx="2" width="20" x="2" y="5" />
              <path d="M8 21h8M12 17v4" />
              <path d="M9 8l2 2-2 2M13 10h3" />
            </svg>
            Credential Vault
          </CardTitle>
          <VaultSettingsPanel />
        </Card>
      )}

      {/* ── Session Security Section ── */}
      <Card>
        <CardTitle>
          <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
            <title>Session Security</title>
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          Session Security
        </CardTitle>
        <SettingRow description="How many minutes of inactivity before the app locks" label="Idle Timeout (minutes)">
          <NumberInput max={120} min={1} onChange={setIdleTimeoutMinutes} value={idleTimeoutMinutes} />
        </SettingRow>
        <SettingRow description="Set a 4 to 8-digit PIN to unlock the app when idle" label="Application PIN">
          <TextInput maxLength={10} onChange={setPin} placeholder="Enter new PIN" type="password" value={pin} wide={false} />
        </SettingRow>
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 11, color: ss.textMuted, marginBottom: 8 }}>
            Setting a new PIN will overwrite your old one immediately. If you forget your PIN, you can use Windows Hello / Windows Password to unlock.
          </div>
          <SaveBtn errored={secErrored} onClick={() => saveSecSection(pin)} saved={secSaved} saving={secSaving} />
        </div>
      </Card>
    </>
  );
}

function AboutTab() {
  return (
    <Card>
      <CardTitle>
        <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
          <title>About</title>
          <circle cx="12" cy="12" r="10" />
          <line x1="12" x2="12" y1="16" y2="12" />
          <line x1="12" x2="12.01" y1="8" y2="8" />
        </svg>
        ShiroScout
      </CardTitle>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg fill="none" height="24" stroke={ss.accentBlue} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="24">
            <title>ShiroScout</title>
            <rect height="14" rx="2" width="20" x="2" y="3" />
            <path d="M8 21h8M12 17v4" />
            <path d="M9 8l2 2-2 2M13 10h3" />
          </svg>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary }}>ShiroScout</div>
            <div style={{ fontSize: 11, color: ss.textMuted }}>PC Desktop Support Tool</div>
          </div>
        </div>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 12,
          marginTop: 10,
          padding: "12px 0",
          borderTop: `1px solid ${ss.borderSubtle}`,
        }}
      >
        {[
          { label: "Version", value: "0.1.0-dev" },
          { label: "Framework", value: "Tauri + React + Vite" },
          { label: "Repo", value: "github.com/myitscloud/shiroscout" },
        ].map(({ label, value }) => (
          <div key={label}>
            <div
              style={{
                fontSize: 9,
                color: ss.textMuted,
                textTransform: "uppercase",
                letterSpacing: ".06em",
                marginBottom: 4,
              }}
            >
              {label}
            </div>
            <div style={{ fontFamily: ss.fontMono, fontSize: 10, color: ss.textSecondary }}>
              {value}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Main Settings component with tab navigation ─────────────

export default function Settings() {
  const { addLog } = useEnvironment();
  const [activeTab, setActiveTab] = useState("general");

  // Detection settings state
  const [autoDetect, setAutoDetect] = useState(true);
  const [recheckOnChange, setRecheckOnChange] = useState(true);
  const [pingInterval, setPingInterval] = useState(30);
  const [latencyThreshold, setLatencyThreshold] = useState(100);
  const [labSimulationMode, setLabSimulationMode] = useState(false);
  const [detSaved, setDetSaved] = useState(false);
  const [detErrored, setDetErrored] = useState(false);
  const [detSaving, setDetSaving] = useState(false);
  const { flashSaved: flashDetSaved, flashError: flashDetError } = useSaveTimer(setDetSaved, setDetErrored);

  // Integration settings state
  const [smtpServer, setSmtpServer] = useState("smtp.corp.local");
  const [smtpFrom, setSmtpFrom] = useState("helpdesk@corp.local");
  const [snowInstance, setSnowInstance] = useState("corp.service-now.com");
  const [intSaved, setIntSaved] = useState(false);
  const [intErrored, setIntErrored] = useState(false);
  const [intSaving, setIntSaving] = useState(false);
  const { flashSaved: flashIntSaved, flashError: flashIntError } = useSaveTimer(setIntSaved, setIntErrored);

  // Security settings state
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState(15);
  const [secSaved, setSecSaved] = useState(false);
  const [secErrored, setSecErrored] = useState(false);
  const [secSaving, setSecSaving] = useState(false);
  const { flashSaved: flashSecSaved, flashError: flashSecError } = useSaveTimer(setSecSaved, setSecErrored);

  // Load config on mount
  useEffect(() => {
    loadConfig()
      .then((cfg) => {
        if (cfg.autoDetect !== undefined) setAutoDetect(cfg.autoDetect);
        if (cfg.recheckOnChange !== undefined) setRecheckOnChange(cfg.recheckOnChange);
        if (cfg.pingInterval !== undefined) setPingInterval(cfg.pingInterval);
        if (cfg.latencyThreshold !== undefined) setLatencyThreshold(cfg.latencyThreshold);
        if (cfg.labSimulationMode !== undefined) setLabSimulationMode(cfg.labSimulationMode);
        if (cfg.smtpServer) setSmtpServer(cfg.smtpServer);
        if (cfg.smtpFrom) setSmtpFrom(cfg.smtpFrom);
        if (cfg.snowInstance) setSnowInstance(cfg.snowInstance);
        if (cfg.idleTimeoutMinutes !== undefined) setIdleTimeoutMinutes(cfg.idleTimeoutMinutes);
      })
      .catch((err) => addLog("log-err", `[ERR] Failed to load config: ${String(err)}`));
  }, [addLog]);

  async function saveDetSection() {
    setDetSaving(true);
    try {
      await saveConfig({ autoDetect, recheckOnChange, pingInterval, latencyThreshold, labSimulationMode });
      flashDetSaved();
      addLog("log-ok", "[SETTINGS] Detection settings saved");
    } catch (err) {
      flashDetError();
      addLog("log-err", `[ERR] Save detection settings: ${String(err)}`);
    } finally {
      setDetSaving(false);
    }
  }

  async function saveIntSection() {
    setIntSaving(true);
    try {
      await saveConfig({ smtpServer, smtpFrom, snowInstance });
      flashIntSaved();
      addLog("log-ok", "[SETTINGS] Integration settings saved");
    } catch (err) {
      flashIntError();
      addLog("log-err", `[ERR] Save integration settings: ${String(err)}`);
    } finally {
      setIntSaving(false);
    }
  }

  async function saveSecSection(pin: string) {
    setSecSaving(true);
    try {
      if (pin && pin.length >= 4) {
        await idleSetPin(pin);
      }
      await saveConfig({ idleTimeoutMinutes });
      flashSecSaved();
      addLog("log-ok", "[SETTINGS] Security settings saved");
    } catch (err) {
      flashSecError();
      addLog("log-err", `[ERR] Save security settings: ${String(err)}`);
    } finally {
      setSecSaving(false);
    }
  }

  const TAB_COLOR = ss.accentBlue;

  return (
    <div
      style={{
        fontFamily: ss.fontUI,
        color: ss.textPrimary,
        display: "flex",
        flexDirection: "column",
        height: "100%",
      }}
    >
      {/* Header */}
      <div style={{ marginBottom: 14, flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
          <svg fill="none" height="18" stroke={TAB_COLOR} strokeWidth="2" viewBox="0 0 24 24" width="18">
            <title>Settings</title>
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
          </svg>
          Settings
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Configure AI provider, detection behavior, display, and integrations
        </div>
      </div>

      {/* Tab navigation bar */}
      <div
        style={{
          display: "flex",
          gap: 2,
          marginBottom: 14,
          borderBottom: `1px solid ${ss.border}`,
          paddingBottom: 0,
          flexShrink: 0,
          overflowX: "auto",
        }}
        role="tablist"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              role="tab"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 14px",
                background: "transparent",
                border: "none",
                borderBottom: isActive ? `2px solid ${TAB_COLOR}` : `2px solid transparent`,
                color: isActive ? ss.textPrimary : ss.textSecondary,
                cursor: "pointer",
                fontSize: 11,
                fontWeight: isActive ? 600 : 400,
                fontFamily: ss.fontUI,
                transition: "all .15s ease",
                whiteSpace: "nowrap",
                outline: "none",
                marginBottom: -1,
              }}
              tabIndex={isActive ? 0 : -1}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab content area (scrollable) */}
      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
        {/* ═══ GENERAL ═══ */}
        {activeTab === "general" && (
          <GeneralTab
            autoDetect={autoDetect}
            detErrored={detErrored}
            detSaved={detSaved}
            detSaving={detSaving}
            labSimulationMode={labSimulationMode}
            latencyThreshold={latencyThreshold}
            pingInterval={pingInterval}
            recheckOnChange={recheckOnChange}
            saveDetSection={saveDetSection}
            setAutoDetect={setAutoDetect}
            setLabSimulationMode={setLabSimulationMode}
            setLatencyThreshold={setLatencyThreshold}
            setPingInterval={setPingInterval}
            setRecheckOnChange={setRecheckOnChange}
          />
        )}

        {/* ═══ AI PROVIDERS ═══ */}
        {activeTab === "ai" && (
          <div style={{ marginBottom: 14 }}>
            <LlmProvidersPanel />
          </div>
        )}

        {/* ═══ SECURITY ═══ */}
        {activeTab === "security" && (
          <SecurityTab
            idleTimeoutMinutes={idleTimeoutMinutes}
            setIdleTimeoutMinutes={setIdleTimeoutMinutes}
            secErrored={secErrored}
            secSaved={secSaved}
            secSaving={secSaving}
            saveSecSection={saveSecSection}
          />
        )}

        {/* ═══ INTEGRATIONS ═══ */}
        {activeTab === "integrations" && (
          <IntegrationsTab
            intErrored={intErrored}
            intSaved={intSaved}
            intSaving={intSaving}
            saveIntSection={saveIntSection}
            smtpFrom={smtpFrom}
            smtpServer={smtpServer}
            snowInstance={snowInstance}
            setSmtpFrom={setSmtpFrom}
            setSmtpServer={setSmtpServer}
            setSnowInstance={setSnowInstance}
          />
        )}

        {/* ═══ SHORTCUTS ═══ */}
        {activeTab === "shortcuts" && <ShortcutsTab />}

        {/* ═══ THEME ═══ */}
        {activeTab === "theme" && <ThemeTab />}

        {/* ═══ ABOUT ═══ */}
        {activeTab === "about" && <AboutTab />}
      </div>
    </div>
  );
}