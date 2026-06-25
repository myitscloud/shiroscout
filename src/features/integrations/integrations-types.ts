export type IntegrationId =
  | "smtp"
  | "servicenow"
  | "jira"
  | "zendesk"
  | "slack"
  | "teams"
  | "llm"
  | "snipeit";

export type IntegrationState =
  | "connected"
  | "disconnected"
  | "testing"
  | "error";

export interface ConfigField {
  key: string;
  label: string;
  options?: string[];
  placeholder: string;
  required: boolean;
  type: "text" | "password" | "email" | "number" | "select";
}

export interface IntegrationConfig {
  description: string;
  fields: ConfigField[];
  icon: string;
  id: IntegrationId;
  isWorking: boolean;
  name: string;
  state: IntegrationState;
  values: Record<string, string>;
}
