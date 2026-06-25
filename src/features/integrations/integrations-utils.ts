import type { AppConfig } from "@/lib/tauri-commands";
import type { IntegrationConfig, IntegrationId } from "./integrations-types";

export const DEFAULT_VALUES: Record<IntegrationId, Record<string, string>> = {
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
  snipeit: {
    url: "https://snipeit.corp.local",
    modelId: "1",
    statusId: "1",
  },
};

export const WORKING_IDS: Set<IntegrationId> = new Set([
  "smtp",
  "servicenow",
  "jira",
  "snipeit",
]);

export const INTEGRATION_DEFS: Omit<
  IntegrationConfig,
  "state" | "values" | "isWorking"
>[] = [
  {
    id: "smtp",
    name: "Email / SMTP",
    description: "Send ticket notifications and log reports via email",
    icon: "📧",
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
  },
  {
    id: "servicenow",
    name: "ServiceNow",
    description: "Create and manage incidents in ServiceNow ITSM",
    icon: "🎫",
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
  },
  {
    id: "jira",
    name: "Jira Service Management",
    description: "Create tickets in Jira Service Management",
    icon: "🎯",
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
  },
  {
    id: "zendesk",
    name: "Zendesk",
    description: "Create support tickets in Zendesk",
    icon: "📋",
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
  },
  {
    id: "slack",
    name: "Slack",
    description: "Send fix notifications to a Slack channel",
    icon: "💬",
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
  },
  {
    id: "teams",
    name: "Microsoft Teams",
    description: "Send alerts to a Teams channel via webhook",
    icon: "🔔",
    fields: [
      {
        key: "webhook",
        label: "Webhook URL",
        type: "text",
        placeholder: "https://outlook.office.com/webhook/…",
        required: true,
      },
    ],
  },
  {
    id: "llm",
    name: "AI / LLM Provider",
    description:
      "Configure the AI provider for diagnostics — see Settings → AI Provider",
    icon: "🤖",
    fields: [],
  },
];

/** Load SMTP config values from AppConfig, optionally decrypting passwords from vault. */
export async function configToValues(
  cfg: AppConfig,
  vaultGetSecret?: (key: string) => Promise<string | null>
): Promise<Record<string, string>> {
  const v: Record<string, string> = {};
  if (cfg.smtpServer) {
    v.host = cfg.smtpServer;
  }
  if (cfg.smtpPort !== undefined) {
    v.port = String(cfg.smtpPort);
  }
  if (cfg.smtpFrom) {
    v.from = cfg.smtpFrom;
  }
  if (cfg.smtpToAddr) {
    v.to = cfg.smtpToAddr;
  }
  if (cfg.smtpUsername) {
    v.user = cfg.smtpUsername;
  }
  if (cfg.smtpUseTls !== undefined) {
    v.tls = cfg.smtpUseTls ? "SSL/TLS" : "STARTTLS";
  }
  if (cfg.smtpPort && (cfg.smtpPort === 25 || cfg.smtpPort === 1025)) {
    v.tls = "None";
  }
  // Load password from vault if available
  if (vaultGetSecret) {
    try {
      const pw = await vaultGetSecret("smtp_password");
      if (pw) {
        v.password = pw;
      }
    } catch {
      /* vault locked or unavailable */
    }
  }
  return v;
}

/** Load ServiceNow config values from AppConfig, optionally decrypting passwords from vault. */
export async function configToSnowValues(
  cfg: AppConfig,
  vaultGetSecret?: (key: string) => Promise<string | null>
): Promise<Record<string, string>> {
  const v: Record<string, string> = {};
  if (cfg.snowInstance) {
    v.instance = cfg.snowInstance;
  }
  if (cfg.snowUsername) {
    v.user = cfg.snowUsername;
  }
  if (cfg.snowCategory) {
    v.category = cfg.snowCategory;
  }
  // Load password from vault if available
  if (vaultGetSecret) {
    try {
      const pw = await vaultGetSecret("snow_password");
      if (pw) {
        v.password = pw;
      }
    } catch {
      /* vault locked or unavailable */
    }
  }
  return v;
}

/** Load Jira config values from AppConfig, optionally decrypting token from vault. */
export async function configToJiraValues(
  cfg: AppConfig,
  vaultGetSecret?: (key: string) => Promise<string | null>
): Promise<Record<string, string>> {
  const v: Record<string, string> = {};
  if (cfg.jiraUrl) {
    v.url = cfg.jiraUrl;
  }
  if (cfg.jiraEmail) {
    v.email = cfg.jiraEmail;
  }
  if (cfg.jiraProject) {
    v.project = cfg.jiraProject;
  }
  // Load token from vault if available
  if (vaultGetSecret) {
    try {
      const token = await vaultGetSecret("jira_token");
      if (token) {
        v.token = token;
      }
    } catch {
      /* vault locked or unavailable */
    }
  }
  return v;
}

export function valuesToSmtpConfig(values: Record<string, string>): AppConfig {
  const cfg: AppConfig = {};
  if (values.host) {
    cfg.smtpServer = values.host;
  }
  if (values.port) {
    cfg.smtpPort = Number(values.port) || undefined;
  }
  if (values.from) {
    cfg.smtpFrom = values.from;
  }
  if (values.to) {
    cfg.smtpToAddr = values.to;
  }
  if (values.user) {
    cfg.smtpUsername = values.user;
  }
  if (values.tls) {
    cfg.smtpUseTls = values.tls === "SSL/TLS";
  }
  return cfg;
}

export function valuesToSnowConfig(values: Record<string, string>): AppConfig {
  const cfg: AppConfig = {};
  if (values.instance) {
    cfg.snowInstance = values.instance;
  }
  if (values.user) {
    cfg.snowUsername = values.user;
  }
  if (values.password) {
    cfg.snowPassword = values.password;
  }
  if (values.category) {
    cfg.snowCategory = values.category;
  }
  return cfg;
}

export function valuesToJiraConfig(values: Record<string, string>): AppConfig {
  const cfg: AppConfig = {};
  if (values.url) {
    cfg.jiraUrl = values.url;
  }
  if (values.email) {
    cfg.jiraEmail = values.email;
  }
  if (values.token) {
    cfg.jiraToken = values.token;
  }
  if (values.project) {
    cfg.jiraProject = values.project;
  }
  return cfg;
}

/** Load Snipe-IT config values from AppConfig, optionally decrypting token from vault. */
export async function configToSnipeitValues(
  cfg: AppConfig,
  vaultGetSecret?: (key: string) => Promise<string | null>
): Promise<Record<string, string>> {
  const v: Record<string, string> = {};
  if (cfg.cmdbUrl) {
    v.url = cfg.cmdbUrl;
  }
  if (cfg.cmdbModelId) {
    v.modelId = cfg.cmdbModelId;
  }
  if (cfg.cmdbStatusId) {
    v.statusId = cfg.cmdbStatusId;
  }
  // Load token from vault if available
  if (vaultGetSecret) {
    try {
      const token = await vaultGetSecret("cmdb_api_token");
      if (token) {
        v.token = token;
      }
    } catch {
      /* vault locked or unavailable */
    }
  }
  return v;
}

export function valuesToSnipeitConfig(values: Record<string, string>): AppConfig {
  const cfg: AppConfig = {};
  cfg.cmdbType = "snipeit";
  if (values.url) {
    cfg.cmdbUrl = values.url;
  }
  if (values.modelId) {
    cfg.cmdbModelId = values.modelId;
  }
  if (values.statusId) {
    cfg.cmdbStatusId = values.statusId;
  }
  if (values.token) {
    cfg.cmdbApiToken = values.token;
  }
  return cfg;
}
