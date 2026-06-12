// src/features/integrations/custom-webhook.tsx
//
// Custom Webhook Support — configure arbitrary HTTP webhooks with
// custom URL, method, headers, and body template.
// Phase 3 — Item 3 (Custom Webhook Support)

import { useState, useCallback } from "react";
import { ss } from "@/features/shell/theme";
import { useEnvironment } from "@/features/environment/use-environment";
import { runPs } from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────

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

// ─── Default config ───────────────────────────────────────────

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

// ─── PowerShell webhook sender ────────────────────────────────

/**
 * Send a webhook request via PowerShell's Invoke-RestMethod.
 * Returns parsed result.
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

function escapePsStr(s: string): string {
  return s.replace(/["\\]/g, "`$&");
}

// ─── Webhook card component ───────────────────────────────────

interface WebhookCardProps {
  config: CustomWebhookConfig;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onToggle: (id: string) => void;
  onTest: (id: string) => void;
  testing: boolean;
  testResult: WebhookResult | null;
}

function WebhookCard({
  config,
  onEdit,
  onDelete,
  onToggle,
  onTest,
  testing,
  testResult,
}: WebhookCardProps) {
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${config.enabled ? ss.border : ss.borderSubtle}`,
        borderRadius: 8,
        padding: 16,
        opacity: config.enabled ? 1 : 0.6,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg
            fill="none"
            height="16"
            stroke={config.enabled ? ss.accentBlue : ss.textMuted}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="16"
          >
            <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
          </svg>
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: config.enabled ? ss.textPrimary : ss.textMuted,
            }}
          >
            {config.name}
          </span>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          <button
            onClick={() => onToggle(config.id)}
            style={{
              width: 36,
              height: 20,
              borderRadius: 10,
              background: config.enabled ? ss.ledGreen : ss.bgActive,
              border: "none",
              cursor: "pointer",
              position: "relative",
              transition: "background .2s",
            }}
            title={config.enabled ? "Disable" : "Enable"}
          >
            <div
              style={{
                position: "absolute",
                top: 2,
                left: config.enabled ? 18 : 2,
                width: 16,
                height: 16,
                borderRadius: "50%",
                background: "white",
                transition: "left .2s",
                boxShadow: "0 1px 3px rgba(0,0,0,.3)",
              }}
            />
          </button>
        </div>
      </div>

      {/* URL */}
      <div
        style={{
          fontFamily: ss.fontMono,
          fontSize: 10,
          color: ss.textMuted,
          marginBottom: 8,
          wordBreak: "break-all",
        }}
      >
        {config.method}{" "}
        <span style={{ color: ss.accentBlue }}>{config.url || "(no URL set)"}</span>
      </div>

      {/* Headers preview */}
      {config.headers.filter((h) => h.key).length > 0 && (
        <div
          style={{
            fontSize: 10,
            color: ss.textSecondary,
            marginBottom: 8,
            fontFamily: ss.fontMono,
          }}
        >
          {config.headers
            .filter((h) => h.key)
            .map((h) => `${h.key}: ${h.value}`)
            .join(" · ")}
        </div>
      )}

      {/* Test result */}
      {testResult && (
        <div
          style={{
            padding: "6px 10px",
            borderRadius: 5,
            marginBottom: 8,
            fontSize: 10,
            fontFamily: ss.fontMono,
            background: testResult.success ? ss.badgeOkBg : ss.badgeErrBg,
            border: `1px solid ${testResult.success ? "rgba(63,185,80,.25)" : "rgba(248,81,73,.25)"}`,
            color: testResult.success ? ss.badgeOk : ss.badgeErr,
          }}
        >
          {testResult.success
            ? `✓ ${testResult.statusCode} — ${testResult.durationMs}ms`
            : `✖ ${testResult.error || `HTTP ${testResult.statusCode}`} — ${testResult.durationMs}ms`}
        </div>
      )}

      {/* Actions */}
      <div style={{ display: "flex", gap: 6 }}>
        <button
          onClick={() => onEdit(config.id)}
          style={{
            flex: 1,
            padding: "5px",
            borderRadius: 5,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            color: ss.textSecondary,
            fontSize: 10,
            cursor: "pointer",
            fontFamily: ss.fontUI,
          }}
        >
          Edit
        </button>
        <button
          disabled={testing || !config.url}
          onClick={() => onTest(config.id)}
          style={{
            flex: 1,
            padding: "5px",
            borderRadius: 5,
            background: config.url ? ss.accentBlueBg : ss.bgRaised,
            border: `1px solid ${config.url ? ss.accentBlueBorder : ss.border}`,
            color: config.url ? ss.accentBlue : ss.textMuted,
            fontSize: 10,
            cursor: testing || !config.url ? "not-allowed" : "pointer",
            fontFamily: ss.fontUI,
            opacity: testing || !config.url ? 0.5 : 1,
          }}
        >
          {testing ? "Testing…" : "Test"}
        </button>
        <button
          onClick={() => onDelete(config.id)}
          style={{
            padding: "5px 8px",
            borderRadius: 5,
            background: "none",
            border: `1px solid ${ss.border}`,
            color: ss.textMuted,
            fontSize: 10,
            cursor: "pointer",
            fontFamily: ss.fontUI,
          }}
          title="Delete webhook"
        >
          🗑
        </button>
      </div>
    </div>
  );
}

// ─── Webhook editor modal ─────────────────────────────────────

interface WebhookEditorProps {
  config: CustomWebhookConfig;
  onSave: (config: CustomWebhookConfig) => void;
  onClose: () => void;
}

function WebhookEditor({ config, onSave, onClose }: WebhookEditorProps) {
  const [name, setName] = useState(config.name);
  const [url, setUrl] = useState(config.url);
  const [method, setMethod] = useState(config.method);
  const [contentType, setContentType] = useState(config.contentType);
  const [timeoutSecs, setTimeoutSecs] = useState(config.timeoutSecs);
  const [headers, setHeaders] = useState<{ key: string; value: string }[]>(
    config.headers.length > 0 ? config.headers : [{ key: "", value: "" }],
  );
  const [bodyTemplate, setBodyTemplate] = useState(config.bodyTemplate);

  function addHeader() {
    setHeaders((p) => [...p, { key: "", value: "" }]);
  }

  function updateHeader(idx: number, field: "key" | "value", val: string) {
    setHeaders((p) => p.map((h, i) => (i === idx ? { ...h, [field]: val } : h)));
  }

  function removeHeader(idx: number) {
    setHeaders((p) => p.filter((_, i) => i !== idx));
  }

  function handleSave() {
    onSave({
      ...config,
      name: name || "Unnamed Webhook",
      url,
      method,
      contentType,
      timeoutSecs: Math.max(5, Math.min(120, timeoutSecs)),
      headers: headers.filter((h) => h.key.trim()),
      bodyTemplate,
    });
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
          width: 600,
          maxHeight: "88vh",
          overflowY: "auto",
          boxShadow: "0 20px 60px rgba(0,0,0,.6)",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "16px 20px",
            borderBottom: `1px solid ${ss.border}`,
          }}
        >
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>
              Edit Webhook
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Configure custom HTTP webhook endpoint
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
            }}
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div
          style={{
            padding: "16px 20px",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {/* Name */}
          <div>
            <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>
              Webhook Name <span style={{ color: ss.badgeErr }}>*</span>
            </div>
            <input
              onChange={(e) => setName(e.target.value)}
              placeholder="My Webhook"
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
                boxSizing: "border-box",
              }}
              value={name}
            />
          </div>

          {/* URL + Method row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 10 }}>
            <div>
              <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>
                Webhook URL <span style={{ color: ss.badgeErr }}>*</span>
              </div>
              <input
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://hooks.example.com/alert"
                style={{
                  width: "100%",
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  padding: "7px 10px",
                  color: ss.textPrimary,
                  fontSize: 12,
                  fontFamily: ss.fontMono,
                  outline: "none",
                  boxSizing: "border-box",
                }}
                value={url}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>
                Method
              </div>
              <select
                onChange={(e) => setMethod(e.target.value as typeof method)}
                style={{
                  width: "100%",
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  padding: "7px 10px",
                  color: ss.textPrimary,
                  fontSize: 12,
                  fontFamily: ss.fontMono,
                  outline: "none",
                }}
                value={method}
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>
            </div>
          </div>

          {/* Content Type + Timeout */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 10 }}>
            <div>
              <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>
                Content-Type
              </div>
              <input
                onChange={(e) => setContentType(e.target.value)}
                placeholder="application/json"
                style={{
                  width: "100%",
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  padding: "7px 10px",
                  color: ss.textPrimary,
                  fontSize: 12,
                  fontFamily: ss.fontMono,
                  outline: "none",
                  boxSizing: "border-box",
                }}
                value={contentType}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>
                Timeout (s)
              </div>
              <input
                onChange={(e) => setTimeoutSecs(Number(e.target.value) || 30)}
                style={{
                  width: "100%",
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  padding: "7px 10px",
                  color: ss.textPrimary,
                  fontSize: 12,
                  fontFamily: ss.fontMono,
                  outline: "none",
                  boxSizing: "border-box",
                }}
                type="number"
                value={timeoutSecs}
              />
            </div>
          </div>

          {/* Headers */}
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 6,
              }}
            >
              <span style={{ fontSize: 11, color: ss.textSecondary }}>Headers</span>
              <button
                onClick={addHeader}
                style={{
                  padding: "2px 8px",
                  borderRadius: 4,
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  color: ss.textSecondary,
                  fontSize: 10,
                  cursor: "pointer",
                  fontFamily: ss.fontUI,
                }}
              >
                + Add Header
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {headers.map((h, i) => (
                <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input
                    onChange={(e) => updateHeader(i, "key", e.target.value)}
                    placeholder="Header name"
                    style={{
                      flex: 1,
                      background: ss.bgRaised,
                      border: `1px solid ${ss.border}`,
                      borderRadius: 5,
                      padding: "5px 8px",
                      color: ss.textPrimary,
                      fontSize: 11,
                      fontFamily: ss.fontMono,
                      outline: "none",
                    }}
                    value={h.key}
                  />
                  <input
                    onChange={(e) => updateHeader(i, "value", e.target.value)}
                    placeholder="Value"
                    style={{
                      flex: 2,
                      background: ss.bgRaised,
                      border: `1px solid ${ss.border}`,
                      borderRadius: 5,
                      padding: "5px 8px",
                      color: ss.textPrimary,
                      fontSize: 11,
                      fontFamily: ss.fontMono,
                      outline: "none",
                    }}
                    value={h.value}
                  />
                  <button
                    onClick={() => removeHeader(i)}
                    style={{
                      background: "none",
                      border: "none",
                      color: ss.textMuted,
                      cursor: "pointer",
                      fontSize: 14,
                      padding: "2px 4px",
                    }}
                    title="Remove header"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Body template */}
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 6,
              }}
            >
              <span style={{ fontSize: 11, color: ss.textSecondary }}>
                Body Template
              </span>
              <span style={{ fontSize: 9, color: ss.textMuted, fontFamily: ss.fontMono }}>
                {"{{pcName}} {{timestamp}} {{message}}"}
              </span>
            </div>
            <textarea
              onChange={(e) => setBodyTemplate(e.target.value)}
              placeholder='{"event": "alert", "message": "{{message}}"}'
              rows={8}
              style={{
                width: "100%",
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 6,
                padding: "10px",
                color: ss.textPrimary,
                fontSize: 11,
                fontFamily: ss.fontMono,
                outline: "none",
                resize: "vertical",
                boxSizing: "border-box",
                lineHeight: 1.5,
              }}
              value={bodyTemplate}
            />
          </div>
        </div>

        {/* Footer */}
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
            onClick={handleSave}
            style={{
              padding: "7px 20px",
              borderRadius: 6,
              background: ss.accentBlueBg,
              border: `1px solid ${ss.accentBlueBorder}`,
              color: ss.accentBlue,
              fontSize: 11,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              fontWeight: 600,
            }}
          >
            Save Webhook
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Custom Webhooks page ────────────────────────────────

export default function CustomWebhooks() {
  const { addLog } = useEnvironment();
  const [webhooks, setWebhooks] = useState<CustomWebhookConfig[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, WebhookResult>>({});

  const editingWebhook = webhooks.find((w) => w.id === editingId);

  // ── Add new webhook ─────────────────────────────────────────
  function handleAdd() {
    const wh = createDefaultWebhook();
    setWebhooks((p) => [...p, wh]);
    setEditingId(wh.id);
    addLog("log-info", "[WEBHOOK] New custom webhook created");
  }

  // ── Save webhook ────────────────────────────────────────────
  const handleSave = useCallback(
    (config: CustomWebhookConfig) => {
      setWebhooks((p) => p.map((w) => (w.id === config.id ? config : w)));
      setEditingId(null);
      addLog("log-ok", `[WEBHOOK] Webhook "${config.name}" saved`);
    },
    [addLog],
  );

  // ── Delete webhook ──────────────────────────────────────────
  const handleDelete = useCallback(
    (id: string) => {
      const wh = webhooks.find((w) => w.id === id);
      setWebhooks((p) => p.filter((w) => w.id !== id));
      setTestResults((p) => {
        const next = { ...p };
        delete next[id];
        return next;
      });
      if (wh) addLog("log-info", `[WEBHOOK] Webhook "${wh.name}" deleted`);
    },
    [webhooks, addLog],
  );

  // ── Toggle enable ───────────────────────────────────────────
  const handleToggle = useCallback(
    (id: string) => {
      setWebhooks((p) =>
        p.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)),
      );
      const wh = webhooks.find((w) => w.id === id);
      if (wh) {
        addLog(
          "log-info",
          `[WEBHOOK] Webhook "${wh.name}" ${wh.enabled ? "disabled" : "enabled"}`,
        );
      }
    },
    [webhooks, addLog],
  );

  // ── Test webhook ────────────────────────────────────────────
  const handleTest = useCallback(
    async (id: string) => {
      const wh = webhooks.find((w) => w.id === id);
      if (!wh || !wh.url) return;

      setTestingId(id);
      addLog("log-info", `[WEBHOOK] Testing "${wh.name}" → ${wh.url}`);

      try {
        const result = await sendWebhook(wh, {
          pcName: "TEST-PC",
          timestamp: new Date().toISOString(),
          message: "ShiroScout webhook test — ignore if received",
        });
        setTestResults((p) => ({ ...p, [id]: result }));
        addLog(
          result.success ? "log-ok" : "log-err",
          `[WEBHOOK] Test "${wh.name}": ${result.success ? `${result.statusCode} (${result.durationMs}ms)` : result.error || `HTTP ${result.statusCode}`}`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setTestResults((p) => ({
          ...p,
          [id]: {
            success: false,
            statusCode: 0,
            responseBody: msg,
            durationMs: 0,
            error: msg,
          },
        }));
        addLog("log-err", `[WEBHOOK] Test "${wh.name}" failed: ${msg}`);
      } finally {
        setTestingId(null);
      }
    },
    [webhooks, addLog],
  );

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
              <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
            </svg>
            Custom Webhooks
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Configure arbitrary HTTP webhooks with custom headers and body templates ·{" "}
            {webhooks.length} configured
          </div>
        </div>
        <button
          onClick={handleAdd}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "7px 14px",
            borderRadius: 6,
            background: ss.accentBlueBg,
            border: `1px solid ${ss.accentBlueBorder}`,
            color: ss.accentBlue,
            fontSize: 11,
            cursor: "pointer",
            fontFamily: ss.fontUI,
            fontWeight: 600,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="12"
          >
            <line x1="12" x2="12" y1="5" y2="19" />
            <line x1="5" x2="19" y1="12" y2="12" />
          </svg>
          Add Webhook
        </button>
      </div>

      {/* Template variables info */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "8px 14px",
          marginBottom: 14,
          background: ss.badgeInfoBg,
          border: "1px solid rgba(88,166,255,.2)",
          borderRadius: 8,
          fontSize: 11,
          color: ss.badgeInfo,
        }}
      >
        <svg
          fill="none"
          height="14"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="14"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" x2="12" y1="8" y2="12" />
          <line x1="12" x2="12.01" y1="16" y2="16" />
        </svg>
        Use{" "}
        <code
          style={{
            background: ss.bgRaised,
            padding: "1px 5px",
            borderRadius: 3,
            fontFamily: ss.fontMono,
          }}
        >
          {"{{pcName}}"}
        </code>{" "}
        <code
          style={{
            background: ss.bgRaised,
            padding: "1px 5px",
            borderRadius: 3,
            fontFamily: ss.fontMono,
          }}
        >
          {"{{timestamp}}"}
        </code>{" "}
        <code
          style={{
            background: ss.bgRaised,
            padding: "1px 5px",
            borderRadius: 3,
            fontFamily: ss.fontMono,
          }}
        >
          {"{{message}}"}
        </code>{" "}
        in your body template — they will be replaced with real values when triggered.
      </div>

      {/* Empty state */}
      {webhooks.length === 0 && (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            padding: "40px 20px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 14,
            textAlign: "center",
          }}
        >
          <svg
            fill="none"
            height="36"
            stroke={ss.textMuted}
            strokeWidth="1.5"
            viewBox="0 0 24 24"
            width="36"
            style={{ opacity: 0.4 }}
          >
            <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
          </svg>
          <div style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>
            No webhooks configured
          </div>
          <div
            style={{
              fontSize: 12,
              color: ss.textMuted,
              maxWidth: 380,
              lineHeight: 1.7,
            }}
          >
            Create custom HTTP webhooks to send alerts to any endpoint. Supports
            template variables, custom headers, and all HTTP methods.
          </div>
          <button
            onClick={handleAdd}
            style={{
              padding: "7px 16px",
              borderRadius: 6,
              background: ss.accentBlueBg,
              border: `1px solid ${ss.accentBlueBorder}`,
              color: ss.accentBlue,
              fontSize: 11,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              fontWeight: 600,
            }}
          >
            Create Your First Webhook
          </button>
        </div>
      )}

      {/* Webhook grid */}
      {webhooks.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {webhooks.map((wh) => (
            <WebhookCard
              config={wh}
              key={wh.id}
              onDelete={handleDelete}
              onEdit={(id) => setEditingId(id)}
              onTest={handleTest}
              onToggle={handleToggle}
              testResult={testResults[wh.id] ?? null}
              testing={testingId === wh.id}
            />
          ))}
        </div>
      )}

      {/* Editor modal */}
      {editingWebhook && (
        <WebhookEditor
          config={editingWebhook}
          onClose={() => setEditingId(null)}
          onSave={handleSave}
        />
      )}
    </div>
  );
}


