import { useCallback, useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  type AppConfig,
  loadConfig,
  type SmtpEncryption,
  saveConfig,
  testJiraConnection,
  testServicenowConnection,
  testSmtpConnection,
} from "@/lib/tauri-commands";
import { useVault } from "../vault/VaultContext";
import { ConfigModal } from "./components/ConfigModal";
import { IntegrationCard } from "./components/IntegrationCard";
import type { IntegrationConfig, IntegrationId } from "./integrations-types";
import {
  configToJiraValues,
  configToSnowValues,
  configToValues,
  configToSnipeitValues,
  DEFAULT_VALUES,
  INTEGRATION_DEFS,
  valuesToJiraConfig,
  valuesToSmtpConfig,
  valuesToSnowConfig,
  valuesToSnipeitConfig,
  WORKING_IDS,
} from "./integrations-utils";

export default function Integrations() {
  const { addLog } = useEnvironment();
  const [integrations, setIntegrations] = useState<IntegrationConfig[]>(() =>
    INTEGRATION_DEFS.map((def) => ({
      ...def,
      isWorking: WORKING_IDS.has(def.id),
      state: "disconnected" as const,
      values: { ...(DEFAULT_VALUES[def.id] ?? {}) },
    }))
  );
  const vault = useVault();
  const [modalId, setModalId] = useState<IntegrationId | null>(null);
  const configLoadedRef = useRef(false);

  // Helper to get secret from vault if unlocked
  const vaultGetSecret = useCallback(
    async (key: string): Promise<string | null> => {
      if (!vault.isUnlocked) {
        return null;
      }
      try {
        const { vaultGetSecret: getSecret } = await import(
          "@/lib/tauri-commands"
        );
        return await getSecret(key);
      } catch {
        return null;
      }
    },
    [vault.isUnlocked]
  );

  useEffect(() => {
    if (configLoadedRef.current) {
      return;
    }
    configLoadedRef.current = true;

    async function init() {
      try {
        const cfg = await loadConfig();

        const smtpValues = await configToValues(cfg, vaultGetSecret);
        if (smtpValues.host) {
          setIntegrations((prev) =>
            prev.map((i) =>
              i.id === "smtp"
                ? {
                    ...i,
                    values: { ...i.values, ...smtpValues },
                    state: "connected",
                  }
                : i
            )
          );
          addLog("log-ok", "[INT] Loaded saved SMTP configuration from disk");
        }

        const snowValues = await configToSnowValues(cfg, vaultGetSecret);
        if (snowValues.instance) {
          setIntegrations((prev) =>
            prev.map((i) =>
              i.id === "servicenow"
                ? {
                    ...i,
                    values: { ...i.values, ...snowValues },
                    state: "connected",
                  }
                : i
            )
          );
          addLog(
            "log-ok",
            "[INT] Loaded saved ServiceNow configuration from disk"
          );
        }

        const jiraValues = await configToJiraValues(cfg, vaultGetSecret);
        if (jiraValues.url) {
          setIntegrations((prev) =>
            prev.map((i) =>
              i.id === "jira"
                ? {
                    ...i,
                    values: { ...i.values, ...jiraValues },
                    state: "connected",
                  }
                : i
            )
          );
          addLog("log-ok", "[INT] Loaded saved Jira configuration from disk");
        }

        const snipeValues = await configToSnipeitValues(cfg, vaultGetSecret);
        if (snipeValues.url) {
          setIntegrations((prev) =>
            prev.map((i) =>
              i.id === "snipeit"
                ? {
                    ...i,
                    values: { ...i.values, ...snipeValues },
                    state: "connected",
                  }
                : i
            )
          );
          addLog("log-ok", "[INT] Loaded saved Snipe-IT configuration from disk");
        }
      } catch (e) {
        addLog("log-warn", `[INT] Could not load saved config: ${String(e)}`);
      }
    }

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeIntegration = integrations.find((i) => i.id === modalId);

  const handleSave = useCallback(
    (id: IntegrationId, values: Record<string, string>) => {
      const cleanValues = { ...values };
      if (!cleanValues.user) {
        delete cleanValues.user;
      }
      if (!cleanValues.password) {
        delete cleanValues.password;
      }
      setIntegrations((p) =>
        p.map((i) =>
          i.id === id ? { ...i, values: cleanValues, state: "connected" } : i
        )
      );
      addLog("log-ok", `[INT] ${id} integration saved and connected`);

      let cfg: AppConfig = {};
      if (id === "smtp") {
        cfg = valuesToSmtpConfig(values);
      } else if (id === "servicenow") {
        cfg = valuesToSnowConfig(values);
      } else if (id === "jira") {
        cfg = valuesToJiraConfig(values);
      } else if (id === "snipeit") {
        cfg = valuesToSnipeitConfig(values);
      }

      if (Object.keys(cfg).length > 0) {
        saveConfig(cfg)
          .then(() => addLog("log-ok", `[INT] ${id} config persisted to disk`))
          .catch((e) =>
            addLog(
              "log-err",
              `[INT] Failed to persist ${id} config: ${String(e)}`
            )
          );
      }

      setModalId(null);
    },
    [addLog]
  );

  const handleTest = useCallback(
    async (id: IntegrationId): Promise<boolean> => {
      const int = integrations.find((i) => i.id === id);
      if (!int) {
        return false;
      }
      const v = int.values;

      if (id === "smtp") {
        const server = v.host;
        const port = Number(v.port) || 587;
        const fromAddr = v.from;
        const toAddr = v.to;
        const encMap: Record<string, SmtpEncryption> = {
          None: "none",
          STARTTLS: "starttls",
          "SSL/TLS": "ssl_tls",
        };
        const encryption: SmtpEncryption = encMap[v.tls] ?? "starttls";
        const username = v.user || undefined;
        const password = v.password || undefined;

        if (!(server && fromAddr && toAddr)) {
          addLog(
            "log-warn",
            "[INT] SMTP test skipped — missing required fields"
          );
          throw new Error("Missing required fields: host, from, or to address");
        }

        addLog(
          "log-info",
          `[INT] Testing SMTP ${server}:${port} (${encryption}) → ${toAddr}…`
        );
        try {
          const result = await testSmtpConnection(
            server,
            port,
            fromAddr,
            toAddr,
            encryption,
            username,
            password
          );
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
        if (!(instance && username && password)) {
          addLog(
            "log-warn",
            "[INT] ServiceNow test skipped — missing required fields"
          );
          throw new Error(
            "Missing required fields: instance URL, username, or password"
          );
        }
        addLog("log-info", `[INT] Testing ServiceNow ${instance}…`);
        try {
          const result = await testServicenowConnection(
            instance,
            username,
            password
          );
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
        if (!(jiraUrl && email && token)) {
          addLog(
            "log-warn",
            "[INT] Jira test skipped — missing required fields"
          );
          throw new Error(
            "Missing required fields: Jira URL, email, or API token"
          );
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

      if (id === "snipeit") {
        const url = v.url;
        const token = v.token;
        if (!(url && token)) {
          addLog(
            "log-warn",
            "[INT] Snipe-IT test skipped — missing required fields"
          );
          throw new Error("Missing required fields: Snipe-IT URL or API Token");
        }
        addLog("log-info", `[INT] Testing Snipe-IT ${url}…`);
        try {
          const { cmdbTestConnection } = await import("@/lib/tauri-commands");
          const result = await cmdbTestConnection("snipeit", url, token);
          addLog("log-ok", `[INT] Snipe-IT test succeeded: ${result}`);
          return true;
        } catch (e) {
          addLog("log-err", `[INT] Snipe-IT test failed: ${String(e)}`);
          throw e;
        }
      }

      return false;
    },
    [integrations, addLog]
  );

  const connectedCount = integrations.filter(
    (i) => i.state === "connected"
  ).length;

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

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
