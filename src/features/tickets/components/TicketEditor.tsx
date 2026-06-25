import { useEffect, useMemo, useState } from "react";
import { ss } from "@/features/shell/theme";
import { friendlySmtpError } from "@/lib/smtp-errors";
import {
  type CustomWebhook,
  sendToJira,
  sendToServicenow,
  sendToSmtp,
  sendWebhook as sendWebhookCmd,
} from "@/lib/tauri-commands";
import type {
  JiraConfig,
  SmtpConfig,
  SnowConfig,
  Ticket,
  TicketDestination,
  TicketPriority,
} from "../ticket-types";

// ─── TicketEditor Component ───────────────────────────────────
interface TicketEditorProps {
  jiraConfig: JiraConfig | null;
  onClose: () => void;
  onSend: (t: Ticket) => void;
  /** Callback when a webhook send completes */
  onSendWebhook?: (webhook: CustomWebhook, result: string) => void;
  onSkip: (id: string) => void;
  smtpConfig: SmtpConfig | null;
  snowConfig: SnowConfig | null;
  ticket: Ticket;
  /** Webhooks configured for delivery */
  webhooks?: CustomWebhook[];
}

export function TicketEditor({
  ticket,
  onSend,
  onSkip,
  onClose,
  smtpConfig,
  snowConfig,
  jiraConfig,
  webhooks = [],
  onSendWebhook,
}: TicketEditorProps) {
  const [subject, setSubject] = useState(ticket.subject);
  const [body, setBody] = useState(ticket.body);
  const [attachment, setAttachment] = useState<string | null>(null);

  useEffect(() => {
    const handleAttach = (e: Event) => {
      const dataUrl = (e as CustomEvent).detail;
      if (typeof dataUrl === "string") {
        setAttachment(dataUrl);
      }
    };
    document.addEventListener("ss:attach-screenshot", handleAttach);
    return () => {
      document.removeEventListener("ss:attach-screenshot", handleAttach);
    };
  }, []);

  const [priority, setPriority] = useState<TicketPriority>(ticket.priority);
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState<string | null>(null);
  const [selectedWebhookId, setSelectedWebhookId] = useState<string>(
    webhooks.find((w) => w.enabled)?.id ?? ""
  );
  const [destination, setDestination] = useState<TicketDestination>(() => {
    if (webhooks.some((w) => w.enabled)) {
      return "webhook";
    }
    if (snowConfig) {
      return "servicenow";
    }
    if (jiraConfig) {
      return "jira";
    }
    return "smtp";
  });

  /** Resolve template variables in body for webhook payload */
  const resolvedPayload = useMemo(() => {
    const fixes =
      ticket.fixes.length > 0 ? ticket.fixes.join("\n") : "No fixes applied";
    const findingsText =
      ticket.aiFindings > 0
        ? `${ticket.aiFindings} AI finding${ticket.aiFindings > 1 ? "s" : ""} included`
        : "No AI findings";
    return body
      .replace(/\{\{pcName\}\}/g, ticket.machine)
      .replace(/\{\{timestamp\}\}/g, new Date().toLocaleString())
      .replace(/\{\{message\}\}/g, `Ticket ${ticket.id}: ${subject}`)
      .replace(/\{\{ticketId\}\}/g, ticket.id)
      .replace(/\{\{subject\}\}/g, subject)
      .replace(/\{\{priority\}\}/g, priority)
      .replace(/\{\{technician\}\}/g, ticket.technician)
      .replace(/\{\{findings\}\}/g, findingsText)
      .replace(/\{\{fixes\}\}/g, fixes)
      .replace(/\{\{body\}\}/g, body);
  }, [body, subject, priority, ticket]);

  async function handleSend() {
    setSending(true);
    setSendErr(null);
    try {
      if (destination === "smtp") {
        if (smtpConfig) {
          await sendToSmtp({
            server: smtpConfig.server,
            port: smtpConfig.port,
            fromAddr: smtpConfig.fromAddr,
            toAddr: smtpConfig.toAddr,
            encryption: smtpConfig.encryption,
            username: smtpConfig.username || null,
            password: smtpConfig.password || null,
            subject,
            body,
          });
        } else {
          await new Promise((r) => setTimeout(r, 600));
        }
      } else if (destination === "servicenow") {
        if (!snowConfig) {
          throw new Error("ServiceNow not configured");
        }
        await sendToServicenow(
          snowConfig.instance,
          snowConfig.username,
          snowConfig.password,
          subject,
          body,
          snowConfig.category || undefined,
          undefined
        );
      } else if (destination === "jira") {
        if (!jiraConfig) {
          throw new Error("Jira not configured");
        }
        const priorityMap: Record<string, string> = {
          "P1-Critical": "Highest",
          "P2-High": "High",
          "P3-Medium": "Medium",
          "P4-Low": "Low",
        };
        await sendToJira(
          jiraConfig.url,
          jiraConfig.email,
          jiraConfig.token,
          jiraConfig.project,
          subject,
          body,
          priorityMap[priority] || "Medium",
          "Task"
        );
      } else if (destination === "webhook") {
        const wh = webhooks.find((w) => w.id === selectedWebhookId);
        if (!wh) {
          throw new Error("No webhook selected");
        }
        const result = await sendWebhookCmd(wh, resolvedPayload);
        onSendWebhook?.(wh, result);
      }
      onSend({ ...ticket, subject, body, priority });
      onClose();
    } catch (e) {
      setSendErr(friendlySmtpError(String(e)));
    } finally {
      setSending(false);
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
          width: 620,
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
              Review Ticket — {ticket.id}
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Auto-populated from session data · Edit before sending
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
          <div
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}
          >
            <div>
              <div
                style={{ fontSize: 11, color: ss.textMuted, marginBottom: 4 }}
              >
                Ticket ID
              </div>
              <div
                style={{
                  padding: "7px 10px",
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  fontFamily: ss.fontMono,
                  fontSize: 12,
                  color: ss.accentBlue,
                }}
              >
                {ticket.id}
              </div>
            </div>
            <div>
              <div
                style={{ fontSize: 11, color: ss.textMuted, marginBottom: 4 }}
              >
                Machine
              </div>
              <div
                style={{
                  padding: "7px 10px",
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  fontFamily: ss.fontMono,
                  fontSize: 12,
                  color: ss.textPrimary,
                }}
              >
                {ticket.machine}
              </div>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginBottom: 4 }}>
              Send to
            </div>
            <select
              onChange={(e) =>
                setDestination(e.target.value as TicketDestination)
              }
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
              value={destination}
            >
              {smtpConfig && <option value="smtp">📧 Email / SMTP</option>}
              {snowConfig && <option value="servicenow">🎫 ServiceNow</option>}
              {jiraConfig && (
                <option value="jira">🎯 Jira Service Management</option>
              )}
              {webhooks.filter((w) => w.enabled).length > 0 && (
                <option value="webhook">🔗 Webhook</option>
              )}
              {!(smtpConfig || snowConfig || jiraConfig) &&
                !webhooks.some((w) => w.enabled) && (
                  <option value="smtp">📧 Email / SMTP (not configured)</option>
                )}
            </select>

            {/* Webhook picker shown when webhook destination selected */}
            {destination === "webhook" && webhooks.length > 0 && (
              <select
                aria-label="Select webhook endpoint"
                onChange={(e) => setSelectedWebhookId(e.target.value)}
                style={{
                  width: "100%",
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  padding: "7px 10px",
                  color: ss.textPrimary,
                  fontSize: 11,
                  fontFamily: ss.fontMono,
                  outline: "none",
                  marginTop: 6,
                }}
                value={selectedWebhookId}
              >
                <option disabled value="">
                  Select webhook…
                </option>
                {webhooks
                  .filter((w) => w.enabled)
                  .map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.method} {wh.name}
                    </option>
                  ))}
              </select>
            )}
          </div>

          <div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginBottom: 4 }}>
              Priority
            </div>
            <select
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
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
              value={priority}
            >
              {(
                [
                  "P1-Critical",
                  "P2-High",
                  "P3-Medium",
                  "P4-Low",
                ] as TicketPriority[]
              ).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginBottom: 4 }}>
              Subject
            </div>
            <input
              onChange={(e) => setSubject(e.target.value)}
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
              value={subject}
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginBottom: 4 }}>
              Ticket Body — auto-populated from session · editable
            </div>
            <textarea
              onChange={(e) => setBody(e.target.value)}
              rows={14}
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
                lineHeight: 1.6,
              }}
              value={body}
            />
          </div>

          {attachment && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontSize: 11, color: ss.textMuted }}>
                Attached Annotated Screenshot
              </div>
              <div
                style={{
                  position: "relative",
                  width: 160,
                  height: 100,
                  borderRadius: 6,
                  border: `1px solid ${ss.border}`,
                  background: `url(${attachment}) no-repeat center/cover`,
                  overflow: "hidden",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  style={{
                    position: "absolute",
                    top: 6,
                    right: 6,
                    background: "rgba(10,15,20,0.85)",
                    border: `1px solid ${ss.border}`,
                    borderRadius: "50%",
                    width: 22,
                    height: 22,
                    color: ss.badgeErr,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 13,
                    fontWeight: "bold",
                    outline: "none",
                  }}
                  title="Remove screenshot"
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {ticket.aiFindings > 0 && (
            <div
              style={{
                padding: "8px 12px",
                background: ss.badgePurpleBg,
                border: "1px solid rgba(163,113,247,.2)",
                borderRadius: 6,
                fontSize: 11,
                color: ss.badgePurple,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              🤖 {ticket.aiFindings} AI finding
              {ticket.aiFindings > 1 ? "s" : ""} included in ticket body from
              this session's diagnostics
            </div>
          )}

          {sendErr && (
            <div
              style={{
                padding: "8px 12px",
                background: ss.badgeErrBg,
                border: "1px solid rgba(248,81,73,.3)",
                borderRadius: 6,
                fontSize: 11,
                color: ss.badgeErr,
                wordBreak: "break-word",
                fontFamily: ss.fontMono,
              }}
            >
              SMTP send failed: {sendErr}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "12px 20px",
            borderTop: `1px solid ${ss.border}`,
          }}
        >
          <button
            onClick={() => {
              onSkip(ticket.id);
              onClose();
            }}
            style={{
              padding: "7px 14px",
              borderRadius: 6,
              background: "none",
              border: `1px solid ${ss.border}`,
              color: ss.textMuted,
              fontSize: 11,
              cursor: "pointer",
              fontFamily: ss.fontUI,
            }}
          >
            Skip (no ticket)
          </button>
          <div style={{ display: "flex", gap: 8 }}>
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
              disabled={sending}
              onClick={handleSend}
              style={{
                padding: "7px 20px",
                borderRadius: 6,
                background: ss.accentBlueBg,
                border: `1px solid ${ss.accentBlueBorder}`,
                color: ss.accentBlue,
                fontSize: 11,
                cursor: sending ? "wait" : "pointer",
                fontFamily: ss.fontUI,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              {sending ? (
                <svg
                  fill="none"
                  height="11"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  style={{ animation: "ss-spin .8s linear infinite" }}
                  viewBox="0 0 24 24"
                  width="11"
                >
                  <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                  <polyline points="21 3 21 9 15 9" />
                </svg>
              ) : (
                <svg
                  fill="none"
                  height="11"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="11"
                >
                  <line x1="22" x2="11" y1="2" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              )}
              {sending ? "Sending…" : "Send Ticket Email"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
