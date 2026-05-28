import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  type AppConfig,
  loadConfig,
  saveApiKey,
  saveConfig,
} from "@/lib/tauri-commands";

// ─── Local sub-components ─────────────────────────────────────

function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        background: ss.bgSurface,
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

function CardTitle({
  children,
  color,
}: {
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: color ?? ss.textSecondary,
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

function Select({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  return (
    <select
      onChange={(e) => onChange(e.target.value)}
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        padding: "5px 10px",
        color: ss.textPrimary,
        fontSize: 11,
        fontFamily: ss.fontUI,
        cursor: "pointer",
        outline: "none",
      }}
      value={value}
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
  type = "text",
  wide,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  wide?: boolean;
}) {
  return (
    <input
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

// Extracted to avoid noNestedTernary in SaveBtn
function SaveBtnLabel({
  saved,
  saving,
}: {
  saved: boolean;
  saving: boolean | undefined;
}) {
  if (saved) {
    return (
      <>
        <svg
          fill="none"
          height="11"
          stroke="currentColor"
          strokeWidth="2.5"
          viewBox="0 0 24 24"
          width="11"
        >
          <title>Saved</title>
          <polyline points="20 6 9 17 4 12" />
        </svg>
        Saved!
      </>
    );
  }
  if (saving) {
    return <>Saving…</>;
  }
  return <>Save Settings</>;
}

function SaveBtn({
  onClick,
  saved,
  saving,
}: {
  onClick: () => void;
  saved: boolean;
  saving?: boolean;
}) {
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
        background: saved ? ss.badgeOkBg : ss.accentBlueBg,
        border: `1px solid ${saved ? "rgba(63,185,80,.35)" : ss.accentBlueBorder}`,
        color: saved ? ss.badgeOk : ss.accentBlue,
        fontSize: 11,
        cursor: saving ? "wait" : "pointer",
        fontFamily: ss.fontUI,
        transition: "all .2s",
      }}
      type="button"
    >
      <SaveBtnLabel saved={saved} saving={saving} />
    </button>
  );
}

// ─── Helper: manage a per-section save timer ──────────────────
function useSaveTimer(setterFn: (v: boolean) => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    },
    []
  );

  function flashSaved() {
    setterFn(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setterFn(false), 2500);
  }

  return flashSaved;
}

// ─── SMTP provider presets ────────────────────────────────────
const SMTP_PRESETS = {
  gmail: { server: "smtp.gmail.com", port: 587, useTls: false },
  outlook: { server: "smtp-mail.outlook.com", port: 587, useTls: false },
  office365: { server: "smtp.office365.com", port: 587, useTls: false },
  custom: { server: "", port: 587, useTls: false },
} as const;

type SmtpProvider = keyof typeof SMTP_PRESETS;

const SMTP_PRESET_LABELS: Record<SmtpProvider, string> = {
  gmail: "Gmail",
  outlook: "Outlook.com",
  office365: "Office 365",
  custom: "Custom",
};

const SMTP_HELP_TEXT: Partial<Record<SmtpProvider, string>> = {
  gmail:
    "Gmail requires an App Password. Go to Google Account → Security → 2-Step Verification → App Passwords to generate one.",
  outlook:
    "Use your full Microsoft account email and password. For work accounts, contact your IT admin.",
  office365: "Use your full Microsoft 365 email address and password.",
};

function ProviderBtn({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "5px 12px",
        fontSize: 11,
        fontFamily: ss.fontUI,
        cursor: "pointer",
        border: `1px solid ${active ? ss.accentBlueBorder : ss.border}`,
        borderRadius: 5,
        background: active ? ss.accentBlueBg : ss.bgRaised,
        color: active ? ss.accentBlue : ss.textSecondary,
        fontWeight: active ? 600 : 400,
        transition: "all .15s",
      }}
      type="button"
    >
      {label}
    </button>
  );
}

// ─── Config hydration (extracted to keep useEffect complexity low) ─
interface ConfigSetters {
  setAiModel: (v: string) => void;
  setAiProvider: (v: string) => void;
  setAutoAnalyze: (v: boolean) => void;
  setAutoDetect: (v: boolean) => void;
  setLatencyThreshold: (v: number) => void;
  setPingInterval: (v: number) => void;
  setRecheckOnChange: (v: boolean) => void;
  setSmtpFrom: (v: string) => void;
  setSmtpPassword: (v: string) => void;
  setSmtpPort: (v: number) => void;
  setSmtpProvider: (v: SmtpProvider) => void;
  setSmtpServer: (v: string) => void;
  setSmtpToAddr: (v: string) => void;
  setSmtpUsername: (v: string) => void;
  setSmtpUseTls: (v: boolean) => void;
  setSnowInstance: (v: string) => void;
  setTextMuted: (v: string) => void;
  setTextPrimary: (v: string) => void;
  setTextSecondary: (v: string) => void;
}

function applyConfig(cfg: AppConfig, s: ConfigSetters) {
  if (cfg.aiProvider) {
    s.setAiProvider(cfg.aiProvider);
  }
  if (cfg.aiModel) {
    s.setAiModel(cfg.aiModel);
  }
  if (cfg.autoAnalyze !== undefined) {
    s.setAutoAnalyze(cfg.autoAnalyze);
  }
  if (cfg.autoDetect !== undefined) {
    s.setAutoDetect(cfg.autoDetect);
  }
  if (cfg.recheckOnChange !== undefined) {
    s.setRecheckOnChange(cfg.recheckOnChange);
  }
  if (cfg.pingInterval !== undefined) {
    s.setPingInterval(cfg.pingInterval);
  }
  if (cfg.latencyThreshold !== undefined) {
    s.setLatencyThreshold(cfg.latencyThreshold);
  }
  if (cfg.textPrimary) {
    s.setTextPrimary(cfg.textPrimary);
  }
  if (cfg.textSecondary) {
    s.setTextSecondary(cfg.textSecondary);
  }
  if (cfg.textMuted) {
    s.setTextMuted(cfg.textMuted);
  }
  if (cfg.smtpServer) {
    s.setSmtpServer(cfg.smtpServer);
  }
  if (cfg.smtpFrom) {
    s.setSmtpFrom(cfg.smtpFrom);
  }
  if (cfg.smtpProvider) {
    s.setSmtpProvider(cfg.smtpProvider as SmtpProvider);
  }
  if (cfg.smtpPort !== undefined) {
    s.setSmtpPort(cfg.smtpPort);
  }
  if (cfg.smtpUseTls !== undefined) {
    s.setSmtpUseTls(cfg.smtpUseTls);
  }
  if (cfg.smtpUsername) {
    s.setSmtpUsername(cfg.smtpUsername);
  }
  if (cfg.smtpPassword) {
    s.setSmtpPassword(cfg.smtpPassword);
  }
  if (cfg.smtpToAddr) {
    s.setSmtpToAddr(cfg.smtpToAddr);
  }
  if (cfg.snowInstance) {
    s.setSnowInstance(cfg.snowInstance);
  }
}

// ─── Main component ───────────────────────────────────────────

export default function Settings() {
  const { addLog } = useEnvironment();

  // AI Settings
  const [aiProvider, setAiProvider] = useState("Anthropic Claude");
  const [aiModel, setAiModel] = useState("claude-sonnet-4-5-20251022");
  const [aiApiKey, setAiApiKey] = useState("sk-ant-••••••••••••4a2f");
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [aiSaved, setAiSaved] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const flashAiSaved = useSaveTimer(setAiSaved);

  // Detection Settings
  const [autoDetect, setAutoDetect] = useState(true);
  const [recheckOnChange, setRecheckOnChange] = useState(true);
  const [pingInterval, setPingInterval] = useState(30);
  const [latencyThreshold, setLatencyThreshold] = useState(100);
  const [detSaved, setDetSaved] = useState(false);
  const [detSaving, setDetSaving] = useState(false);
  const flashDetSaved = useSaveTimer(setDetSaved);

  // Display Settings
  const [textPrimary, setTextPrimary] = useState("#e5e5e6");
  const [textSecondary, setTextSecondary] = useState("#cacaca");
  const [textMuted, setTextMuted] = useState("#888888");
  const [dispSaved, setDispSaved] = useState(false);
  const [dispSaving, setDispSaving] = useState(false);
  const flashDispSaved = useSaveTimer(setDispSaved);

  // Integrations — base
  const [snowInstance, setSnowInstance] = useState("corp.service-now.com");
  const [intSaved, setIntSaved] = useState(false);
  const [intSaving, setIntSaving] = useState(false);
  const flashIntSaved = useSaveTimer(setIntSaved);

  // SMTP state
  const [smtpProvider, setSmtpProvider] = useState<SmtpProvider>("custom");
  const [smtpServer, setSmtpServer] = useState("smtp.corp.local");
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpUseTls, setSmtpUseTls] = useState(false);
  const [smtpUsername, setSmtpUsername] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [smtpFrom, setSmtpFrom] = useState("helpdesk@corp.local");
  const [smtpToAddr, setSmtpToAddr] = useState("");
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);

  // Apply a provider preset (keeps server editable when "custom")
  const applyPreset = (preset: SmtpProvider) => {
    const p = SMTP_PRESETS[preset];
    setSmtpProvider(preset);
    if (preset !== "custom") {
      setSmtpServer(p.server);
      setSmtpPort(p.port);
      setSmtpUseTls(p.useTls);
    }
  };

  // Load persisted config on mount
  useEffect(() => {
    loadConfig()
      .then((cfg) =>
        applyConfig(cfg, {
          setAiProvider,
          setAiModel,
          setAutoAnalyze,
          setAutoDetect,
          setRecheckOnChange,
          setPingInterval,
          setLatencyThreshold,
          setTextPrimary,
          setTextSecondary,
          setTextMuted,
          setSmtpServer,
          setSmtpFrom,
          setSmtpProvider,
          setSmtpPort,
          setSmtpUseTls,
          setSmtpUsername,
          setSmtpPassword,
          setSmtpToAddr,
          setSnowInstance,
        })
      )
      .catch((err) =>
        addLog("log-err", `[ERR] Failed to load config: ${String(err)}`)
      );
  }, [addLog]);

  async function saveAiSection() {
    setAiSaving(true);
    try {
      await saveConfig({ aiProvider, aiModel, autoAnalyze });
      if (aiApiKey && !aiApiKey.includes("•")) {
        await saveApiKey("ai-provider", aiApiKey);
      }
      flashAiSaved();
      addLog("log-ok", "[SETTINGS] AI settings saved");
    } catch (err) {
      addLog("log-err", `[ERR] Save AI settings: ${String(err)}`);
    } finally {
      setAiSaving(false);
    }
  }

  async function saveDetSection() {
    setDetSaving(true);
    try {
      await saveConfig({
        autoDetect,
        recheckOnChange,
        pingInterval,
        latencyThreshold,
      });
      flashDetSaved();
      addLog("log-ok", "[SETTINGS] Detection settings saved");
    } catch (err) {
      addLog("log-err", `[ERR] Save detection settings: ${String(err)}`);
    } finally {
      setDetSaving(false);
    }
  }

  async function saveDispSection() {
    setDispSaving(true);
    try {
      await saveConfig({ textPrimary, textSecondary, textMuted });
      flashDispSaved();
      addLog("log-ok", "[SETTINGS] Display settings saved");
    } catch (err) {
      addLog("log-err", `[ERR] Save display settings: ${String(err)}`);
    } finally {
      setDispSaving(false);
    }
  }

  async function saveIntSection() {
    setIntSaving(true);
    try {
      await saveConfig({
        smtpServer,
        smtpFrom,
        smtpPort,
        smtpUsername,
        smtpPassword,
        smtpUseTls,
        smtpProvider,
        smtpToAddr,
        snowInstance,
      });
      flashIntSaved();
      addLog("log-ok", "[SETTINGS] Integration settings saved");
    } catch (err) {
      addLog("log-err", `[ERR] Save integration settings: ${String(err)}`);
    } finally {
      setIntSaving(false);
    }
  }

  async function handleTestSmtp() {
    setSmtpTesting(true);
    setSmtpTestResult(null);
    try {
      await invoke("test_smtp_connection", {
        server: smtpServer,
        port: smtpPort,
        fromAddr: smtpFrom,
        toAddr: smtpToAddr || smtpUsername,
        username: smtpUsername,
        password: smtpPassword,
        useTls: smtpUseTls,
      });
      setSmtpTestResult({
        ok: true,
        msg: `Test email sent to ${smtpToAddr || smtpUsername}`,
      });
      addLog(
        "log-ok",
        `[SMTP] Test email sent to ${smtpToAddr || smtpUsername}`
      );
    } catch (e) {
      const msg = String(e);
      setSmtpTestResult({ ok: false, msg });
      addLog("log-err", `[SMTP] Test failed: ${msg}`);
    } finally {
      setSmtpTesting(false);
    }
  }

  const helpText =
    smtpProvider === "custom" ? undefined : SMTP_HELP_TEXT[smtpProvider];

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      {/* Header */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          <svg
            fill="none"
            height="18"
            stroke={ss.accentBlue}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="18"
          >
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

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        {/* AI / LLM Provider */}
        <Card>
          <CardTitle color={ss.badgePurple}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <title>AI</title>
              <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
            </svg>
            AI / LLM Provider
          </CardTitle>

          <SettingRow
            description="LLM provider for AI diagnostics"
            label="Provider"
          >
            <Select
              onChange={setAiProvider}
              options={[
                "Anthropic Claude",
                "OpenAI",
                "Local (Ollama)",
                "Azure OpenAI",
              ]}
              value={aiProvider}
            />
          </SettingRow>
          <SettingRow description="Model to use for log analysis" label="Model">
            <Select
              onChange={setAiModel}
              options={[
                "claude-sonnet-4-5-20251022",
                "claude-opus-4-5",
                "claude-haiku-4-5",
                "gpt-4o",
                "gpt-4-turbo",
              ]}
              value={aiModel}
            />
          </SettingRow>
          <SettingRow description="Your provider API key" label="API Key">
            <TextInput
              onChange={setAiApiKey}
              placeholder="sk-ant-…"
              type="password"
              value={aiApiKey}
            />
          </SettingRow>
          <SettingRow
            description="Run AI scan when connecting to a PC"
            label="Auto-analyze on connect"
          >
            <Toggle onChange={setAutoAnalyze} value={autoAnalyze} />
          </SettingRow>

          <SaveBtn onClick={saveAiSection} saved={aiSaved} saving={aiSaving} />
        </Card>

        {/* Detection Settings */}
        <Card>
          <CardTitle color={ss.accentBlue}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <title>Detection</title>
              <circle cx="12" cy="12" r="3" />
              <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
            </svg>
            Detection Settings
          </CardTitle>

          <SettingRow
            description="Run environment detection when app starts"
            label="Auto-detect on launch"
          >
            <Toggle onChange={setAutoDetect} value={autoDetect} />
          </SettingRow>
          <SettingRow
            description="Auto re-detect when a new PC name is entered"
            label="Re-check on PC name change"
          >
            <Toggle onChange={setRecheckOnChange} value={recheckOnChange} />
          </SettingRow>
          <SettingRow
            description="How often to check if the PC is online"
            label="Heartbeat ping interval (sec)"
          >
            <NumberInput
              max={300}
              min={10}
              onChange={setPingInterval}
              value={pingInterval}
            />
          </SettingRow>
          <SettingRow
            description="Ping above this value turns LED yellow"
            label="Yellow LED latency threshold (ms)"
          >
            <NumberInput
              max={1000}
              min={10}
              onChange={setLatencyThreshold}
              value={latencyThreshold}
            />
          </SettingRow>

          <SaveBtn
            onClick={saveDetSection}
            saved={detSaved}
            saving={detSaving}
          />
        </Card>

        {/* Display / Theme */}
        <Card>
          <CardTitle color={ss.ledYellow}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <title>Display</title>
              <circle cx="12" cy="12" r="5" />
              <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
            </svg>
            Display / Theme
          </CardTitle>

          <SettingRow
            description="Main content text color"
            label="Primary text color"
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 4,
                  background: textPrimary,
                  border: `1px solid ${ss.border}`,
                  flexShrink: 0,
                }}
              />
              <TextInput
                onChange={setTextPrimary}
                placeholder="#e5e5e6"
                value={textPrimary}
              />
            </div>
          </SettingRow>
          <SettingRow
            description="Labels and metadata"
            label="Secondary text color"
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 4,
                  background: textSecondary,
                  border: `1px solid ${ss.border}`,
                  flexShrink: 0,
                }}
              />
              <TextInput
                onChange={setTextSecondary}
                placeholder="#cacaca"
                value={textSecondary}
              />
            </div>
          </SettingRow>
          <SettingRow
            description="Timestamps and hints"
            label="Muted text color"
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 4,
                  background: textMuted,
                  border: `1px solid ${ss.border}`,
                  flexShrink: 0,
                }}
              />
              <TextInput
                onChange={setTextMuted}
                placeholder="#888888"
                value={textMuted}
              />
            </div>
          </SettingRow>

          <div
            style={{
              marginTop: 10,
              padding: "8px 10px",
              background: ss.bgRaised,
              borderRadius: 6,
              fontSize: 11,
              color: ss.textMuted,
            }}
          >
            Color changes take effect after updating{" "}
            <span style={{ fontFamily: ss.fontMono, color: ss.accentBlue }}>
              src/features/shell/theme.ts
            </span>
          </div>

          <SaveBtn
            onClick={saveDispSection}
            saved={dispSaved}
            saving={dispSaving}
          />
        </Card>

        {/* Integrations — SMTP + ServiceNow */}
        <Card>
          <CardTitle color={ss.badgeOk}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <title>Integrations</title>
              <circle cx="18" cy="18" r="3" />
              <circle cx="6" cy="6" r="3" />
              <path d="M13 6h3a2 2 0 012 2v7" />
              <line x1="6" x2="6" y1="9" y2="21" />
            </svg>
            Integrations
          </CardTitle>

          {/* ── SMTP sub-section ──────────────────────────────── */}
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: ss.textMuted,
              textTransform: "uppercase",
              letterSpacing: ".07em",
              marginBottom: 8,
            }}
          >
            Email / SMTP
          </div>

          {/* Provider preset selector */}
          <div style={{ marginBottom: 12 }}>
            <div
              style={{
                fontSize: 11,
                color: ss.textSecondary,
                marginBottom: 6,
              }}
            >
              Provider
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(Object.keys(SMTP_PRESETS) as SmtpProvider[]).map((key) => (
                <ProviderBtn
                  active={smtpProvider === key}
                  key={key}
                  label={SMTP_PRESET_LABELS[key]}
                  onClick={() => applyPreset(key)}
                />
              ))}
            </div>
          </div>

          {/* Provider help text */}
          {helpText && (
            <div
              style={{
                marginBottom: 10,
                padding: "8px 10px",
                background: ss.accentBlueBg,
                border: `1px solid ${ss.accentBlueBorder}`,
                borderRadius: 6,
                fontSize: 11,
                color: ss.accentBlue,
                lineHeight: 1.55,
                userSelect: "text",
              }}
            >
              {helpText}
            </div>
          )}

          <SettingRow
            description="Outbound mail server hostname"
            label="SMTP Server"
          >
            <TextInput
              onChange={setSmtpServer}
              placeholder="smtp.corp.local"
              value={smtpServer}
              wide
            />
          </SettingRow>

          <SettingRow description="587 = STARTTLS, 465 = SSL/TLS" label="Port">
            <NumberInput
              max={65_535}
              min={1}
              onChange={setSmtpPort}
              value={smtpPort}
            />
          </SettingRow>

          <SettingRow
            description="STARTTLS upgrades plain to encrypted. SSL/TLS connects encrypted from the start."
            label="Security"
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  fontSize: 11,
                  color: smtpUseTls ? ss.textMuted : ss.accentBlue,
                  fontWeight: smtpUseTls ? 400 : 600,
                  transition: "color .15s",
                }}
              >
                STARTTLS
              </span>
              <Toggle
                onChange={(v) => {
                  setSmtpUseTls(v);
                  setSmtpPort(v ? 465 : 587);
                }}
                value={smtpUseTls}
              />
              <span
                style={{
                  fontSize: 11,
                  color: smtpUseTls ? ss.accentBlue : ss.textMuted,
                  fontWeight: smtpUseTls ? 600 : 400,
                  transition: "color .15s",
                }}
              >
                SSL/TLS
              </span>
            </div>
          </SettingRow>

          <SettingRow
            description="Email address used to authenticate with the SMTP server"
            label="Username"
          >
            <TextInput
              onChange={setSmtpUsername}
              placeholder="user@example.com"
              value={smtpUsername}
              wide
            />
          </SettingRow>

          <SettingRow
            description="SMTP authentication password or App Password"
            label="Password"
          >
            <TextInput
              onChange={setSmtpPassword}
              placeholder="password"
              type="password"
              value={smtpPassword}
              wide
            />
          </SettingRow>

          <SettingRow
            description="Envelope sender — usually matches your username"
            label="From Address"
          >
            <TextInput
              onChange={setSmtpFrom}
              placeholder="helpdesk@corp.local"
              value={smtpFrom}
              wide
            />
          </SettingRow>

          <SettingRow
            description="Address to send test email to"
            label="Test Recipient"
          >
            <TextInput
              onChange={setSmtpToAddr}
              placeholder="you@example.com"
              value={smtpToAddr}
              wide
            />
          </SettingRow>

          {/* Test-send result alert */}
          {smtpTestResult && (
            <div
              style={{
                marginTop: 10,
                padding: "8px 10px",
                borderRadius: 6,
                fontSize: 11,
                lineHeight: 1.55,
                userSelect: "text",
                background: smtpTestResult.ok ? ss.badgeOkBg : ss.badgeErrBg,
                border: `1px solid ${smtpTestResult.ok ? "rgba(63,185,80,.35)" : "rgba(248,81,73,.35)"}`,
                color: smtpTestResult.ok ? ss.badgeOk : ss.badgeErr,
              }}
            >
              {smtpTestResult.ok ? (
                <span>
                  <svg
                    fill="none"
                    height="11"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    style={{
                      verticalAlign: "middle",
                      marginRight: 5,
                      marginTop: -2,
                    }}
                    viewBox="0 0 24 24"
                    width="11"
                  >
                    <title>OK</title>
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  {smtpTestResult.msg}
                </span>
              ) : (
                <span>
                  <svg
                    fill="none"
                    height="11"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    style={{
                      verticalAlign: "middle",
                      marginRight: 5,
                      marginTop: -2,
                    }}
                    viewBox="0 0 24 24"
                    width="11"
                  >
                    <title>Error</title>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" x2="12" y1="8" y2="12" />
                    <line x1="12" x2="12.01" y1="16" y2="16" />
                  </svg>
                  {smtpTestResult.msg}
                </span>
              )}
            </div>
          )}

          {/* Send test email button */}
          <div style={{ marginTop: 10 }}>
            <button
              disabled={smtpTesting}
              onClick={handleTestSmtp}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 14px",
                borderRadius: 6,
                background: smtpTesting ? ss.bgActive : ss.bgRaised,
                border: `1px solid ${ss.border}`,
                color: smtpTesting ? ss.textMuted : ss.textSecondary,
                fontSize: 11,
                fontFamily: ss.fontUI,
                cursor: smtpTesting ? "wait" : "pointer",
                transition: "all .15s",
              }}
              type="button"
            >
              {smtpTesting ? (
                <>
                  <svg
                    fill="none"
                    height="11"
                    stroke="currentColor"
                    strokeWidth="2"
                    style={{ animation: "spin 1s linear infinite" }}
                    viewBox="0 0 24 24"
                    width="11"
                  >
                    <title>Sending</title>
                    <path d="M21 12a9 9 0 11-6.22-8.56" />
                  </svg>
                  Sending…
                </>
              ) : (
                <>
                  <svg
                    fill="none"
                    height="11"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="11"
                  >
                    <title>Send</title>
                    <line x1="22" x2="11" y1="2" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                  Send Test Email
                </>
              )}
            </button>
          </div>

          {/* ── ServiceNow sub-section ────────────────────────── */}
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: ss.textMuted,
              textTransform: "uppercase",
              letterSpacing: ".07em",
              marginTop: 18,
              marginBottom: 8,
              paddingTop: 14,
              borderTop: `1px solid ${ss.border}`,
            }}
          >
            ServiceNow
          </div>

          <SettingRow
            description="Your ServiceNow instance URL"
            label="ServiceNow Instance"
          >
            <TextInput
              onChange={setSnowInstance}
              placeholder="corp.service-now.com"
              value={snowInstance}
              wide
            />
          </SettingRow>

          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 11, color: ss.textMuted, marginBottom: 8 }}>
              Additional integrations (Jira, Zendesk, Slack/Teams) can be
              configured on the Integrations page.
            </div>
            <SaveBtn
              onClick={saveIntSection}
              saved={intSaved}
              saving={intSaving}
            />
          </div>
        </Card>
      </div>

      {/* spin keyframe injected inline */}
      <style>{"@keyframes spin { to { transform: rotate(360deg); } }"}</style>

      {/* App info footer */}
      <div
        style={{
          marginTop: 14,
          padding: "10px 14px",
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg
            fill="none"
            height="16"
            stroke={ss.accentBlue}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="16"
          >
            <title>ShiroScout</title>
            <rect height="14" rx="2" width="20" x="2" y="3" />
            <path d="M8 21h8M12 17v4" />
            <path d="M9 8l2 2-2 2M13 10h3" />
          </svg>
          <span
            style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary }}
          >
            ShiroScout
          </span>
          <span style={{ fontSize: 11, color: ss.textMuted }}>
            PC Desktop Support Tool
          </span>
        </div>
        <div style={{ display: "flex", gap: 20 }}>
          {[
            { label: "Version", value: "0.1.0-dev" },
            { label: "Framework", value: "Tauri + React + Vite" },
            { label: "Repo", value: "github.com/myitscloud/shiroscout" },
          ].map(({ label, value }) => (
            <div key={label} style={{ textAlign: "right" }}>
              <div
                style={{
                  fontSize: 9,
                  color: ss.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: ".06em",
                }}
              >
                {label}
              </div>
              <div
                style={{
                  fontFamily: ss.fontMono,
                  fontSize: 10,
                  color: ss.textSecondary,
                }}
              >
                {value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
