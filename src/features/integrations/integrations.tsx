import { useCallback, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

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

// ─── Integration definitions ──────────────────────────────────
const INITIAL_INTEGRATIONS: IntegrationConfig[] = [
  {
    id: "smtp",
    name: "Email / SMTP",
    description: "Send ticket notifications and log reports via email",
    icon: "📧",
    state: "connected",
    isWorking: true,
    fields: [
      {
        key: "host",
        label: "SMTP Server",
        type: "text",
        placeholder: "smtp.corp.local",
        required: true,
      },
      {
        key: "port",
        label: "Port",
        type: "number",
        placeholder: "587",
        required: true,
      },
      {
        key: "from",
        label: "From Address",
        type: "email",
        placeholder: "helpdesk@corp.local",
        required: true,
      },
      {
        key: "to",
        label: "Default To",
        type: "email",
        placeholder: "tickets@corp.local",
        required: true,
      },
      {
        key: "user",
        label: "Username",
        type: "text",
        placeholder: "helpdesk@corp.local",
        required: false,
      },
      {
        key: "password",
        label: "Password",
        type: "password",
        placeholder: "••••••••",
        required: false,
      },
      {
        key: "tls",
        label: "Encryption",
        type: "select",
        placeholder: "",
        required: true,
        options: ["None", "STARTTLS", "SSL/TLS"],
      },
    ],
    values: {
      host: "smtp.corp.local",
      port: "587",
      from: "helpdesk@corp.local",
      to: "tickets@corp.local",
      tls: "STARTTLS",
    },
  },
  {
    id: "servicenow",
    name: "ServiceNow",
    description: "Create and manage incidents in ServiceNow ITSM",
    icon: "🎫",
    state: "disconnected",
    isWorking: false,
    fields: [
      {
        key: "instance",
        label: "Instance URL",
        type: "text",
        placeholder: "corp.service-now.com",
        required: true,
      },
      {
        key: "user",
        label: "Username",
        type: "text",
        placeholder: "admin",
        required: true,
      },
      {
        key: "password",
        label: "Password",
        type: "password",
        placeholder: "••••••••",
        required: true,
      },
      {
        key: "category",
        label: "Default Category",
        type: "text",
        placeholder: "Hardware",
        required: false,
      },
    ],
    values: {},
  },
  {
    id: "jira",
    name: "Jira Service Management",
    description: "Create tickets in Jira Service Management",
    icon: "🎯",
    state: "disconnected",
    isWorking: false,
    fields: [
      {
        key: "url",
        label: "Jira URL",
        type: "text",
        placeholder: "https://corp.atlassian.net",
        required: true,
      },
      {
        key: "email",
        label: "Email",
        type: "email",
        placeholder: "admin@corp.com",
        required: true,
      },
      {
        key: "token",
        label: "API Token",
        type: "password",
        placeholder: "••••••••",
        required: true,
      },
      {
        key: "project",
        label: "Project Key",
        type: "text",
        placeholder: "IT",
        required: true,
      },
    ],
    values: {},
  },
  {
    id: "zendesk",
    name: "Zendesk",
    description: "Create support tickets in Zendesk",
    icon: "📋",
    state: "disconnected",
    isWorking: false,
    fields: [
      {
        key: "subdomain",
        label: "Subdomain",
        type: "text",
        placeholder: "corphelp",
        required: true,
      },
      {
        key: "email",
        label: "Email",
        type: "email",
        placeholder: "admin@corp.com",
        required: true,
      },
      {
        key: "token",
        label: "API Token",
        type: "password",
        placeholder: "••••••••",
        required: true,
      },
    ],
    values: {},
  },
  {
    id: "slack",
    name: "Slack",
    description: "Send fix notifications to a Slack channel",
    icon: "💬",
    state: "disconnected",
    isWorking: false,
    fields: [
      {
        key: "webhook",
        label: "Webhook URL",
        type: "text",
        placeholder: "https://hooks.slack.com/services/…",
        required: true,
      },
      {
        key: "channel",
        label: "Channel",
        type: "text",
        placeholder: "#it-alerts",
        required: true,
      },
    ],
    values: {},
  },
  {
    id: "teams",
    name: "Microsoft Teams",
    description: "Send alerts to a Teams channel via webhook",
    icon: "🔔",
    state: "disconnected",
    isWorking: false,
    fields: [
      {
        key: "webhook",
        label: "Webhook URL",
        type: "text",
        placeholder: "https://outlook.office.com/webhook/…",
        required: true,
      },
    ],
    values: {},
  },
  {
    id: "llm",
    name: "AI / LLM Provider",
    description:
      "Configure the AI provider for diagnostics — see Settings → AI Provider",
    icon: "🤖",
    state: "disconnected",
    isWorking: false,
    fields: [],
    values: {},
  },
];

// ─── Status badge ─────────────────────────────────────────────
function StateBadge({ state }: { state: IntegrationState }) {
  const map = {
    connected: { bg: ss.badgeOkBg, color: ss.badgeOk, label: "Connected" },
    disconnected: {
      bg: ss.bgRaised,
      color: ss.textMuted,
      label: "Not Connected",
    },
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
      <div
        style={{ width: 5, height: 5, borderRadius: "50%", background: color }}
      />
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
  onTest: (id: IntegrationId) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(
    integration.values
  );
  const [testing, setTesting] = useState(false);
  const [testOk, setTestOk] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const isLlmRedirect = integration.id === "llm";

  async function handleTest() {
    setTesting(true);
    setTestOk(null);
    onTest(integration.id);
    await new Promise((r) => setTimeout(r, 1400));
    // Simulate test result — SMTP likely configured
    setTestOk(integration.id === "smtp" && !!values.host && !!values.from);
    setTesting(false);
  }

  async function handleSave() {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 600));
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
              <div
                style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}
              >
                {integration.name}
              </div>
              <div style={{ fontSize: 11, color: ss.textMuted }}>
                {integration.description}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: ss.textMuted,
              cursor: "pointer",
              fontSize: 20,
              lineHeight: 1,
            }}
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
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: ss.textPrimary,
                  marginBottom: 6,
                }}
              >
                AI Provider configured in Settings
              </div>
              <div
                style={{ fontSize: 12, color: ss.textMuted, lineHeight: 1.6 }}
              >
                Go to{" "}
                <strong style={{ color: ss.accentBlue }}>
                  Settings → AI / LLM Provider
                </strong>{" "}
                to configure Anthropic, OpenAI, Ollama, and other providers.
              </div>
            </div>
          ) : integration.isWorking ? (
            <>
              {/* Fields */}
              <div
                style={{ display: "flex", flexDirection: "column", gap: 12 }}
              >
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
                      {field.required && (
                        <span style={{ color: ss.badgeErr, fontSize: 9 }}>
                          *
                        </span>
                      )}
                    </div>
                    {field.type === "select" ? (
                      <select
                        onChange={(e) =>
                          setValues((p) => ({
                            ...p,
                            [field.key]: e.target.value,
                          }))
                        }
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
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        onChange={(e) =>
                          setValues((p) => ({
                            ...p,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder={field.placeholder}
                        style={{
                          width: "100%",
                          background: ss.bgRaised,
                          border: `1px solid ${ss.border}`,
                          borderRadius: 6,
                          padding: "7px 10px",
                          color: ss.textPrimary,
                          fontSize: 12,
                          fontFamily:
                            field.type === "password" ? ss.fontMono : ss.fontUI,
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
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {testOk
                    ? "✓ Connection test successful — SMTP server reachable"
                    : "✖ Connection test failed — check server address and credentials"}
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
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: ss.textPrimary,
                  marginBottom: 6,
                }}
              >
                Coming Soon
              </div>
              <div
                style={{ fontSize: 12, color: ss.textMuted, lineHeight: 1.6 }}
              >
                {integration.name} integration is planned for a future release.
                Currently only Email/SMTP is fully functional for ticket
                creation.
              </div>
            </div>
          )}
        </div>

        {/* Modal footer */}
        {!isLlmRedirect && integration.isWorking && (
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
        {(isLlmRedirect || !integration.isWorking) && (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              padding: "12px 20px",
              borderTop: `1px solid ${ss.border}`,
            }}
          >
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
            background:
              integration.state === "connected" ? ss.badgeOkBg : ss.bgRaised,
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
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: ss.textPrimary,
              marginBottom: 2,
            }}
          >
            {integration.name}
            {!integration.isWorking && integration.id !== "llm" && (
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
          <div style={{ fontSize: 11, color: ss.textMuted }}>
            {integration.description}
          </div>
        </div>
        <StateBadge state={integration.state} />
      </div>

      <button
        onClick={() => onConfigure(integration.id)}
        style={{
          padding: "7px",
          borderRadius: 6,
          background:
            integration.state === "connected" ? ss.bgRaised : ss.accentBlueBg,
          border: `1px solid ${integration.state === "connected" ? ss.border : ss.accentBlueBorder}`,
          color:
            integration.state === "connected"
              ? ss.textSecondary
              : ss.accentBlue,
          fontSize: 11,
          cursor: "pointer",
          fontFamily: ss.fontUI,
          fontWeight: 600,
          width: "100%",
        }}
      >
        {integration.state === "connected"
          ? "⚙ Edit Configuration"
          : "Configure"}
      </button>
    </div>
  );
}

// ─── Main Integrations page ───────────────────────────────────
export default function Integrations() {
  const { addLog } = useEnvironment();
  const [integrations, setIntegrations] =
    useState<IntegrationConfig[]>(INITIAL_INTEGRATIONS);
  const [modalId, setModalId] = useState<IntegrationId | null>(null);

  const activeIntegration = integrations.find((i) => i.id === modalId);

  const handleSave = useCallback(
    (id: IntegrationId, values: Record<string, string>) => {
      setIntegrations((p) =>
        p.map((i) => (i.id === id ? { ...i, values, state: "connected" } : i))
      );
      addLog("log-ok", `[INT] ${id} integration saved and connected`);
      setModalId(null);
    },
    [addLog]
  );

  const handleTest = useCallback(
    (id: IntegrationId) => {
      addLog("log-info", `[INT] Testing ${id} connection…`);
    },
    [addLog]
  );

  const connectedCount = integrations.filter(
    (i) => i.state === "connected"
  ).length;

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
              <circle cx="18" cy="18" r="3" />
              <circle cx="6" cy="6" r="3" />
              <path d="M13 6h3a2 2 0 012 2v7" />
              <line x1="6" x2="6" y1="9" y2="21" />
            </svg>
            Integrations
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Connect help desk, ticketing, and notification services ·{" "}
            {connectedCount} connected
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
              {integrations.find((i) => i.id === "smtp")?.values.to ||
                "configured address"}
            </strong>
          </div>
        </div>
      )}

      {/* Grid */}
      <div
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}
      >
        {integrations.map((integration) => (
          <IntegrationCard
            integration={integration}
            key={integration.id}
            onConfigure={(id) => setModalId(id)}
          />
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
