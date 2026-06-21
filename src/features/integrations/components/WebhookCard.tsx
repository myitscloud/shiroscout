import { ss } from "@/features/shell/theme";
import type { CustomWebhookConfig, WebhookResult } from "../webhook-types";

// ─── WebhookCard Component ────────────────────────────────────
interface WebhookCardProps {
  config: CustomWebhookConfig;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void;
  onTest: (id: string) => void;
  onToggle: (id: string) => void;
  testing: boolean;
  testResult: WebhookResult | null;
}

export function WebhookCard({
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
        <span style={{ color: ss.accentBlue }}>
          {config.url || "(no URL set)"}
        </span>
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
