// ─── Webhook Types ────────────────────────────────────────────

export interface CustomWebhookConfig {
  bodyTemplate: string;
  contentType: string;
  enabled: boolean;
  headers: { key: string; value: string }[];
  id: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  name: string;
  timeoutSecs: number;
  url: string;
}

export interface WebhookResult {
  durationMs: number;
  error?: string;
  responseBody: string;
  statusCode: number;
  success: boolean;
}
