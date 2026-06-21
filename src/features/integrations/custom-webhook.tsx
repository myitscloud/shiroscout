// Custom Webhook Support — configure arbitrary HTTP webhooks with
// custom URL, method, headers, and body template.

import { useCallback, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { WebhookCard } from "./components/WebhookCard";
import { WebhookEditor } from "./components/WebhookEditor";
import type { CustomWebhookConfig, WebhookResult } from "./webhook-types";
import { createDefaultWebhook, sendWebhook } from "./webhook-utils";

// ─── Main Custom Webhooks page ────────────────────────────────
export default function CustomWebhooks() {
  const { addLog } = useEnvironment();
  const [webhooks, setWebhooks] = useState<CustomWebhookConfig[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, WebhookResult>>(
    {}
  );

  const editingWebhook = webhooks.find((w) => w.id === editingId);

  function handleAdd() {
    const wh = createDefaultWebhook();
    setWebhooks((p) => [...p, wh]);
    setEditingId(wh.id);
    addLog("log-info", "[WEBHOOK] New custom webhook created");
  }

  const handleSave = useCallback(
    (config: CustomWebhookConfig) => {
      setWebhooks((p) => p.map((w) => (w.id === config.id ? config : w)));
      setEditingId(null);
      addLog("log-ok", `[WEBHOOK] Webhook "${config.name}" saved`);
    },
    [addLog]
  );

  const handleDelete = useCallback(
    (id: string) => {
      const wh = webhooks.find((w) => w.id === id);
      setWebhooks((p) => p.filter((w) => w.id !== id));
      setTestResults((p) => {
        const next = { ...p };
        delete next[id];
        return next;
      });
      if (wh) {
        addLog("log-info", `[WEBHOOK] Webhook "${wh.name}" deleted`);
      }
    },
    [webhooks, addLog]
  );

  const handleToggle = useCallback(
    (id: string) => {
      setWebhooks((p) =>
        p.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w))
      );
      const wh = webhooks.find((w) => w.id === id);
      if (wh) {
        addLog(
          "log-info",
          `[WEBHOOK] Webhook "${wh.name}" ${wh.enabled ? "disabled" : "enabled"}`
        );
      }
    },
    [webhooks, addLog]
  );

  const handleTest = useCallback(
    async (id: string) => {
      const wh = webhooks.find((w) => w.id === id);
      if (!(wh && wh.url)) {
        return;
      }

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
          `[WEBHOOK] Test "${wh.name}": ${result.success ? `${result.statusCode} (${result.durationMs}ms)` : result.error || `HTTP ${result.statusCode}`}`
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
    [webhooks, addLog]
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
            Configure arbitrary HTTP webhooks with custom headers and body
            templates · {webhooks.length} configured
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
        in your body template — they will be replaced with real values when
        triggered.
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
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
        >
          {webhooks.map((wh) => (
            <WebhookCard
              config={wh}
              key={wh.id}
              onDelete={handleDelete}
              onEdit={(id) => setEditingId(id)}
              onTest={handleTest}
              onToggle={handleToggle}
              testing={testingId === wh.id}
              testResult={testResults[wh.id] ?? null}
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
