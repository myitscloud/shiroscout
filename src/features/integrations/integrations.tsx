import { useCallback, useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  deleteSmtpPassword,
  loadConfig,
  saveConfig,
  saveSmtpPassword,
  smtpPasswordExists,
  testSmtpConnection,
  testServicenowConnection,
  testJiraConnection,
  type AppConfig,
  type SmtpEncryption,
} from "@/lib/tauri-commands";

import { friendlySmtpError } from "@/lib/smtp-errors";

// ─── Types ────────────────────────────────────────────────────
type IntegrationId =
  | "smtp"
  | "servicenow"
  | "jira"
  | "zendesk"
  | "slack"
  | "teams"
  | "llm";
type IntegrationState = "connected" | "disconnected" | "testing" | "error";

interface IntegrationConfig {
  description: string;
  fields: ConfigField[];
  icon: string;
  id: IntegrationId;
  isWorking: boolean; // fully functional vs stub
  name: string;
  state: IntegrationState;
  values: Record<string, string>;
}

interface ConfigField {
  key: string;
  label: string;
  options?: string[];
  placeholder: string;
  required: boolean;
  type: "text" | "password" | "email" | "number" | "select";
}

// ─── Integration definitions (default values only — overridden by loaded config) ─
const DEFAULT_VALUES: Record<IntegrationId, Record<string, string>> = {
  smtp: {
    host: "smtp.corp.local",
    port: "587",
    from: "helpdesk@corp.local",
    to: "tickets@corp.local",
    tls: "STARTTLS",
  },
  servicenow: {},
  jira: {},
  zendesk: {},
  slack: {},
  teams: {},
  llm: {},
};

const INTEGRATION_DEFS: Omit<IntegrationConfig, "state" | "values" | "isWorking">[] = [
  {
    id: "smtp",
    name: "Email / SMTP",
    description: "Send ticket notifications and log reports via email",
    icon: "📧",
    fields: [
      { key: "host", label: "SMTP Server", type: "text", placeholder: "smtp.corp.local", required: true },
      { key: "port", label: "Port", type: "number", placeholder: "587", required: true },
      { key: "from", label: "From Address", type: "email", placeholder: "helpdesk@corp.local", required: true },
      { key: "to", label: "Default To", type: "email", placeholder: "tickets@corp.local", required: true },
      { key: "user", label: "Username", type: "text", placeholder: "helpdesk@corp.local", required: false },
      { key: "password", label: "Password", type: "password", placeholder: "••••••••", required: false },
      { key: "tls", label: "Encryption", type: "select", placeholder: "", required: true, options: ["None", "STARTTLS", "SSL/TLS"] },
    ],
  },
  {
    id: "servicenow",
    name: "ServiceNow",
    description: "Create and manage incidents in ServiceNow ITSM",
    icon: "🎫",
    fields: [
      { key: "instance", label: "Instance URL", type: "text", placeholder: "corp.service-now.com", required: true },
      { key: "user", label: "Username", type: "text", placeholder: "admin", required: true },
      { key: "password", label: "Password", type: "password", placeholder: "••••••••", required: true },
      { key: "category", label: "Default Category", type: "text", placeholder: "Hardware", required: false },
    ],
  },
  {
    id: "jira",
    name: "Jira Service Management",
    description: "Create tickets in Jira Service Management",
    icon: "🎯",
    fields: [
      { key: "url", label: "Jira URL", type: "text", placeholder: "https://corp.atlassian.net", required: true },
      { key: "email", label: "Email", type: "email", placeholder: "admin@corp.com", required: true },
      { key: "token", label: "API Token", type: "password", placeholder: "••••••••", required: true },
      { key: "project", label: "Project Key", type: "text", placeholder: "IT", required: true },
    ],
  },
  {
    id: "zendesk",
    name: "Zendesk",
    description: "Create support tickets in Zendesk",
    icon: "📋",
    fields: [
      { key: "subdomain", label: "Subdomain", type: "text", placeholder: "corphelp", required: true },
      { key: "email", label: "Email", type: "email", placeholder: "admin@corp.com", required: true },
      { key: "token", label: "API Token", type: "password", placeholder: "••••••••", required: true },
    ],
  },
  {
    id: "slack",
    name: "Slack",
    description: "Send fix notifications to a Slack channel",
    icon: "💬",
    fields: [
      { key: "webhook", label: "Webhook URL", type: "text", placeholder: "https://hooks.slack.com/services/…", required: true },
      { key: "channel", label: "Channel", type: "text", placeholder: "#it-alerts", required: true },
    ],
  },
  {
    id: "teams",
    name: "Microsoft Teams",
    description: "Send alerts to a Teams channel via webhook",
    icon: "🔔",
    fields: [
      { key: "webhook", label: "Webhook URL", type: "text", placeholder: "https://outlook.office.com/webhook/…", required: true },
    ],
  },
  {
    id: "llm",
    name: "AI / LLM Provider",
    description: "Configure the AI provider for diagnostics — see Settings → AI Provider",
    icon: "🤖",
    fields: [],
  },
];

const WORKING_IDS: Set<IntegrationId> = new Set(["smtp", "servicenow", "jira"]);

/**
 * Merge loaded config into a value map for the SMTP integration.
 * Maps Rust AppConfig camelCase keys to integration field keys.
 */
function configToValues(cfg: AppConfig): Record<string, string> {
  const v: Record<string, string> = {};
  if (cfg.smtpServer) v.host = cfg.smtpServer;
  if (cfg.smtpPort !== undefined) v.port = String(cfg.smtpPort);
  if (cfg.smtpFrom) v.from = cfg.smtpFrom;
  if (cfg.smtpToAddr) v.to = cfg.smtpToAddr;
  // Only restore non-empty username (never restore password from config — it's in keyring now)
  if (cfg.smtpUsername) v.user = cfg.smtpUsername;
  if (cfg.smtpUseTls !== undefined) {
    v.tls = cfg.smtpUseTls ? "SSL/TLS" : "STARTTLS";
  }
  // Port hint: if port is 25 or 1025, default to "None" for plaintext relays
  if (cfg.smtpPort && (cfg.smtpPort === 25 || cfg.smtpPort === 1025)) {
    v.tls = "None";
  }
  return v;
}

/**
 * Merge loaded config into a value map for the ServiceNow integration.
 */
function configToSnowValues(cfg: AppConfig): Record<string, string> {
  const v: Record<string, string> = {};
  if (cfg.snowInstance) v.instance = cfg.snowInstance;
  if (cfg.snowUsername) v.user = cfg.snowUsername;
  if (cfg.snowCategory) v.category = cfg.snowCategory;
  return v;
}

/**
 * Merge loaded config into a value map for the Jira integration.
 */
function configToJiraValues(cfg: AppConfig): Record<string, string> {
  const v: Record<string, string> = {};
  if (cfg.jiraUrl) v.url = cfg.jiraUrl;
  if (cfg.jiraEmail) v.email = cfg.jiraEmail;
  if (cfg.jiraProject) v.project = cfg.jiraProject;
  return v;
}

/**
 * Extract SMTP values from a value map into an AppConfig partial.
 * Only sets fields that exist in the values map.
 */
function valuesToSmtpConfig(values: Record<string, string>): AppConfig {
  const cfg: AppConfig = {};
  if (values.host) cfg.smtpServer = values.host;
  if (values.port) cfg.smtpPort = Number(values.port) || undefined;
  if (values.from) cfg.smtpFrom = values.from;
  if (values.to) cfg.smtpToAddr = values.to;
  // Only save non-empty values — prevents empty strings from persisting
  if (values.user) cfg.smtpUsername = values.user;
  // Password is NEVER written to config.json — stored in OS keyring (#99, #123).
  // The `password` field in the form is passed to keyring on test/save instead.
  if (values.tls) {
    // Persist old boolean for backward compat, but "None" → smtpUseTls = false
    cfg.smtpUseTls = values.tls === "SSL/TLS";
  }
  return cfg;
}

/**
 * Extract ServiceNow values from a value map into an AppConfig partial.
 */
function valuesToSnowConfig(values: Record<string, string>): AppConfig {
  const cfg: AppConfig = {};
  if (values.instance) cfg.snowInstance = values.instance;
  if (values.user) cfg.snowUsername = values.user;
  if (values.password) cfg.snowPassword = values.password;
  if (values.category) cfg.snowCategory = values.category;
  return cfg;
}

/**
 * Extract Jira values from a value map into an AppConfig partial.
 */
function valuesToJiraConfig(values: Record<string, string>): AppConfig {
  const cfg: AppConfig = {};
  if (values.url) cfg.jiraUrl = values.url;
  if (values.email) cfg.jiraEmail = values.email;
  if (values.token) cfg.jiraToken = values.token;
  if (values.project) cfg.jiraProject = values.project;
  return cfg;
}


// ─── Status badge ─────────────────────────────────────────────
function StateBadge({ state }: { state: IntegrationState }) {
  const map = {
    connected: { bg: ss.badgeOkBg, color: ss.badgeOk, label: "Connected" },
    disconnected: { bg: ss.bgRaised, color: ss.textMuted, label: "Not Connected" },
    testing: { bg: ss.badgeInfoBg, color: ss.badgeInfo, label: "Testing…" },
    error: { bg: ss.badgeErrBg, color: ss.badgeErr, label: "Error" },
  };
  const { bg, color, label } = map[state];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      <div style={{ width: 5, height: 5, borderRadius: "50%", background: color }} />
      {label}
    </span>
  );
}

// ─── Config Modal ─────────────────────────────────────────────
function ConfigModal({
  integration,
  onClose,
  onSave,
  onTest,
}: {
  integration: IntegrationConfig;
  onClose: () => void;
  onSave: (id: IntegrationId, values: Record<string, string>) => void;
  onTest: (id: IntegrationId) => Promise<boolean>;
}) {
  const [values, setValues] = useState<Record<string, string>>(integration.values);
  const [testing, setTesting] = useState(false);
  const [testOk, setTestOk] = useState<boolean | null>(null);
  const [testErr, setTestErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // SMTP keyring state
  const [keyringHasPassword, setKeyringHasPassword] = useState(false);
  const [keyringLoading, setKeyringLoading] = useState(false);

  const isLlmRedirect = integration.id === "llm";

  // On mount: check if an SMTP password is already stored in the OS keyring
  useEffect(() => {
    if (integration.id !== "smtp") return;
    let cancelled = false;
    setKeyringLoading(true);
    smtpPasswordExists()
      .then((exists) => { if (!cancelled) setKeyringHasPassword(exists); })
      .catch(() => { /* keyring not available, ignore */ })
      .finally(() => { if (!cancelled) setKeyringLoading(false); });
    return () => { cancelled = true; };
  }, [integration.id]);

  async function handleTest() {
    setTesting(true);
    setTestOk(null);
    setTestErr(null);
    try {
      const ok = await onTest(integration.id);
      setTestOk(ok);
      // On successful SMTP test, auto-store the password to the OS keyring
      if (ok && integration.id === "smtp") {
        const pw = values.password?.trim();
        if (pw) {
          try {
            await saveSmtpPassword(pw);
            setKeyringHasPassword(true);
          } catch {
            // Non-fatal — password will still work for this session via test
          }
        }
      }
    } catch (e) {
      setTestOk(false);
      setTestErr(friendlySmtpError(String(e)));
    } finally {
      setTesting(false);
    }
  }

  /** Clear the stored SMTP password from the OS keyring. */
  async function handleClearKeyring() {
    try {
      await deleteSmtpPassword();
      setKeyringHasPassword(false);
    } catch {
      // Ignore — keyring may not be available
    }
  }

  async function handleSave() {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 300));
    onSave(integration.id, values);
    setSaving(false);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 1000);
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.7)",
        backdropFilter: "blur(2px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
      }}
    >
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 10,
          padding: 0,
          width: 520,
          maxHeight: "85vh",
          overflowY: "auto",
          boxShadow: "0 20px 60px rgba(0,0,0,.6)",
        }}
      >
        {/* Modal header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "16px 20px",
            borderBottom: `1px solid ${ss.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ fontSize: 22 }}>{integration.icon}</div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>{integration.name}</div>
              <div style={{ fontSize: 11, color: ss.textMuted }}>{integration.description}</div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: "none", border: "none", color: ss.textMuted, cursor: "pointer", fontSize: 20, lineHeight: 1 }}
          >
            ×
          </button>
        </div>

        {/* Modal body */}
        <div style={{ padding: "16px 20px" }}>
          {isLlmRedirect ? (
            <div
              style={{
                padding: "20px",
                textAlign: "center",
                background: ss.bgRaised,
                borderRadius: 8,
                border: `1px solid ${ss.border}`,
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 10 }}>⚙️</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary, marginBottom: 6 }}>
                AI Provider configured in Settings
              </div>
              <div style={{ fontSize: 12, color: ss.textMuted, lineHeight: 1.6 }}>
                Go to <strong style={{ color: ss.accentBlue }}>Settings → AI / LLM Provider</strong> to configure
                Anthropic, OpenAI, Ollama, and other providers.
              </div>
            </div>
          ) : WORKING_IDS.has(integration.id) ? (
            <>
              {/* Fields */}
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {integration.fields.map((field) => (
                  <div key={field.key}>
                    <div
                      style={{
                        fontSize: 11,
                        color: ss.textSecondary,
                        marginBottom: 5,
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      {field.label}
                      {field.required && <span style={{ color: ss.badgeErr, fontSize: 9 }}>*</span>}
                    </div>
                    {field.type === "select" ? (
                      <select
                        onChange={(e) => setValues((p) => ({ ...p, [field.key]: e.target.value }))}
                        style={{
                          width: "100%",
                          background: ss.bgRaised,
                          border: `1px solid ${ss.border}`,
                          borderRadius: 6,
                          padding: "7px 10px",
                          color: ss.textPrimary,
                          fontSize: 12,
                          fontFamily: ss.fontUI,
                          outline: "none",
                        }}
                        value={values[field.key] ?? ""}
                      >
                        <option value="">Select…</option>
                        {field.options?.map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        onChange={(e) => setValues((p) => ({ ...p, [field.key]: e.target.value }))}
                        placeholder={field.placeholder}
                        style={{
                          width: "100%",
                          background: ss.bgRaised,
                          border: `1px solid ${ss.border}`,
                          borderRadius: 6,
                          padding: "7px 10px",
                          color: ss.textPrimary,
                          fontSize: 12,
                          fontFamily: field.type === "password" ? ss.fontMono : ss.fontUI,
                          outline: "none",
                          boxSizing: "border-box",
                        }}
                        type={field.type}
                        value={values[field.key] ?? ""}
                      />
                    )}
                  </div>
                ))}
              </div>

              {/* SMTP keyring status — only shown for SMTP integration */}
              {integration.id === "smtp" && (
                <div
                  style={{
                    marginTop: 12,
                    padding: "8px 12px",
                    borderRadius: 6,
                    fontSize: 11,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    background: keyringHasPassword ? ss.badgeOkBg : ss.bgRaised,
                    border: `1px solid ${keyringHasPassword ? "rgba(63,185,80,.25)" : ss.border}`,
                    color: keyringHasPassword ? ss.badgeOk : ss.textMuted,
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    {keyringLoading ? (
                      <span style={{ fontSize: 9, color: ss.textMuted }}>Checking keyring…</span>
                    ) : keyringHasPassword ? (
                      <>
                        <svg fill="none" height="10" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="10"><polyline points="20 6 9 17 4 12" /></svg>
                        Password saved to Windows Credential Manager
                      </>
                    ) : (
                      <>
                        <svg fill="none" height="10" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="10"><rect height="14" rx="2" width="14" x="5" y="7" /><path d="M12 12v3" /><path d="M9 7V5a3 3 0 016 0v2" /></svg>
                        No password stored — enter password and test to save securely
                      </>
                    )}
                  </span>
                  {keyringHasPassword && !keyringLoading && (
                    <button
                      onClick={handleClearKeyring}
                      style={{
                        background: "none",
                        border: `1px solid ${ss.border}`,
                        borderRadius: 4,
                        padding: "2px 6px",
                        fontSize: 10,
                        color: ss.textMuted,
                        cursor: "pointer",
                        fontFamily: ss.fontMono,
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              {/* Test result */}
              {testOk !== null && (
                <div
                  style={{
                    marginTop: 12,
                    padding: "8px 12px",
                    background: testOk ? ss.badgeOkBg : ss.badgeErrBg,
                    border: `1px solid ${testOk ? "rgba(63,185,80,.3)" : "rgba(248,81,73,.3)"}`,
                    borderRadius: 6,
                    fontSize: 11,
                    color: testOk ? ss.badgeOk : ss.badgeErr,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  {testOk ? (
                    <span>✓ Connection test successful — {integration.id === "smtp" ? "SMTP server reachable, test email sent" : integration.id === "servicenow" ? "ServiceNow instance reachable, authentication verified" : "Jira instance reachable, authentication verified"}</span>
                  ) : (
                    <>
                      <span>✖ Connection test failed</span>
                      {testErr && <span style={{ fontFamily: ss.fontMono, fontSize: 10, wordBreak: "break-word" }}>{testErr}</span>}
                    </>
                  )}
                </div>
              )}

            </>
          ) : (
            <div
              style={{
                padding: "20px",
                textAlign: "center",
                background: ss.bgRaised,
                borderRadius: 8,
                border: `1px solid ${ss.border}`,
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 10 }}>🔧</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary, marginBottom: 6 }}>Coming Soon</div>
              <div style={{ fontSize: 12, color: ss.textMuted, lineHeight: 1.6 }}>
                {integration.name} integration is planned for a future release. Currently Email/SMTP, ServiceNow,
                and Jira are fully functional for ticket creation.
              </div>

            </div>
          )}
        </div>

        {/* Modal footer */}
        {!isLlmRedirect && WORKING_IDS.has(integration.id) && (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 8,
              padding: "12px 20px",
              borderTop: `1px solid ${ss.border}`,
            }}
          >
            <button
              disabled={testing}
              onClick={handleTest}
              style={{
                padding: "7px 14px",
                borderRadius: 6,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 11,
                cursor: testing ? "wait" : "pointer",
                fontFamily: ss.fontUI,
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              {testing && (
                <svg
                  fill="none"
                  height="11"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  style={{ animation: "ss-spin .8s linear infinite" }}
                  viewBox="0 0 24 24"
                  width="11"
                >
                  <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                  <polyline points="21 3 21 9 15 9" />
                </svg>
              )}
              Test Connection
            </button>
            <button
              onClick={onClose}
              style={{
                padding: "7px 14px",
                borderRadius: 6,
                background: "none",
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 11,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
            >
              Cancel
            </button>
            <button
              disabled={saving}
              onClick={handleSave}
              style={{
                padding: "7px 16px",
                borderRadius: 6,
                background: saved ? ss.badgeOkBg : ss.accentBlueBg,
                border: `1px solid ${saved ? "rgba(63,185,80,.35)" : ss.accentBlueBorder}`,
                color: saved ? ss.badgeOk : ss.accentBlue,
                fontSize: 11,
                cursor: saving ? "wait" : "pointer",
                fontFamily: ss.fontUI,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              {saved ? "✓ Saved!" : saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
        {(isLlmRedirect || !WORKING_IDS.has(integration.id)) && (
          <div style={{ display: "flex", justifyContent: "flex-end", padding: "12px 20px", borderTop: `1px solid ${ss.border}` }}>
            <button
              onClick={onClose}
              style={{
                padding: "7px 16px",
                borderRadius: 6,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 11,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Integration card ─────────────────────────────────────────
function IntegrationCard({
  integration,
  onConfigure,
}: {
  integration: IntegrationConfig;
  onConfigure: (id: IntegrationId) => void;
}) {
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${integration.state === "connected" ? "rgba(63,185,80,.25)" : ss.border}`,
        borderRadius: 8,
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 8,
            background: integration.state === "connected" ? ss.badgeOkBg : ss.bgRaised,
            border: `1px solid ${integration.state === "connected" ? "rgba(63,185,80,.2)" : ss.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 20,
            flexShrink: 0,
          }}
        >
          {integration.icon}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary, marginBottom: 2 }}>
            {integration.name}
            {!WORKING_IDS.has(integration.id) && integration.id !== "llm" && (
              <span
                style={{
                  marginLeft: 6,
                  fontSize: 9,
                  padding: "1px 5px",
                  borderRadius: 8,
                  background: ss.bgRaised,
                  color: ss.textMuted,
                  fontFamily: ss.fontMono,
                  fontWeight: 600,
                }}
              >
                PLANNED
              </span>
            )}
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted }}>{integration.description}</div>
        </div>
        <StateBadge state={integration.state} />
      </div>

      <button
        onClick={() => onConfigure(integration.id)}
        style={{
          padding: "7px",
          borderRadius: 6,
          background: integration.state === "connected" ? ss.bgRaised : ss.accentBlueBg,
          border: `1px solid ${integration.state === "connected" ? ss.border : ss.accentBlueBorder}`,
          color: integration.state === "connected" ? ss.textSecondary : ss.accentBlue,
          fontSize: 11,
          cursor: "pointer",
          fontFamily: ss.fontUI,
          fontWeight: 600,
          width: "100%",
        }}
      >
        {integration.state === "connected" ? "⚙ Edit Configuration" : "Configure"}
      </button>
    </div>
  );
}

// ─── Main Integrations page ───────────────────────────────────
export default function Integrations() {
  const { addLog } = useEnvironment();
  const [integrations, setIntegrations] = useState<IntegrationConfig[]>(() =>
    INTEGRATION_DEFS.map((def) => ({
      ...def,
      isWorking: WORKING_IDS.has(def.id),
      state: "disconnected" as IntegrationState,
      values: { ...(DEFAULT_VALUES[def.id] ?? {}) },
    }))
  );
  const [modalId, setModalId] = useState<IntegrationId | null>(null);
  const configLoadedRef = useRef(false);

  // ── Load saved config from disk on mount ──────────────────────
  useEffect(() => {
    if (configLoadedRef.current) return;
    configLoadedRef.current = true;

    async function init() {
      try {
        const cfg = await loadConfig();

        // SMTP
        const smtpValues = configToValues(cfg);
        if (smtpValues.host) {
          setIntegrations((prev) =>
            prev.map((i) =>
              i.id === "smtp"
                ? { ...i, values: { ...i.values, ...smtpValues }, state: "connected" }
                : i
            )
          );
          addLog("log-ok", "[INT] Loaded saved SMTP configuration from disk");
        }

        // ServiceNow
        const snowValues = configToSnowValues(cfg);
        if (snowValues.instance) {
          setIntegrations((prev) =>
            prev.map((i) =>
              i.id === "servicenow"
                ? { ...i, values: { ...i.values, ...snowValues }, state: "connected" }
                : i
            )
          );
          addLog("log-ok", "[INT] Loaded saved ServiceNow configuration from disk");
        }

        // Jira
        const jiraValues = configToJiraValues(cfg);
        if (jiraValues.url) {
          setIntegrations((prev) =>
            prev.map((i) =>
              i.id === "jira"
                ? { ...i, values: { ...i.values, ...jiraValues }, state: "connected" }
                : i
            )
          );
          addLog("log-ok", "[INT] Loaded saved Jira configuration from disk");
        }
      } catch (e) {
        addLog("log-warn", `[INT] Could not load saved config: ${String(e)}`);
      }
    }

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  const activeIntegration = integrations.find((i) => i.id === modalId);

  // ── Save to backend config.json ───────────────────────────────
  const handleSave = useCallback(
    (id: IntegrationId, values: Record<string, string>) => {
      // Strip empty user/password before saving to local state (password is now keyring-backed)
      const cleanValues = { ...values };
      if (!cleanValues.user) delete cleanValues.user;
      if (!cleanValues.password) delete cleanValues.password;
      setIntegrations((p) =>
        p.map((i) => (i.id === id ? { ...i, values: cleanValues, state: "connected" } : i))
      );
      addLog("log-ok", `[INT] ${id} integration saved and connected`);

      // Persist to disk via Tauri
      let cfg: AppConfig = {};
      if (id === "smtp") {
        cfg = valuesToSmtpConfig(values);
      } else if (id === "servicenow") {
        cfg = valuesToSnowConfig(values);
      } else if (id === "jira") {
        cfg = valuesToJiraConfig(values);
      }

      if (Object.keys(cfg).length > 0) {
        saveConfig(cfg)
          .then(() => addLog("log-ok", `[INT] ${id} config persisted to disk`))
          .catch((e) => addLog("log-err", `[INT] Failed to persist ${id} config: ${String(e)}`));
      }

      setModalId(null);
    },
    [addLog]
  );


  // ── Real connection tests via Tauri ───────────────────────────
  const handleTest = useCallback(
    async (id: IntegrationId): Promise<boolean> => {
      const int = integrations.find((i) => i.id === id);
      if (!int) return false;
      const v = int.values;

      if (id === "smtp") {
        const server = v.host;
        const port = Number(v.port) || 587;
        const fromAddr = v.from;
        const toAddr = v.to;
        const encMap: Record<string, SmtpEncryption> = {
          None: "none", STARTTLS: "starttls", "SSL/TLS": "ssl_tls",
        };
        const encryption: SmtpEncryption = encMap[v.tls] ?? "starttls";
        const username = v.user || undefined;
        const password = v.password || undefined;

        if (!server || !fromAddr || !toAddr) {
          addLog("log-warn", "[INT] SMTP test skipped — missing required fields (host, from, to)");
          throw new Error("Missing required fields: host, from, or to address");
        }

        addLog("log-info", `[INT] Testing SMTP ${server}:${port} (${encryption}) → ${toAddr}…`);
        try {
          const result = await testSmtpConnection(server, port, fromAddr, toAddr, encryption, username, password);
          addLog("log-ok", `[INT] SMTP test succeeded: ${result}`);
          return true;
        } catch (e) {
          addLog("log-err", `[INT] SMTP test failed: ${String(e)}`);
          throw e;
        }
      }

      if (id === "servicenow") {
        const instance = v.instance;
        const username = v.user;
        const password = v.password;
        if (!instance || !username || !password) {
          addLog("log-warn", "[INT] ServiceNow test skipped — missing required fields (instance, username, password)");
          throw new Error("Missing required fields: instance URL, username, or password");
        }
        addLog("log-info", `[INT] Testing ServiceNow ${instance}…`);
        try {
          const result = await testServicenowConnection(instance, username, password);
          addLog("log-ok", `[INT] ServiceNow test succeeded: ${result}`);
          return true;
        } catch (e) {
          addLog("log-err", `[INT] ServiceNow test failed: ${String(e)}`);
          throw e;
        }
      }

      if (id === "jira") {
        const jiraUrl = v.url;
        const email = v.email;
        const token = v.token;
        if (!jiraUrl || !email || !token) {
          addLog("log-warn", "[INT] Jira test skipped — missing required fields (url, email, token)");
          throw new Error("Missing required fields: Jira URL, email, or API token");
        }
        addLog("log-info", `[INT] Testing Jira ${jiraUrl}…`);
        try {
          const result = await testJiraConnection(jiraUrl, email, token);
          addLog("log-ok", `[INT] Jira test succeeded: ${result}`);
          return true;
        } catch (e) {
          addLog("log-err", `[INT] Jira test failed: ${String(e)}`);
          throw e;
        }
      }

      return false;
    },
    [integrations, addLog]
  );


  const connectedCount = integrations.filter((i) => i.state === "connected").length;

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
            <svg fill="none" height="18" stroke={ss.accentBlue} strokeWidth="2" viewBox="0 0 24 24" width="18">
              <circle cx="18" cy="18" r="3" />
              <circle cx="6" cy="6" r="3" />
              <path d="M13 6h3a2 2 0 012 2v7" />
              <line x1="6" x2="6" y1="9" y2="21" />
            </svg>
            Integrations
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Connect help desk, ticketing, and notification services · {connectedCount} connected
          </div>
        </div>
      </div>

      {/* SMTP active notice */}
      {integrations.find((i) => i.id === "smtp")?.state === "connected" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            marginBottom: 14,
            background: ss.badgeOkBg,
            border: "1px solid rgba(63,185,80,.25)",
            borderRadius: 8,
          }}
        >
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: ss.ledGreen,
              boxShadow: `0 0 5px ${ss.ledGreenGlow}`,
              flexShrink: 0,
            }}
          />
          <div style={{ fontSize: 12, color: ss.badgeOk }}>
            Email/SMTP connected — ticket emails will be sent to{" "}
            <strong>
              {integrations.find((i) => i.id === "smtp")?.values.to || "configured address"}
            </strong>
          </div>
        </div>
      )}

      {/* Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
        {integrations.map((integration) => (
          <IntegrationCard integration={integration} key={integration.id} onConfigure={(id) => setModalId(id)} />
        ))}
      </div>

      {/* Modal */}
      {modalId && activeIntegration && (
        <ConfigModal
          integration={activeIntegration}
          onClose={() => setModalId(null)}
          onSave={handleSave}
          onTest={handleTest}
        />
      )}
    </div>
  );
}
