// ─── Webhook Feature Types ─────────────────────────────────────

export type WebhookMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface WebhookHeader {
  key: string;
  value: string;
}

export interface StoredWebhook {
  authPassword: string | null;
  authToken: string | null;
  authType: string; // "none" | "basic" | "bearer"
  authUsername: string | null;
  enabled: boolean;
  headers: Record<string, string>;
  id: string;
  method: string;
  name: string;
  templateId: string | null;
  url: string;
}

export interface WebhookTestResult {
  body: string;
  error: string | null;
  statusCode: number;
  success: boolean;
}

export interface WebhookSendInput {
  authPassword?: string | null;
  authToken?: string | null;
  authType: string;
  authUsername?: string | null;
  headers: Record<string, string>;
  method: string;
  payload: string;
  url: string;
}

/** Variable definition for template insertion buttons */
export interface TemplateVariable {
  description?: string;
  label: string;
  value: string;
}

/** Default template variables available for webhook body templates */
export const DEFAULT_TEMPLATE_VARIABLES: TemplateVariable[] = [
  {
    label: "PC Name",
    value: "{{pcName}}",
    description: "Target computer name",
  },
  {
    label: "Timestamp",
    value: "{{timestamp}}",
    description: "Current date/time",
  },
  { label: "Message", value: "{{message}}", description: "Alert message text" },
  {
    label: "Ticket ID",
    value: "{{ticketId}}",
    description: "ShiroScout ticket ID",
  },
  {
    label: "Subject",
    value: "{{subject}}",
    description: "Ticket subject line",
  },
  {
    label: "Priority",
    value: "{{priority}}",
    description: "Ticket priority level",
  },
  {
    label: "Technician",
    value: "{{technician}}",
    description: "Current technician name",
  },
  {
    label: "Findings",
    value: "{{findings}}",
    description: "AI findings summary",
  },
  { label: "Fixes", value: "{{fixes}}", description: "Applied fixes list" },
  { label: "Body", value: "{{body}}", description: "Full ticket body" },
];
