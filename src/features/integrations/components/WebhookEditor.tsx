import { useMemo, useState } from "react";
import { ss } from "@/features/shell/theme";
import type { CustomWebhookConfig } from "../webhook-types";
import { TemplateEditor } from "@/features/tickets/components/TemplateEditor";
import { extractUsedVariables, TEMPLATE_VARIABLES } from "@/features/tickets/template-variables";
import { useTemplateLibrary } from "@/features/tickets/use-template-library";

// ─── WebhookEditor Component ──────────────────────────────────
interface WebhookEditorProps {
  config: CustomWebhookConfig;
  onClose: () => void;
  onSave: (config: CustomWebhookConfig) => void;
}

export function WebhookEditor({ config, onSave, onClose }: WebhookEditorProps) {
  const [name, setName] = useState(config.name);
  const [url, setUrl] = useState(config.url);
  const [method, setMethod] = useState(config.method);
  const [contentType, setContentType] = useState(config.contentType);
  const [timeoutSecs, setTimeoutSecs] = useState(config.timeoutSecs);
  const [headers, setHeaders] = useState<{ key: string; value: string }[]>(
    config.headers.length > 0 ? config.headers : [{ key: "", value: "" }]
  );
  const [bodyTemplate, setBodyTemplate] = useState(config.bodyTemplate);
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const { templates, addTemplate, deleteTemplate } = useTemplateLibrary();

  // ── Compute used variables for the info strip ───────────
  const usedVars = useMemo(() => extractUsedVariables(bodyTemplate), [bodyTemplate]);
  const unknownVars = useMemo(() => {
    const known = new Set(TEMPLATE_VARIABLES.map((v) => v.name));
    return usedVars.filter((name) => !known.has(name));
  }, [usedVars]);

  function addHeader() {
    setHeaders((p) => [...p, { key: "", value: "" }]);
  }

  function updateHeader(idx: number, field: "key" | "value", val: string) {
    setHeaders((p) =>
      p.map((h, i) => (i === idx ? { ...h, [field]: val } : h))
    );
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
            <div
              style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}
            >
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

          {/* URL + Method row */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 100px",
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
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 100px",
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
              <div
                style={{
                  fontSize: 11,
                  color: ss.textSecondary,
                  marginBottom: 4,
                }}
              >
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
              <span style={{ fontSize: 11, color: ss.textSecondary }}>
                Headers
              </span>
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
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {/* Variable info */}
                {usedVars.length > 0 && (
                  <span
                    style={{
                      fontSize: 9,
                      color: ss.textMuted,
                      fontFamily: ss.fontMono,
                    }}
                  >
                    {usedVars.length} var{usedVars.length !== 1 ? "s" : ""}{" "}
                    used
                    {unknownVars.length > 0 && (
                      <span
                        style={{ color: ss.badgeErr, marginLeft: 2 }}
                        title={`Unknown: ${unknownVars.join(", ")}`}
                      >
                        ⚠
                      </span>
                    )}
                  </span>
                )}
                {/* Open Template Editor button */}
                <button
                  onClick={() => setShowTemplateEditor(true)}
                  style={{
                    padding: "2px 8px",
                    borderRadius: 4,
                    background: ss.accentBlueBg,
                    border: `1px solid ${ss.accentBlueBorder}`,
                    color: ss.accentBlue,
                    fontSize: 9,
                    cursor: "pointer",
                    fontFamily: ss.fontUI,
                    fontWeight: 600,
                  }}
                >
                  🧩 Open Template Editor
                </button>
              </div>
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

          {/* Template Editor modal */}
          {showTemplateEditor && (
            <TemplateEditor
              initialBody={bodyTemplate}
              onSave={(newBody) => {
                setBodyTemplate(newBody);
                setShowTemplateEditor(false);
              }}
              onClose={() => setShowTemplateEditor(false)}
              savedTemplates={templates}
              onSaveTemplate={addTemplate}
              onDeleteTemplate={deleteTemplate}
              title="Webhook Body Template"
            />
          )}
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
