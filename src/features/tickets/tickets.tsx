import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { loadConfig } from "@/lib/tauri-commands";

// ─── Module-level regex (biome performance/useTopLevelRegex) ──
const RE_PROTOCOL = /^https?:\/\//;
const RE_TRAIL_SLASH = /\/$/;

// ─── Types ────────────────────────────────────────────────────
type Priority = "Low" | "Medium" | "High" | "Critical";
type Category = "Hardware" | "Software" | "Network" | "Account" | "Other";

interface SessionTicket {
  category: Category;
  createdAt: string;
  description: string;
  id: string;
  pcName: string;
  priority: Priority;
  summary: string;
}

interface LlmResponse {
  content: string;
}

type AddLog = (
  cls: "log-ok" | "log-err" | "log-info" | "log-warn" | "log-ai",
  msg: string
) => void;

// ─── Module-level helpers ─────────────────────────────────────

/** Call AI to generate a description. Extracted to reduce TicketForm complexity. */
async function callAiGenerate(
  pcName: string,
  category: Category,
  summary: string,
  addLog: AddLog
): Promise<{ description: string | null; error: string | null }> {
  const userMessage =
    `IT technician is creating a ticket for machine "${pcName}". ` +
    `Category: ${category}. Issue summary: "${summary}". ` +
    "Write a clear, professional 2-3 sentence ticket description for a helpdesk system. " +
    "Include the machine name, category, and a concise description of the likely issue and impact. " +
    "Do not include any headings or bullet points — plain paragraph text only.";
  try {
    const result = await invoke<LlmResponse>("ai_chat", {
      systemPrompt:
        "You are an IT helpdesk assistant. Generate concise, professional ticket descriptions. " +
        "Respond with a single paragraph of plain text — no markdown, no headings, no bullets.",
      userMessage,
    });
    const description =
      typeof result === "string"
        ? result.trim()
        : (result.content?.trim() ?? "");
    return { description, error: null };
  } catch (err) {
    const msg = String(err);
    addLog("log-err", `[AI] Failed to generate description: ${msg}`);
    return { description: null, error: msg };
  }
}

/** Build ServiceNow JSON payload from ticket fields. */
function buildSnowPayload(
  pcName: string,
  summary: string,
  description: string,
  priority: Priority,
  category: Category
): Record<string, string> {
  const priorityMap: Record<Priority, string> = {
    Critical: "1",
    High: "2",
    Medium: "3",
    Low: "4",
  };
  return {
    short_description: summary,
    description,
    category: category.toLowerCase(),
    priority: priorityMap[priority],
    cmdb_ci: pcName,
    caller_id: "helpdesk",
    assignment_group: "IT Support",
  };
}

/** Copy text to clipboard and log result. */
async function copyToClipboard(text: string, addLog: AddLog): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    addLog("log-ok", "[Tickets] Payload copied to clipboard");
    return true;
  } catch (err) {
    addLog("log-err", `[Tickets] Clipboard copy failed: ${String(err)}`);
    return false;
  }
}

// ─── FieldLabel (div, not label — avoids noLabelWithoutControl) ──
function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: ss.textMuted,
        textTransform: "uppercase",
        letterSpacing: "0.06em",
        marginBottom: 4,
      }}
    >
      {children}
    </div>
  );
}

// ─── SnowDialog ───────────────────────────────────────────────
interface SnowDialogProps {
  addLog: AddLog;
  onClose: () => void;
  payload: Record<string, string>;
  snowInstance: string;
}

function SnowDialog({
  payload,
  snowInstance,
  onClose,
  addLog,
}: SnowDialogProps) {
  const [copied, setCopied] = useState(false);

  const host = snowInstance
    .trim()
    .replace(RE_PROTOCOL, "")
    .replace(RE_TRAIL_SLASH, "");

  const json = JSON.stringify(payload, null, 2);
  const url = host
    ? `https://${host}/api/now/table/incident`
    : "(no instance configured)";

  async function handleCopy() {
    const ok = await copyToClipboard(json, addLog);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: modal backdrop — click-outside-to-close pattern, keyboard close handled by the ✕ button inside
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: modal backdrop
    // biome-ignore lint/a11y/useKeyWithClickEvents: modal backdrop — keyboard users use the ✕ button or Tab to reach Close
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: inner dialog panel — stopPropagation prevents backdrop close */}
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: inner dialog panel */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: inner dialog panel — keyboard navigation uses buttons inside */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: ss.bgRaised,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: 24,
          width: 560,
          maxWidth: "90vw",
          maxHeight: "80vh",
          overflow: "auto",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 16,
          }}
        >
          <span
            style={{
              fontFamily: ss.fontUI,
              fontWeight: 600,
              color: ss.textPrimary,
              fontSize: 14,
            }}
          >
            ServiceNow Payload Preview
          </span>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: ss.textMuted,
              cursor: "pointer",
              fontSize: 18,
              lineHeight: 1,
              padding: 0,
            }}
            type="button"
          >
            ✕
          </button>
        </div>

        <div
          style={{
            fontSize: 11,
            color: ss.textMuted,
            marginBottom: 12,
            fontFamily: ss.fontUI,
          }}
        >
          <strong style={{ color: ss.textSecondary }}>POST</strong>{" "}
          <span style={{ userSelect: "text" }}>{url}</span>
        </div>

        <pre
          style={{
            background: ss.bgBase,
            border: `1px solid ${ss.borderSubtle}`,
            borderRadius: 4,
            padding: 12,
            fontFamily: ss.fontMono,
            fontSize: 12,
            color: ss.textPrimary,
            overflow: "auto",
            userSelect: "text",
            marginBottom: 12,
          }}
        >
          {json}
        </pre>

        <div
          style={{
            fontSize: 11,
            color: ss.textMuted,
            fontStyle: "italic",
            marginBottom: 16,
            fontFamily: ss.fontUI,
          }}
        >
          Note: Direct browser-to-ServiceNow POST is blocked by CORS in the
          Tauri WebView. Phase 2 will add a Rust proxy. Use "Copy JSON" to paste
          into your ServiceNow instance.
        </div>

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button
            onClick={handleCopy}
            style={{
              background: copied ? ss.badgeOkBg : ss.accentBlueBg,
              border: `1px solid ${copied ? ss.badgeOk : ss.accentBlueBorder}`,
              color: copied ? ss.badgeOk : ss.accentBlue,
              borderRadius: 4,
              padding: "6px 14px",
              fontSize: 12,
              fontFamily: ss.fontUI,
              cursor: "pointer",
            }}
            type="button"
          >
            {copied ? "Copied!" : "Copy JSON"}
          </button>
          <button
            onClick={onClose}
            style={{
              background: ss.bgActive,
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
              borderRadius: 4,
              padding: "6px 14px",
              fontSize: 12,
              fontFamily: ss.fontUI,
              cursor: "pointer",
            }}
            type="button"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── TicketForm ───────────────────────────────────────────────
interface TicketFormProps {
  addLog: AddLog;
  onCreated: (ticket: SessionTicket) => void;
  pcName: string;
  snowInstance: string;
}

function TicketForm({
  pcName,
  snowInstance,
  onCreated,
  addLog,
}: TicketFormProps) {
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [category, setCategory] = useState<Category>("Software");
  const [aiLoading, setAiLoading] = useState(false);
  const [showSnow, setShowSnow] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canSave = !!summary.trim();
  let saveCursor: React.CSSProperties["cursor"] = "not-allowed";
  if (canSave) {
    saveCursor = submitting ? "wait" : "pointer";
  }

  async function handleAiGenerate() {
    if (!summary.trim()) {
      addLog("log-warn", "[Tickets] Enter an issue summary before generating");
      return;
    }
    setAiLoading(true);
    addLog("log-ai", "[Tickets] Generating description with ShiroAI…");
    const { description: generated, error } = await callAiGenerate(
      pcName,
      category,
      summary,
      addLog
    );
    setAiLoading(false);
    if (generated) {
      setDescription(generated);
      addLog("log-ok", "[Tickets] AI description generated");
    } else if (error) {
      addLog("log-err", `[Tickets] AI error: ${error}`);
    }
  }

  function handleSnowPreview() {
    if (!summary.trim()) {
      addLog("log-warn", "[Tickets] Enter an issue summary before previewing");
      return;
    }
    setShowSnow(true);
  }

  async function handleSubmit() {
    if (!canSave) {
      return;
    }
    setSubmitting(true);
    const ticket: SessionTicket = {
      id: `SS-${Date.now()}`,
      pcName,
      summary: summary.trim(),
      description: description.trim(),
      priority,
      category,
      createdAt: new Date().toISOString(),
    };
    // Phase 2: invoke("create_snow_ticket", { payload }) when Rust proxy is ready
    addLog(
      "log-ok",
      `[Tickets] Ticket created: ${ticket.id} — ${ticket.summary}`
    );
    onCreated(ticket);
    setSummary("");
    setDescription("");
    setPriority("Medium");
    setCategory("Software");
    setSubmitting(false);
  }

  const snowPayload = buildSnowPayload(
    pcName,
    summary,
    description,
    priority,
    category
  );

  const inputStyle: React.CSSProperties = {
    background: ss.bgBase,
    border: `1px solid ${ss.border}`,
    borderRadius: 4,
    color: ss.textPrimary,
    fontFamily: ss.fontUI,
    fontSize: 13,
    padding: "7px 10px",
    width: "100%",
    boxSizing: "border-box",
    outline: "none",
    userSelect: "text",
  };

  const selectStyle: React.CSSProperties = {
    ...inputStyle,
    cursor: "pointer",
  };

  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 20,
        marginBottom: 20,
      }}
    >
      <div
        style={{
          fontFamily: ss.fontUI,
          fontWeight: 700,
          color: ss.textPrimary,
          fontSize: 14,
          marginBottom: 16,
        }}
      >
        Create Ticket
      </div>

      {/* PC Name (read-only) */}
      <div style={{ marginBottom: 14 }}>
        <FieldLabel>PC Name</FieldLabel>
        <div
          style={{
            background: ss.bgActive,
            border: `1px solid ${ss.borderSubtle}`,
            borderRadius: 4,
            color: ss.textSecondary,
            fontFamily: ss.fontMono,
            fontSize: 13,
            padding: "7px 10px",
            userSelect: "text",
          }}
        >
          {pcName || "(not connected)"}
        </div>
      </div>

      {/* Issue Summary */}
      <div style={{ marginBottom: 14 }}>
        <FieldLabel>Issue Summary *</FieldLabel>
        <input
          maxLength={200}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="e.g. User cannot log in — locked account"
          style={inputStyle}
          type="text"
          value={summary}
        />
      </div>

      {/* Category + Priority row */}
      <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
        <div style={{ flex: 1 }}>
          <FieldLabel>Category</FieldLabel>
          <select
            onChange={(e) => setCategory(e.target.value as Category)}
            style={selectStyle}
            value={category}
          >
            {(
              [
                "Hardware",
                "Software",
                "Network",
                "Account",
                "Other",
              ] as Category[]
            ).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1 }}>
          <FieldLabel>Priority</FieldLabel>
          <select
            onChange={(e) => setPriority(e.target.value as Priority)}
            style={selectStyle}
            value={priority}
          >
            {(["Low", "Medium", "High", "Critical"] as Priority[]).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Description + AI Generate */}
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 4,
          }}
        >
          <FieldLabel>Description</FieldLabel>
          <button
            disabled={aiLoading}
            onClick={handleAiGenerate}
            style={{
              background: ss.badgePurpleBg,
              border: `1px solid ${ss.badgePurple}`,
              color: aiLoading ? ss.textMuted : ss.badgePurple,
              borderRadius: 4,
              padding: "3px 10px",
              fontSize: 11,
              fontFamily: ss.fontUI,
              cursor: aiLoading ? "wait" : "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
            type="button"
          >
            <svg
              aria-hidden="true"
              fill="currentColor"
              height="11"
              viewBox="0 0 16 16"
              width="11"
            >
              <path d="M8 1a.5.5 0 0 1 .5.5v5h5a.5.5 0 0 1 0 1h-5v5a.5.5 0 0 1-1 0v-5h-5a.5.5 0 0 1 0-1h5v-5A.5.5 0 0 1 8 1z" />
            </svg>
            {aiLoading ? "Generating…" : "AI Generate"}
          </button>
        </div>
        <textarea
          maxLength={2000}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the issue in detail. Or click 'AI Generate' to auto-fill."
          style={{
            ...inputStyle,
            minHeight: 90,
            resize: "vertical",
            lineHeight: 1.5,
          }}
          value={description}
        />
      </div>

      {/* Action buttons */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          onClick={handleSnowPreview}
          style={{
            background: ss.bgActive,
            border: `1px solid ${ss.border}`,
            color: ss.textSecondary,
            borderRadius: 4,
            padding: "7px 14px",
            fontSize: 12,
            fontFamily: ss.fontUI,
            cursor: "pointer",
          }}
          type="button"
        >
          ServiceNow Preview
        </button>

        <div style={{ flex: 1 }} />

        <button
          disabled={!canSave || submitting}
          onClick={handleSubmit}
          style={{
            background: canSave ? ss.accentBlueBg : ss.bgActive,
            border: `1px solid ${canSave ? ss.accentBlueBorder : ss.borderSubtle}`,
            color: canSave ? ss.accentBlue : ss.textMuted,
            borderRadius: 4,
            padding: "7px 20px",
            fontSize: 13,
            fontFamily: ss.fontUI,
            fontWeight: 600,
            cursor: saveCursor,
          }}
          type="button"
        >
          {submitting ? "Saving…" : "Save Ticket"}
        </button>
      </div>

      {showSnow && (
        <SnowDialog
          addLog={addLog}
          onClose={() => setShowSnow(false)}
          payload={snowPayload}
          snowInstance={snowInstance}
        />
      )}
    </div>
  );
}

// ─── HistoryRow ───────────────────────────────────────────────
function HistoryRow({ ticket }: { ticket: SessionTicket }) {
  const [expanded, setExpanded] = useState(false);

  const priorityColor: Record<Priority, string> = {
    Critical: ss.badgeErr,
    High: ss.badgeWarn,
    Medium: ss.badgeInfo,
    Low: ss.badgeOk,
  };
  const priorityBg: Record<Priority, string> = {
    Critical: ss.badgeErrBg,
    High: ss.badgeWarnBg,
    Medium: ss.badgeInfoBg,
    Low: ss.badgeOkBg,
  };

  return (
    <>
      <tr
        onClick={() => setExpanded((p) => !p)}
        style={{
          cursor: "pointer",
          borderBottom: `1px solid ${ss.borderSubtle}`,
        }}
      >
        <td
          style={{
            padding: "8px 10px",
            fontFamily: ss.fontMono,
            fontSize: 12,
            color: ss.textMuted,
            userSelect: "text",
          }}
        >
          {ticket.id}
        </td>
        <td
          style={{
            padding: "8px 10px",
            fontFamily: ss.fontUI,
            fontSize: 13,
            color: ss.textPrimary,
            userSelect: "text",
          }}
        >
          {ticket.summary}
        </td>
        <td style={{ padding: "8px 10px" }}>
          <span
            style={{
              background: priorityBg[ticket.priority],
              color: priorityColor[ticket.priority],
              borderRadius: 3,
              padding: "2px 7px",
              fontSize: 11,
              fontWeight: 600,
              fontFamily: ss.fontUI,
            }}
          >
            {ticket.priority}
          </span>
        </td>
        <td
          style={{
            padding: "8px 10px",
            fontSize: 11,
            color: ss.textMuted,
            fontFamily: ss.fontUI,
          }}
        >
          {ticket.category}
        </td>
        <td
          style={{
            padding: "8px 10px",
            fontSize: 11,
            color: ss.textMuted,
            fontFamily: ss.fontUI,
          }}
        >
          {new Date(ticket.createdAt).toLocaleTimeString()}
        </td>
        <td
          style={{
            padding: "8px 10px",
            textAlign: "right",
            color: ss.textMuted,
          }}
        >
          <span style={{ fontSize: 10 }}>{expanded ? "▲" : "▼"}</span>
        </td>
      </tr>
      {expanded && (
        <tr style={{ background: ss.bgBase }}>
          <td colSpan={6} style={{ padding: "10px 14px" }}>
            <div
              style={{
                fontFamily: ss.fontUI,
                fontSize: 13,
                color: ss.textSecondary,
                lineHeight: 1.6,
                userSelect: "text",
                whiteSpace: "pre-wrap",
              }}
            >
              {ticket.description || (
                <span style={{ color: ss.textMuted, fontStyle: "italic" }}>
                  No description provided.
                </span>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ─── Main Tickets component ───────────────────────────────────
export function Tickets() {
  const { pcName, addLog } = useEnvironment();
  const [tickets, setTickets] = useState<SessionTicket[]>([]);
  const [snowInstance, setSnowInstance] = useState("");

  useEffect(() => {
    loadConfig()
      .then((cfg) => {
        if (cfg.snowInstance) {
          setSnowInstance(cfg.snowInstance);
        }
      })
      .catch(() => {
        /* config not yet saved — ignore */
      });
  }, []);

  function handleCreated(ticket: SessionTicket) {
    setTickets((prev) => [ticket, ...prev]);
  }

  return (
    <div
      style={{
        minHeight: "100%",
        background: ss.bgBase,
        padding: 20,
        fontFamily: ss.fontUI,
      }}
    >
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h1
          style={{
            fontSize: 18,
            fontWeight: 700,
            color: ss.textPrimary,
            margin: 0,
            marginBottom: 4,
          }}
        >
          Tickets
        </h1>
        <div style={{ fontSize: 12, color: ss.textMuted }}>
          Create and manage session tickets for{" "}
          <span style={{ fontFamily: ss.fontMono, color: ss.textSecondary }}>
            {pcName || "—"}
          </span>
        </div>
      </div>

      <TicketForm
        addLog={addLog}
        onCreated={handleCreated}
        pcName={pcName}
        snowInstance={snowInstance}
      />

      {/* Session history */}
      {tickets.length > 0 && (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              padding: "12px 16px",
              borderBottom: `1px solid ${ss.border}`,
              fontWeight: 600,
              color: ss.textSecondary,
              fontSize: 13,
            }}
          >
            Session Tickets ({tickets.length})
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: ss.bgBase }}>
                {["ID", "Summary", "Priority", "Category", "Created", ""].map(
                  (h) => (
                    <th
                      key={h}
                      style={{
                        padding: "7px 10px",
                        textAlign: "left",
                        fontSize: 11,
                        fontWeight: 600,
                        color: ss.textMuted,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        borderBottom: `1px solid ${ss.border}`,
                      }}
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <HistoryRow key={ticket.id} ticket={ticket} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tickets.length === 0 && (
        <div
          style={{
            textAlign: "center",
            color: ss.textMuted,
            fontSize: 13,
            padding: 40,
            fontStyle: "italic",
          }}
        >
          No tickets created this session.
        </div>
      )}
    </div>
  );
}

export default Tickets;
