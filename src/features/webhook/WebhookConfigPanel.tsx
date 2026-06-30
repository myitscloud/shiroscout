// ─── WebhookConfigPanel.tsx ───────────────────────────────────
// Webhook CRUD UI panel with create, edit, delete, test, toggle.
// Integrated with TemplateEditor for body template editing.
// Supports auth types: none, basic, bearer.

import { useCallback, useState } from "react";
import { ss } from "@/features/shell/theme";
import { safeInvoke } from "@/lib/tauri-commands";
import { TemplateEditor } from "./__TemplateEditor";
import {
  DEFAULT_TEMPLATE_VARIABLES,
  type StoredWebhook,
  type WebhookHeader,
  type WebhookTestResult,
} from "./types";

// ─── Helpers ────────────────────────────────────────────────────

function generateId(): string {
  return (
    crypto.randomUUID?.() ??
    `wh-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
}

function defaultWebhook(): StoredWebhook {
  return {
    id: generateId(),
    name: "New Webhook",
    url: "",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    authType: "none",
    authUsername: null,
    authPassword: null,
    authToken: null,
    templateId: null,
    enabled: true,
  };
}

function headersToArray(headers: Record<string, string>): WebhookHeader[] {
  return Object.entries(headers).map(([key, value]) => ({ key, value }));
}

function headersToRecord(arr: WebhookHeader[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const h of arr) {
    if (h.key.trim()) {
      result[h.key.trim()] = h.value;
    }
  }
  return result;
}

/** Parse the backend template_id into a body template string */
function bodyTemplateFromWebhook(wh: StoredWebhook): string {
  if (wh.templateId) {
    try {
      const parsed = JSON.parse(wh.templateId);
      if (typeof parsed === "object" && parsed !== null) {
        return JSON.stringify(parsed, null, 2);
      }
    } catch {
      return wh.templateId;
    }
  }
  return JSON.stringify(
    {
      event: "shiroscout_ticket",
      machine: "{{pcName}}",
      timestamp: "{{timestamp}}",
      ticket: {
        id: "{{ticketId}}",
        subject: "{{subject}}",
        priority: "{{priority}}",
        technician: "{{technician}}",
      },
      findings: "{{findings}}",
      message: "{{message}}",
    },
    null,
    2
  );
}

/** Convert body template string back to template_id (store as string) */
function bodyTemplateToTemplateId(body: string): string {
  return body;
}

// ─── Sub-components ─────────────────────────────────────────────

function AuthSection({
  authType,
  authUsername,
  authPassword,
  authToken,
  onChange,
}: {
  authType: string;
  authUsername: string | null;
  authPassword: string | null;
  authToken: string | null;
  onChange: (patch: Partial<StoredWebhook>) => void;
}) {
  return (
    <div>
      <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 6 }}>
        Authentication
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <select
          aria-label="Authentication type"
          onChange={(e) => onChange({ authType: e.target.value })}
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
          value={authType}
        >
          <option value="none">No Authentication</option>
          <option value="basic">Basic Auth</option>
          <option value="bearer">Bearer Token</option>
        </select>

        {authType === "basic" && (
          <div
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}
          >
            <input
              aria-label="Basic auth username"
              onChange={(e) =>
                onChange({ authUsername: e.target.value || null })
              }
              placeholder="Username"
              style={{
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 5,
                padding: "5px 8px",
                color: ss.textPrimary,
                fontSize: 11,
                fontFamily: ss.fontMono,
                outline: "none",
              }}
              value={authUsername ?? ""}
            />
            <input
              aria-label="Basic auth password"
              onChange={(e) =>
                onChange({ authPassword: e.target.value || null })
              }
              placeholder="Password"
              style={{
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 5,
                padding: "5px 8px",
                color: ss.textPrimary,
                fontSize: 11,
                fontFamily: ss.fontMono,
                outline: "none",
              }}
              type="password"
              value={authPassword ?? ""}
            />
          </div>
        )}

        {authType === "bearer" && (
          <input
            aria-label="Bearer token"
            onChange={(e) => onChange({ authToken: e.target.value || null })}
            placeholder="Bearer token"
            style={{
              width: "100%",
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              borderRadius: 5,
              padding: "5px 8px",
              color: ss.textPrimary,
              fontSize: 11,
              fontFamily: ss.fontMono,
              outline: "none",
              boxSizing: "border-box",
            }}
            type="password"
            value={authToken ?? ""}
          />
        )}
      </div>
    </div>
  );
}

function HeaderEditor({
  headers,
  onChange,
}: {
  headers: WebhookHeader[];
  onChange: (headers: WebhookHeader[]) => void;
}) {
  function addHeader() {
    onChange([...headers, { key: "", value: "" }]);
  }

  function updateHeader(idx: number, field: "key" | "value", val: string) {
    onChange(headers.map((h, i) => (i === idx ? { ...h, [field]: val } : h)));
  }

  function removeHeader(idx: number) {
    onChange(headers.filter((_, i) => i !== idx));
  }

  return (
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
          <div
            key={i}
            style={{ display: "flex", gap: 6, alignItems: "center" }}
          >
            <input
              aria-label={`Header ${i + 1} name`}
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
              aria-label={`Header ${i + 1} value`}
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
              aria-label={`Remove header ${i + 1}`}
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
        {headers.length === 0 && (
          <div
            style={{ fontSize: 10, color: ss.textMuted, fontStyle: "italic" }}
          >
            No custom headers
          </div>
        )}
      </div>
    </div>
  );
}

// ─── WebhookCard (single webhook display) ─────────────────────

interface WebhookCardProps {
  isTesting: boolean;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void;
  onTest: (id: string) => Promise<void>;
  onToggle: (id: string) => void;
  testResult: WebhookTestResult | null;
  webhook: StoredWebhook;
}

function WebhookCard({
  webhook,
  onEdit,
  onDelete,
  onToggle,
  onTest,
  isTesting,
  testResult,
}: WebhookCardProps) {
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: "12px 14px",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        opacity: webhook.enabled ? 1 : 0.5,
      }}
    >
      {/* Top row: name + toggle */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: webhook.enabled ? ss.ledGreen : ss.textMuted,
              boxShadow: webhook.enabled
                ? `0 0 5px ${ss.ledGreenGlow}`
                : "none",
              flexShrink: 0,
            }}
          />
          <span
            style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary }}
          >
            {webhook.name}
          </span>
        </div>
        <button
          aria-label={webhook.enabled ? "Disable webhook" : "Enable webhook"}
          onClick={() => onToggle(webhook.id)}
          style={{
            width: 32,
            height: 18,
            borderRadius: 9,
            background: webhook.enabled ? ss.ledGreen : ss.bgActive,
            border: "none",
            cursor: "pointer",
            position: "relative",
            transition: "background .2s",
            flexShrink: 0,
          }}
          title={webhook.enabled ? "Disable webhook" : "Enable webhook"}
        >
          <div
            style={{
              position: "absolute",
              top: 2,
              left: webhook.enabled ? 15 : 2,
              width: 14,
              height: 14,
              borderRadius: "50%",
              background: "white",
              transition: "left .2s",
              boxShadow: "0 1px 3px rgba(0,0,0,.3)",
            }}
          />
        </button>
      </div>

      {/* URL */}
      <div
        style={{
          fontSize: 10,
          color: ss.textMuted,
          fontFamily: ss.fontMono,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
        title={webhook.url || "No URL configured"}
      >
        {webhook.method} {webhook.url || "No URL configured"}
      </div>

      {/* Auth type badge */}
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <span
          style={{
            fontSize: 9,
            padding: "1px 6px",
            borderRadius: 3,
            background:
              webhook.authType === "none" ? ss.bgRaised : ss.badgeInfoBg,
            color: webhook.authType === "none" ? ss.textMuted : ss.badgeInfo,
            fontFamily: ss.fontMono,
          }}
        >
          {webhook.authType === "basic"
            ? "Basic Auth"
            : webhook.authType === "bearer"
              ? "Bearer"
              : "No Auth"}
        </span>
      </div>

      {/* Actions */}
      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
        <button
          onClick={() => onEdit(webhook.id)}
          style={{
            padding: "4px 10px",
            borderRadius: 5,
            background: ss.accentBlueBg,
            border: `1px solid ${ss.accentBlueBorder}`,
            color: ss.accentBlue,
            fontSize: 10,
            cursor: "pointer",
            fontFamily: ss.fontUI,
            fontWeight: 600,
          }}
        >
          Edit
        </button>
        <button
          disabled={isTesting}
          onClick={() => onTest(webhook.id)}
          style={{
            padding: "4px 10px",
            borderRadius: 5,
            background: isTesting ? ss.bgRaised : ss.badgeOkBg,
            border: `1px solid ${isTesting ? ss.border : "rgba(63,185,80,.25)"}`,
            color: isTesting ? ss.textMuted : ss.badgeOk,
            fontSize: 10,
            cursor: isTesting ? "wait" : "pointer",
            fontFamily: ss.fontUI,
            fontWeight: 600,
          }}
        >
          {isTesting ? "Testing…" : "Test"}
        </button>
        <button
          onClick={() => onDelete(webhook.id)}
          style={{
            padding: "4px 10px",
            borderRadius: 5,
            background: "none",
            border: `1px solid ${ss.border}`,
            color: ss.badgeErr,
            fontSize: 10,
            cursor: "pointer",
            fontFamily: ss.fontUI,
          }}
        >
          Delete
        </button>
      </div>

      {/* Test result */}
      {testResult && (
        <div
          style={{
            padding: "6px 8px",
            borderRadius: 5,
            background: testResult.success ? ss.badgeOkBg : ss.badgeErrBg,
            border: `1px solid ${testResult.success ? "rgba(63,185,80,.25)" : "rgba(248,81,73,.3)"}`,
            fontSize: 10,
            color: testResult.success ? ss.badgeOk : ss.badgeErr,
            fontFamily: ss.fontMono,
            wordBreak: "break-word",
          }}
        >
          {testResult.success
            ? `✓ HTTP ${testResult.statusCode}`
            : `✗ ${testResult.error || `HTTP ${testResult.statusCode}`}`}
          {testResult.body && (
            <div
              style={{
                marginTop: 4,
                fontSize: 9,
                color: ss.textMuted,
                maxHeight: 60,
                overflow: "hidden",
              }}
            >
              {testResult.body.slice(0, 200)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── WebhookEditModal ─────────────────────────────────────────

interface WebhookEditModalProps {
  onClose: () => void;
  onSave: (wh: StoredWebhook) => void;
  webhook: StoredWebhook;
}

function WebhookEditModal({ webhook, onSave, onClose }: WebhookEditModalProps) {
  const [name, setName] = useState(webhook.name);
  const [url, setUrl] = useState(webhook.url);
  const [method, setMethod] = useState(webhook.method);
  const [authType, setAuthType] = useState(webhook.authType);
  const [authUsername, setAuthUsername] = useState(webhook.authUsername);
  const [authPassword, setAuthPassword] = useState(webhook.authPassword);
  const [authToken, setAuthToken] = useState(webhook.authToken);
  const [headers, setHeaders] = useState<WebhookHeader[]>(() =>
    headersToArray(webhook.headers)
  );
  const [bodyTemplate, setBodyTemplate] = useState(() =>
    bodyTemplateFromWebhook(webhook)
  );

  function handleSave() {
    onSave({
      ...webhook,
      name: name || "Unnamed Webhook",
      url,
      method,
      authType,
      authUsername,
      authPassword,
      authToken,
      headers: headersToRecord(headers),
      templateId: bodyTemplateToTemplateId(bodyTemplate),
    });
  }

  function handlePatch(patch: Partial<StoredWebhook>) {
    if (patch.authType !== undefined) {
      setAuthType(patch.authType);
    }
    if (patch.authUsername !== undefined) {
      setAuthUsername(patch.authUsername);
    }
    if (patch.authPassword !== undefined) {
      setAuthPassword(patch.authPassword);
    }
    if (patch.authToken !== undefined) {
      setAuthToken(patch.authToken);
    }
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
          width: 640,
          maxHeight: "90vh",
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
            <div
              style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}
            >
              {webhook.id.startsWith("wh-") && !webhook.url
                ? "Create Webhook"
                : "Edit Webhook"}
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Configure webhook endpoint for ticket delivery
            </div>
          </div>
          <button
            aria-label="Close"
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
            <div
              style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}
            >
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

          {/* URL + Method */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 110px",
              gap: 10,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 11,
                  color: ss.textSecondary,
                  marginBottom: 4,
                }}
              >
                Webhook URL <span style={{ color: ss.badgeErr }}>*</span>
              </div>
              <input
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://hooks.example.com/ticket"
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
              <div
                style={{
                  fontSize: 11,
                  color: ss.textSecondary,
                  marginBottom: 4,
                }}
              >
                Method
              </div>
              <select
                aria-label="HTTP method"
                onChange={(e) => setMethod(e.target.value)}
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

          {/* Auth section */}
          <AuthSection
            authPassword={authPassword}
            authToken={authToken}
            authType={authType}
            authUsername={authUsername}
            onChange={handlePatch}
          />

          {/* Headers */}
          <HeaderEditor headers={headers} onChange={setHeaders} />

          {/* Body template with variable insertion buttons */}
          <TemplateEditor
            hint="{&#123;variable}}"
            onChange={setBodyTemplate}
            rows={8}
            template={bodyTemplate}
            variables={DEFAULT_TEMPLATE_VARIABLES}
          />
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

// ─── Main WebhookConfigPanel ──────────────────────────────────

export interface WebhookConfigPanelProps {
  /** Callback log messages */
  addLog?: (cls: string, msg: string) => void;
  /** Optional list of webhooks to initialize with */
  initialWebhooks?: StoredWebhook[];
  /** Callback when webhooks change (for parent state sync) */
  onWebhooksChange?: (webhooks: StoredWebhook[]) => void;
}

export function WebhookConfigPanel({
  initialWebhooks = [],
  onWebhooksChange,
  addLog,
}: WebhookConfigPanelProps) {
  const [webhooks, setWebhooks] = useState<StoredWebhook[]>(initialWebhooks);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, WebhookTestResult>
  >({});

  const editingWebhook = webhooks.find((w) => w.id === editingId);

  function log(cls: string, msg: string) {
    addLog?.(cls, msg);
  }

  function updateWebhooks(next: StoredWebhook[]) {
    setWebhooks(next);
    onWebhooksChange?.(next);
  }

  function handleAdd() {
    const wh = defaultWebhook();
    updateWebhooks([...webhooks, wh]);
    setEditingId(wh.id);
    log("log-info", "[WEBHOOK] New webhook created");
  }

  const handleSave = useCallback(
    (wh: StoredWebhook) => {
      updateWebhooks(webhooks.map((w) => (w.id === wh.id ? wh : w)));
      setEditingId(null);
      log("log-ok", `[WEBHOOK] Webhook "${wh.name}" saved`);
    },
    [webhooks]
  );

  const handleDelete = useCallback(
    (id: string) => {
      const wh = webhooks.find((w) => w.id === id);
      updateWebhooks(webhooks.filter((w) => w.id !== id));
      setTestResults((p) => {
        const next = { ...p };
        delete next[id];
        return next;
      });
      if (wh) {
        log("log-info", `[WEBHOOK] Webhook "${wh.name}" deleted`);
      }
    },
    [webhooks]
  );

  const handleToggle = useCallback(
    (id: string) => {
      setWebhooks((p) =>
        p.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w))
      );
      const wh = webhooks.find((w) => w.id === id);
      if (wh) {
        log(
          "log-info",
          `[WEBHOOK] Webhook "${wh.name}" ${wh.enabled ? "disabled" : "enabled"}`
        );
      }
    },
    [webhooks]
  );

  const handleTest = useCallback(
    async (id: string) => {
      const wh = webhooks.find((w) => w.id === id);
      if (!(wh && wh.url)) {
        log("log-warn", "[WEBHOOK] Cannot test — URL not configured");
        return;
      }

      setTestingId(id);
      log("log-info", `[WEBHOOK] Testing "${wh.name}" → ${wh.url}`);

      try {
        const result = await safeInvoke<WebhookTestResult>(
          "test_webhook",
          {
            webhook: {
              id: wh.id,
              name: wh.name,
              url: wh.url,
              method: wh.method,
              headers: wh.headers,
              authType: wh.authType,
              authUsername: wh.authUsername,
              authPassword: wh.authPassword,
              authToken: wh.authToken,
              templateId: wh.templateId,
              enabled: wh.enabled,
            },
          },
          { maxRetries: 2 }
        );

        setTestResults((p) => ({ ...p, [id]: result }));
        log(
          result.success ? "log-ok" : "log-err",
          `[WEBHOOK] Test "${wh.name}": ${result.success ? `HTTP ${result.statusCode}` : result.error || `HTTP ${result.statusCode}`}`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setTestResults((p) => ({
          ...p,
          [id]: {
            success: false,
            statusCode: 0,
            body: msg,
            error: msg,
          },
        }));
        log("log-err", `[WEBHOOK] Test "${wh.name}" failed: ${msg}`);
      } finally {
        setTestingId(null);
      }
    },
    [webhooks]
  );

  const enabledCount = webhooks.filter((w) => w.enabled).length;

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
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
            Webhooks
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Custom HTTP endpoints for ticket delivery · {enabledCount}/
            {webhooks.length} enabled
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
            style={{ opacity: 0.4 }}
            viewBox="0 0 24 24"
            width="36"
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
            Create custom HTTP webhooks to send ticket notifications to any
            endpoint. Supports template variables, custom headers, auth, and all
            HTTP methods.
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

      {/* Webhook cards */}
      {webhooks.length > 0 && (
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}
        >
          {webhooks.map((wh) => (
            <WebhookCard
              isTesting={testingId === wh.id}
              key={wh.id}
              onDelete={handleDelete}
              onEdit={(id) => setEditingId(id)}
              onTest={handleTest}
              onToggle={handleToggle}
              testResult={testResults[wh.id] ?? null}
              webhook={wh}
            />
          ))}
        </div>
      )}

      {/* Edit modal */}
      {editingWebhook && (
        <WebhookEditModal
          onClose={() => setEditingId(null)}
          onSave={handleSave}
          webhook={editingWebhook}
        />
      )}
    </div>
  );
}
