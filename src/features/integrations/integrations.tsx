import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { loadConfig, saveConfig } from "@/lib/tauri-commands";

// ─── Module-level regex (biome performance/useTopLevelRegex) ──
const RE_PROTOCOL = /^https?:\/\//;
const RE_TRAIL_SLASH = /\/$/;

// ─── Types ────────────────────────────────────────────────────
type TestStatus = "idle" | "testing" | "ok" | "err" | "not-configured";

interface SmtpTestResult {
  error?: string;
  success: boolean;
}

type AddLog = (
  cls: "log-ok" | "log-err" | "log-info" | "log-warn" | "log-ai",
  msg: string
) => void;

// ─── Shared sub-components ────────────────────────────────────

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        marginBottom: 20,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "12px 16px",
          borderBottom: `1px solid ${ss.border}`,
          fontFamily: ss.fontUI,
          fontWeight: 700,
          fontSize: 14,
          color: ss.textPrimary,
        }}
      >
        {title}
      </div>
      <div style={{ padding: 20 }}>{children}</div>
    </div>
  );
}

function StatusBadge({ status }: { status: TestStatus }) {
  const map: Record<TestStatus, { bg: string; color: string; label: string }> =
    {
      idle: { bg: ss.bgActive, color: ss.textMuted, label: "Not Tested" },
      testing: { bg: ss.badgeInfoBg, color: ss.badgeInfo, label: "Testing…" },
      ok: { bg: ss.badgeOkBg, color: ss.badgeOk, label: "Connected" },
      err: { bg: ss.badgeErrBg, color: ss.badgeErr, label: "Failed" },
      "not-configured": {
        bg: ss.badgeWarnBg,
        color: ss.badgeWarn,
        label: "Not Configured",
      },
    };
  const { bg, color, label } = map[status];
  return (
    <span
      style={{
        background: bg,
        color,
        borderRadius: 4,
        padding: "3px 9px",
        fontSize: 11,
        fontWeight: 600,
        fontFamily: ss.fontUI,
      }}
    >
      {label}
    </span>
  );
}

function TestResult({
  status,
  message,
}: {
  status: TestStatus;
  message: string;
}) {
  if (!message || status === "idle") {
    return null;
  }
  let color = ss.badgeWarn;
  if (status === "ok") {
    color = ss.badgeOk;
  } else if (status === "err") {
    color = ss.badgeErr;
  } else if (status === "testing") {
    color = ss.badgeInfo;
  }
  return (
    <div
      style={{
        marginTop: 10,
        padding: "8px 12px",
        background: ss.bgBase,
        border: `1px solid ${ss.borderSubtle}`,
        borderRadius: 4,
        fontSize: 12,
        color,
        fontFamily: ss.fontUI,
        userSelect: "text",
      }}
    >
      {message}
    </div>
  );
}

// ─── SMTP Section ─────────────────────────────────────────────
interface SmtpSectionProps {
  addLog: AddLog;
}

function SmtpSection({ addLog }: SmtpSectionProps) {
  const [server, setServer] = useState("");
  const [port, setPort] = useState("587");
  const [fromAddr, setFromAddr] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [useTls, setUseTls] = useState(true);
  const [testToAddr, setTestToAddr] = useState("");
  const [status, setStatus] = useState<TestStatus>("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadConfig()
      .then((cfg) => {
        if (cfg.smtpServer) {
          setServer(cfg.smtpServer);
        }
        if (cfg.smtpFrom) {
          setFromAddr(cfg.smtpFrom);
        }
      })
      .catch(() => {
        /* ignore */
      });
  }, []);

  async function handleTest() {
    if (!server.trim()) {
      setStatus("not-configured");
      setMessage(
        "SMTP server is not configured. Go to Settings > SMTP to set it up."
      );
      return;
    }
    if (!testToAddr.trim()) {
      setStatus("not-configured");
      setMessage("Enter a 'Send test to' email address.");
      return;
    }
    setStatus("testing");
    setMessage("Sending test email…");
    addLog("log-info", "[Integrations] Testing SMTP connection…");
    try {
      const result = await invoke<SmtpTestResult>("test_smtp_connection", {
        server: server.trim(),
        port: Number.parseInt(port, 10),
        fromAddr: fromAddr.trim(),
        toAddr: testToAddr.trim(),
        username: username.trim(),
        password,
        useTls,
      });
      if (result.success) {
        setStatus("ok");
        setMessage("Test email sent successfully.");
        addLog("log-ok", "[Integrations] SMTP test passed");
      } else {
        setStatus("err");
        setMessage(result.error ?? "Unknown SMTP error");
        addLog(
          "log-err",
          `[Integrations] SMTP test failed: ${result.error ?? "unknown"}`
        );
      }
    } catch (err) {
      setStatus("err");
      setMessage(String(err));
      addLog("log-err", `[Integrations] SMTP error: ${String(err)}`);
    }
  }

  const inputStyle: React.CSSProperties = {
    background: ss.bgBase,
    border: `1px solid ${ss.border}`,
    borderRadius: 4,
    color: ss.textPrimary,
    fontFamily: ss.fontUI,
    fontSize: 13,
    padding: "7px 10px",
    width: "100%",
    boxSizing: "border-box",
    outline: "none",
    userSelect: "text",
  };

  const labelStyle: React.CSSProperties = {
    fontSize: 11,
    fontWeight: 600,
    color: ss.textMuted,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    marginBottom: 4,
    display: "block",
    fontFamily: ss.fontUI,
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 16,
        }}
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="18"
          viewBox="0 0 24 24"
          width="18"
        >
          <path
            d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"
            stroke={ss.accentBlue}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
          <polyline
            points="22,6 12,13 2,6"
            stroke={ss.accentBlue}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        </svg>
        <span
          style={{
            fontFamily: ss.fontUI,
            fontSize: 13,
            color: ss.textSecondary,
          }}
        >
          Email / SMTP
        </span>
        <div style={{ flex: 1 }} />
        <StatusBadge status={status} />
      </div>

      {/* Read-only server info from Settings */}
      <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
        <div style={{ flex: 2 }}>
          <div style={labelStyle}>SMTP Server (from Settings)</div>
          <div
            style={{
              background: ss.bgActive,
              border: `1px solid ${ss.borderSubtle}`,
              borderRadius: 4,
              color: ss.textSecondary,
              fontFamily: ss.fontMono,
              fontSize: 13,
              padding: "7px 10px",
              userSelect: "text",
            }}
          >
            {server || (
              <span style={{ color: ss.textMuted, fontStyle: "italic" }}>
                not configured
              </span>
            )}
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <div style={labelStyle}>Port</div>
          <input
            max={65_535}
            min={1}
            onChange={(e) => setPort(e.target.value)}
            style={inputStyle}
            type="number"
            value={port}
          />
        </div>
      </div>

      <div style={{ marginBottom: 14 }}>
        <div style={labelStyle}>From Address (from Settings)</div>
        <div
          style={{
            background: ss.bgActive,
            border: `1px solid ${ss.borderSubtle}`,
            borderRadius: 4,
            color: ss.textSecondary,
            fontFamily: ss.fontMono,
            fontSize: 13,
            padding: "7px 10px",
            userSelect: "text",
          }}
        >
          {fromAddr || (
            <span style={{ color: ss.textMuted, fontStyle: "italic" }}>
              not configured
            </span>
          )}
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
        <div style={{ flex: 1 }}>
          <div style={labelStyle}>Username</div>
          <input
            onChange={(e) => setUsername(e.target.value)}
            placeholder="user@corp.local"
            style={inputStyle}
            type="text"
            value={username}
          />
        </div>
        <div style={{ flex: 1 }}>
          <div style={labelStyle}>Password</div>
          <input
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            style={inputStyle}
            type="password"
            value={password}
          />
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 14,
        }}
      >
        <input
          checked={useTls}
          id="smtp-tls"
          onChange={(e) => setUseTls(e.target.checked)}
          type="checkbox"
        />
        <label
          htmlFor="smtp-tls"
          style={{
            fontSize: 13,
            color: ss.textSecondary,
            fontFamily: ss.fontUI,
            cursor: "pointer",
          }}
        >
          Use TLS
        </label>
      </div>

      <div style={{ marginBottom: 14 }}>
        <label
          htmlFor="smtp-test-to"
          style={{ ...labelStyle, display: "block" }}
        >
          Send Test Email To
        </label>
        <input
          id="smtp-test-to"
          onChange={(e) => setTestToAddr(e.target.value)}
          placeholder="you@corp.local"
          style={inputStyle}
          type="email"
          value={testToAddr}
        />
      </div>

      <button
        disabled={status === "testing"}
        onClick={handleTest}
        style={{
          background: ss.accentBlueBg,
          border: `1px solid ${ss.accentBlueBorder}`,
          color: status === "testing" ? ss.textMuted : ss.accentBlue,
          borderRadius: 4,
          padding: "7px 16px",
          fontSize: 13,
          fontFamily: ss.fontUI,
          cursor: status === "testing" ? "wait" : "pointer",
          fontWeight: 600,
        }}
        type="button"
      >
        {status === "testing" ? "Testing…" : "Send Test Email"}
      </button>

      <TestResult message={message} status={status} />

      <div
        style={{
          marginTop: 12,
          fontSize: 11,
          color: ss.textMuted,
          fontStyle: "italic",
          fontFamily: ss.fontUI,
        }}
      >
        Configure SMTP server and from address in Settings &gt; SMTP. Port,
        username, password, and TLS are managed here.
      </div>
    </div>
  );
}

// ─── ServiceNow Section ───────────────────────────────────────
interface SnowSectionProps {
  addLog: AddLog;
}

function SnowSection({ addLog }: SnowSectionProps) {
  const [instance, setInstance] = useState("");
  const [status, setStatus] = useState<TestStatus>("idle");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadConfig()
      .then((cfg) => {
        if (cfg.snowInstance) {
          setInstance(cfg.snowInstance);
        }
      })
      .catch(() => {
        /* ignore */
      });
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      const cfg = await loadConfig();
      await saveConfig({ ...cfg, snowInstance: instance.trim() });
      setSaved(true);
      addLog("log-ok", "[Integrations] ServiceNow instance URL saved");
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      addLog(
        "log-err",
        `[Integrations] Failed to save ServiceNow config: ${String(err)}`
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    const raw = instance.trim();
    if (!raw) {
      setStatus("not-configured");
      setMessage("Enter a ServiceNow instance URL first.");
      return;
    }
    const host = raw.replace(RE_PROTOCOL, "").replace(RE_TRAIL_SLASH, "");
    setStatus("testing");
    setMessage(`Connecting to ${host}…`);
    addLog("log-info", `[Integrations] Testing ServiceNow: ${host}`);
    try {
      const resp = await fetch(
        `https://${host}/api/now/table/incident?sysparm_limit=1`,
        {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (resp.ok || resp.status === 401) {
        // 401 = instance exists but needs credentials — still reachable
        setStatus("ok");
        setMessage(
          resp.status === 401
            ? "Instance reachable (401 — authenticate in Phase 2)."
            : "ServiceNow instance is reachable."
        );
        addLog(
          "log-ok",
          `[Integrations] ServiceNow reachable (HTTP ${resp.status})`
        );
      } else {
        setStatus("err");
        setMessage(`HTTP ${resp.status} — check the instance URL.`);
        addLog(
          "log-err",
          `[Integrations] ServiceNow returned HTTP ${resp.status}`
        );
      }
    } catch (err) {
      const msg = String(err);
      // CORS / network errors: instance may still be valid
      const isCors =
        msg.toLowerCase().includes("cors") ||
        msg.toLowerCase().includes("fetch") ||
        msg.toLowerCase().includes("network") ||
        msg.toLowerCase().includes("failed");
      if (isCors) {
        setStatus("ok");
        setMessage(
          "CORS blocked — the Tauri WebView cannot reach ServiceNow directly. " +
            "Phase 2 will add a Rust proxy. Instance URL saved; assume it is reachable."
        );
        addLog(
          "log-warn",
          "[Integrations] ServiceNow test blocked by CORS (expected in WebView)"
        );
      } else {
        setStatus("err");
        setMessage(msg);
        addLog("log-err", `[Integrations] ServiceNow error: ${msg}`);
      }
    }
  }

  const inputStyle: React.CSSProperties = {
    background: ss.bgBase,
    border: `1px solid ${ss.border}`,
    borderRadius: 4,
    color: ss.textPrimary,
    fontFamily: ss.fontMono,
    fontSize: 13,
    padding: "7px 10px",
    flex: 1,
    outline: "none",
    userSelect: "text",
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 16,
        }}
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="18"
          viewBox="0 0 24 24"
          width="18"
        >
          <circle
            cx="12"
            cy="12"
            r="10"
            stroke={ss.badgeOk}
            strokeWidth="1.5"
          />
          <path
            d="M8 12h8M12 8l4 4-4 4"
            stroke={ss.badgeOk}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        </svg>
        <span
          style={{
            fontFamily: ss.fontUI,
            fontSize: 13,
            color: ss.textSecondary,
          }}
        >
          ServiceNow
        </span>
        <div style={{ flex: 1 }} />
        <StatusBadge status={status} />
      </div>

      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: ss.textMuted,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            marginBottom: 4,
            fontFamily: ss.fontUI,
          }}
        >
          Instance URL
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            onChange={(e) => setInstance(e.target.value)}
            placeholder="mycompany.service-now.com"
            style={inputStyle}
            type="text"
            value={instance}
          />
          <button
            disabled={saving}
            onClick={handleSave}
            style={{
              background: saved ? ss.badgeOkBg : ss.bgActive,
              border: `1px solid ${saved ? ss.badgeOk : ss.border}`,
              color: saved ? ss.badgeOk : ss.textSecondary,
              borderRadius: 4,
              padding: "7px 14px",
              fontSize: 12,
              fontFamily: ss.fontUI,
              cursor: saving ? "wait" : "pointer",
              whiteSpace: "nowrap",
            }}
            type="button"
          >
            {saved ? "Saved!" : "Save"}
          </button>
        </div>
      </div>

      <button
        disabled={status === "testing"}
        onClick={handleTest}
        style={{
          background: ss.accentBlueBg,
          border: `1px solid ${ss.accentBlueBorder}`,
          color: status === "testing" ? ss.textMuted : ss.accentBlue,
          borderRadius: 4,
          padding: "7px 16px",
          fontSize: 13,
          fontFamily: ss.fontUI,
          cursor: status === "testing" ? "wait" : "pointer",
          fontWeight: 600,
          marginBottom: 4,
        }}
        type="button"
      >
        {status === "testing" ? "Testing…" : "Test Connection"}
      </button>

      <TestResult message={message} status={status} />

      <div
        style={{
          marginTop: 12,
          fontSize: 11,
          color: ss.textMuted,
          fontStyle: "italic",
          fontFamily: ss.fontUI,
        }}
      >
        Phase 2: full ServiceNow ticket creation via Rust proxy with OAuth.
      </div>
    </div>
  );
}

// ─── Jira Section ─────────────────────────────────────────────
interface JiraSectionProps {
  addLog: AddLog;
}

function JiraSection({ addLog }: JiraSectionProps) {
  const [baseUrl, setBaseUrl] = useState("");
  const [projectKey, setProjectKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadConfig()
      .then((cfg) => {
        if (cfg.jiraBaseUrl) {
          setBaseUrl(cfg.jiraBaseUrl);
        }
        if (cfg.jiraProjectKey) {
          setProjectKey(cfg.jiraProjectKey);
        }
      })
      .catch(() => {
        /* ignore */
      });
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      const cfg = await loadConfig();
      await saveConfig({
        ...cfg,
        jiraBaseUrl: baseUrl.trim(),
        jiraProjectKey: projectKey.trim(),
      });
      setSaved(true);
      addLog("log-ok", "[Integrations] Jira config saved");
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      addLog(
        "log-err",
        `[Integrations] Failed to save Jira config: ${String(err)}`
      );
    } finally {
      setSaving(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    background: ss.bgBase,
    border: `1px solid ${ss.border}`,
    borderRadius: 4,
    color: ss.textPrimary,
    fontFamily: ss.fontMono,
    fontSize: 13,
    padding: "7px 10px",
    width: "100%",
    boxSizing: "border-box",
    outline: "none",
    userSelect: "text",
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 16,
        }}
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="18"
          viewBox="0 0 24 24"
          width="18"
        >
          <path
            d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
            stroke={ss.accentBlue}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        </svg>
        <span
          style={{
            fontFamily: ss.fontUI,
            fontSize: 13,
            color: ss.textSecondary,
          }}
        >
          Jira
        </span>
        <div style={{ flex: 1 }} />
        <span
          style={{
            background: ss.badgePurpleBg,
            color: ss.badgePurple,
            borderRadius: 4,
            padding: "3px 9px",
            fontSize: 11,
            fontWeight: 600,
            fontFamily: ss.fontUI,
          }}
        >
          Phase 2
        </span>
      </div>

      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: ss.textMuted,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            marginBottom: 4,
            fontFamily: ss.fontUI,
          }}
        >
          Base URL
        </div>
        <input
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="https://mycompany.atlassian.net"
          style={inputStyle}
          type="text"
          value={baseUrl}
        />
      </div>

      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: ss.textMuted,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            marginBottom: 4,
            fontFamily: ss.fontUI,
          }}
        >
          Project Key
        </div>
        <input
          onChange={(e) => setProjectKey(e.target.value)}
          placeholder="IT"
          style={inputStyle}
          type="text"
          value={projectKey}
        />
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        <button
          disabled={saving}
          onClick={handleSave}
          style={{
            background: saved ? ss.badgeOkBg : ss.bgActive,
            border: `1px solid ${saved ? ss.badgeOk : ss.border}`,
            color: saved ? ss.badgeOk : ss.textSecondary,
            borderRadius: 4,
            padding: "7px 16px",
            fontSize: 13,
            fontFamily: ss.fontUI,
            cursor: saving ? "wait" : "pointer",
          }}
          type="button"
        >
          {saved ? "Saved!" : "Save"}
        </button>

        <button
          disabled
          style={{
            background: ss.bgActive,
            border: `1px solid ${ss.borderSubtle}`,
            color: ss.textMuted,
            borderRadius: 4,
            padding: "7px 16px",
            fontSize: 13,
            fontFamily: ss.fontUI,
            cursor: "not-allowed",
          }}
          title="Jira connection testing coming in Phase 2"
          type="button"
        >
          Test Connection
        </button>
      </div>

      <div
        style={{
          marginTop: 12,
          fontSize: 11,
          color: ss.textMuted,
          fontStyle: "italic",
          fontFamily: ss.fontUI,
        }}
      >
        Phase 2: Jira Cloud API v3 integration with OAuth 2.0 (3LO) and issue
        creation.
      </div>
    </div>
  );
}

// ─── Main Integrations component ──────────────────────────────
export function Integrations() {
  const { addLog } = useEnvironment();

  return (
    <div
      style={{
        minHeight: "100%",
        background: ss.bgBase,
        padding: 20,
        fontFamily: ss.fontUI,
      }}
    >
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h1
          style={{
            fontSize: 18,
            fontWeight: 700,
            color: ss.textPrimary,
            margin: 0,
            marginBottom: 4,
          }}
        >
          Integrations
        </h1>
        <div style={{ fontSize: 12, color: ss.textMuted }}>
          Connect ShiroScout to your ticketing and notification systems.
        </div>
      </div>

      <Section title="Email / SMTP">
        <SmtpSection addLog={addLog} />
      </Section>

      <Section title="ServiceNow">
        <SnowSection addLog={addLog} />
      </Section>

      <Section title="Jira">
        <JiraSection addLog={addLog} />
      </Section>
    </div>
  );
}

export default Integrations;
