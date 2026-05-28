import { useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { loadConfig, saveApiKey, saveConfig } from "@/lib/tauri-commands";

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
          <svg
            fill="none"
            height="11"
            stroke="currentColor"
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="11"
          >
            <title>Error</title>
            <line x1="18" x2="6" y1="6" y2="18" />
            <line x1="6" x2="18" y1="6" y2="18" />
          </svg>
          Save Failed
        </>
      )}
      {!errored && saved && (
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
      )}
      {!(errored || saved) && (saving ? "Saving…" : "Save Settings")}
    </button>
  );
}

// ─── Helper: manage a per-section save timer ──────────────────
function useSaveTimer(
  setSaved: (v: boolean) => void,
  setErrored?: (v: boolean) => void
) {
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
    setErrored?.(false);
    setSaved(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setSaved(false), 2500);
  }

  function flashError() {
    setSaved(false);
    setErrored?.(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setErrored?.(false), 4000);
  }

  return { flashSaved, flashError };
}

export default function Settings() {
  const { addLog } = useEnvironment();

  // AI Settings
  const [aiProvider, setAiProvider] = useState("Anthropic Claude");
  const [aiModel, setAiModel] = useState("claude-sonnet-4-5-20251022");
  const [aiApiKey, setAiApiKey] = useState("sk-ant-••••••••••••4a2f");
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [aiSaved, setAiSaved] = useState(false);
  const [aiErrored, setAiErrored] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const { flashSaved: flashAiSaved, flashError: flashAiError } = useSaveTimer(
    setAiSaved,
    setAiErrored
  );

  // Detection Settings
  const [autoDetect, setAutoDetect] = useState(true);
  const [recheckOnChange, setRecheckOnChange] = useState(true);
  const [pingInterval, setPingInterval] = useState(30);
  const [latencyThreshold, setLatencyThreshold] = useState(100);
  const [detSaved, setDetSaved] = useState(false);
  const [detErrored, setDetErrored] = useState(false);
  const [detSaving, setDetSaving] = useState(false);
  const { flashSaved: flashDetSaved, flashError: flashDetError } = useSaveTimer(
    setDetSaved,
    setDetErrored
  );

  // Display Settings
  const [textPrimary, setTextPrimary] = useState("#e5e5e6");
  const [textSecondary, setTextSecondary] = useState("#cacaca");
  const [textMuted, setTextMuted] = useState("#888888");
  const [dispSaved, setDispSaved] = useState(false);
  const [dispErrored, setDispErrored] = useState(false);
  const [dispSaving, setDispSaving] = useState(false);
  const { flashSaved: flashDispSaved, flashError: flashDispError } =
    useSaveTimer(setDispSaved, setDispErrored);

  // Integrations
  const [smtpServer, setSmtpServer] = useState("smtp.corp.local");
  const [smtpFrom, setSmtpFrom] = useState("helpdesk@corp.local");
  const [smtpPort, setSmtpPort] = useState<number | undefined>(587);
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [notifyEmail, setNotifyEmail] = useState(false);
  const [snowInstance, setSnowInstance] = useState("corp.service-now.com");
  const [intSaved, setIntSaved] = useState(false);
  const [intErrored, setIntErrored] = useState(false);
  const [intSaving, setIntSaving] = useState(false);
  const { flashSaved: flashIntSaved, flashError: flashIntError } = useSaveTimer(
    setIntSaved,
    setIntErrored
  );

  // Load persisted config on mount so page doesn't show hardcoded defaults
  useEffect(() => {
    loadConfig()
      .then((cfg) => {
        if (cfg.aiProvider) {
          setAiProvider(cfg.aiProvider);
        }
        if (cfg.aiModel) {
          setAiModel(cfg.aiModel);
        }
        if (cfg.autoAnalyze !== undefined) {
          setAutoAnalyze(cfg.autoAnalyze);
        }
        if (cfg.autoDetect !== undefined) {
          setAutoDetect(cfg.autoDetect);
        }
        if (cfg.recheckOnChange !== undefined) {
          setRecheckOnChange(cfg.recheckOnChange);
        }
        if (cfg.pingInterval !== undefined) {
          setPingInterval(cfg.pingInterval);
        }
        if (cfg.latencyThreshold !== undefined) {
          setLatencyThreshold(cfg.latencyThreshold);
        }
        if (cfg.textPrimary) {
          setTextPrimary(cfg.textPrimary);
        }
        if (cfg.textSecondary) {
          setTextSecondary(cfg.textSecondary);
        }
        if (cfg.textMuted) {
          setTextMuted(cfg.textMuted);
        }
        if (cfg.smtpServer) {
          setSmtpServer(cfg.smtpServer);
        }
        if (cfg.smtpFrom) {
          setSmtpFrom(cfg.smtpFrom);
        }
        if (cfg.smtpPort !== undefined) {
          setSmtpPort(cfg.smtpPort);
        }
        if (cfg.smtpUser) {
          setSmtpUser(cfg.smtpUser);
        }
        if (cfg.smtpPass) {
          setSmtpPass(cfg.smtpPass);
        }
        if (cfg.notifyEmail !== undefined) {
          setNotifyEmail(cfg.notifyEmail);
        }
        if (cfg.snowInstance) {
          setSnowInstance(cfg.snowInstance);
        }
      })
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
      flashAiError();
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
      flashDetError();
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
      flashDispError();
      addLog("log-err", `[ERR] Save display settings: ${String(err)}`);
    } finally {
      setDispSaving(false);
    }
  }

  async function saveIntSection() {
    setIntSaving(true);
    try {
      await saveConfig({ smtpServer, smtpFrom, smtpPort, smtpUser, smtpPass, notifyEmail, snowInstance });
      flashIntSaved();
      addLog("log-ok", "[SETTINGS] Integration settings saved");
    } catch (err) {
      flashIntError();
      addLog("log-err", `[ERR] Save integration settings: ${String(err)}`);
    } finally {
      setIntSaving(false);
    }
  }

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
                "OpenRouter",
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
                "deepseek-chat",
                "deepseek-coder",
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

          <SaveBtn
            errored={aiErrored}
            onClick={saveAiSection}
            saved={aiSaved}
            saving={aiSaving}
          />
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
            errored={detErrored}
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
            errored={dispErrored}
            onClick={saveDispSection}
            saved={dispSaved}
            saving={dispSaving}
          />
        </Card>

        {/* Integrations */}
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

          <SettingRow
            description="Server for sending email reports"
            label="SMTP Server"
          >
            <TextInput
              onChange={setSmtpServer}
              placeholder="smtp.corp.local"
              value={smtpServer}
              wide
            />
          </SettingRow>
          <SettingRow description="Sender email address" label="From Address">
            <TextInput
              onChange={setSmtpFrom}
              placeholder="helpdesk@corp.local"
              value={smtpFrom}
              wide
            />
          </SettingRow>
          <SettingRow description="SMTP port (e.g. 587, 465)" label="SMTP Port">
            <NumberInput
              max={65535}
              min={1}
              onChange={(v) => setSmtpPort(v)}
              value={smtpPort ?? 587}
            />
          </SettingRow>
          <SettingRow
            description="SMTP auth username (leave blank for unauthenticated)"
            label="SMTP Username"
          >
            <TextInput
              onChange={setSmtpUser}
              placeholder="user@corp.local"
              value={smtpUser}
              wide
            />
          </SettingRow>
          <SettingRow
            description="SMTP auth password or app password"
            label="SMTP Password"
          >
            <TextInput
              onChange={setSmtpPass}
              placeholder="••••••••"
              type="password"
              value={smtpPass}
            />
          </SettingRow>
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
              errored={intErrored}
              onClick={saveIntSection}
              saved={intSaved}
              saving={intSaving}
            />
          </div>
        </Card>
      </div>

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
