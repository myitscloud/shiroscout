import { runPs } from "@/lib/tauri-commands";
import type { CustomWebhookConfig, WebhookResult } from "./webhook-types";

// ─── Webhook Utilities ────────────────────────────────────────

export function createDefaultWebhook(): CustomWebhookConfig {
  return {
    id: crypto.randomUUID?.() ?? `wh-${Date.now()}`,
    name: "New Webhook",
    url: "",
    method: "POST",
    headers: [{ key: "Content-Type", value: "application/json" }],
    bodyTemplate: JSON.stringify(
      {
        event: "shiroscout_alert",
        machine: "{{pcName}}",
        timestamp: "{{timestamp}}",
        message: "{{message}}",
      },
      null,
      2,
    ),
    contentType: "application/json",
    timeoutSecs: 30,
    enabled: true,
  };
}

function escapePsStr(s: string): string {
  return s.replace(/["\\]/g, "`$&");
}

/**
 * Send a webhook request via PowerShell's Invoke-RestMethod.
 */
export async function sendWebhook(
  config: CustomWebhookConfig,
  variables: Record<string, string>,
): Promise<WebhookResult> {
  // Replace template variables
  let body = config.bodyTemplate;
  for (const [key, val] of Object.entries(variables)) {
    body = body.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), val);
  }

  // Build headers PowerShell block
  const headerEntries = config.headers
    .filter((h) => h.key.trim())
    .map((h) => `"${escapePsStr(h.key)}" = "${escapePsStr(h.value)}"`)
    .join("; ");

  const psScript = `
$params = @{
  Uri = "${escapePsStr(config.url)}"
  Method = "${config.method}"
  ContentType = "${escapePsStr(config.contentType)}"
  Body = @'
${body}
'@
  TimeoutSec = ${config.timeoutSecs}
  UseBasicParsing = $true
}

${headerEntries ? `$params.Headers = @{ ${headerEntries} }` : ""}

try {
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $response = Invoke-RestMethod @params -ErrorAction Stop
  $sw.Stop()
  $bodyOut = if ($response -is [string]) { $response } else { ($response | ConvertTo-Json -Compress -Depth 5) }
  [PSCustomObject]@{
    success = $true
    statusCode = 200
    responseBody = $bodyOut
    durationMs = [int]$sw.ElapsedMilliseconds
  } | ConvertTo-Json -Compress
} catch {
  $sw.Stop()
  $statusCode = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
  [PSCustomObject]@{
    success = $false
    statusCode = $statusCode
    responseBody = $_.Exception.Message
    durationMs = [int]$sw.ElapsedMilliseconds
    error = $_.Exception.Message
  } | ConvertTo-Json -Compress
}
`.trim();

  const result = await runPs(psScript, undefined, config.timeoutSecs + 10);
  if (!result.success || !result.stdout) {
    return {
      success: false,
      statusCode: 0,
      responseBody: result.stderr || "PowerShell execution failed",
      durationMs: result.duration_ms,
      error: result.stderr || "PowerShell execution failed",
    };
  }

  try {
    return JSON.parse(result.stdout.trim());
  } catch {
    return {
      success: false,
      statusCode: 0,
      responseBody: result.stdout,
      durationMs: result.duration_ms,
      error: "Failed to parse webhook response",
    };
  }
}