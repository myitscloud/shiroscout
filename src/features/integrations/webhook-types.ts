// ─── Webhook Types ────────────────────────────────────────────

export interface CustomWebhookConfig {
  id: string;
  name: string;
  url: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  headers: { key: string; value: string }[];
  bodyTemplate: string;
  contentType: string;
  timeoutSecs: number;
  enabled: boolean;
}

export interface WebhookResult {
  success: boolean;
  statusCode: number;
  responseBody: string;
  durationMs: number;
  error?: string;
}