import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { loadConfig } from "@/lib/tauri-commands";
import { PriorityBadge } from "./components/PriorityBadge";
import { StatusBadge } from "./components/StatusBadge";
import { TicketEditor } from "./components/TicketEditor";
import type {
  JiraConfig,
  SmtpConfig,
  SnowConfig,
  Ticket,
} from "./ticket-types";
import {
  configToSmtp,
  generateTicketBody,
  generateTicketId,
} from "./ticket-utils";

// ─── Main Tickets page ────────────────────────────────────────
export default function Tickets() {
  const { pcName, addLog, logs } = useEnvironment();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [autoCreate, setAutoCreate] = useState(true);
  const [prevPcName, setPrevPcName] = useState("");
  const [smtpConfig, setSmtpConfig] = useState<SmtpConfig | null>(null);
  const [snowConfig, setSnowConfig] = useState<SnowConfig | null>(null);
  const [jiraConfig, setJiraConfig] = useState<JiraConfig | null>(null);
  const configLoadedRef = useRef(false);
  const location = useLocation();
  const aiPayload = location.state as {
    machine?: string;
    findings?: Array<{
      title: string;
      summary: string;
      command: string;
      level: string;
      approveState: string;
      result?: string;
    }>;
    _consumed?: boolean;
  } | null;

  // ── Load config on mount ─────────────────────────────────────
  useEffect(() => {
    if (configLoadedRef.current) {
      return;
    }
    configLoadedRef.current = true;

    async function init() {
      try {
        const cfg = await loadConfig();
        const smtp = configToSmtp(cfg);
        if (smtp) {
          setSmtpConfig(smtp);
          addLog(
            "log-ok",
            `[TICKET] Loaded SMTP config — emails will send via ${smtp.server}`
          );
        } else {
          addLog(
            "log-warn",
            "[TICKET] No SMTP config saved — configure Email/SMTP in Integrations first"
          );
        }

        if (cfg.snowInstance && cfg.snowUsername && cfg.snowPassword) {
          setSnowConfig({
            instance: cfg.snowInstance,
            username: cfg.snowUsername,
            password: cfg.snowPassword,
            category: cfg.snowCategory || undefined,
          });
          addLog(
            "log-ok",
            `[TICKET] Loaded ServiceNow config — instance ${cfg.snowInstance}`
          );
        } else {
          addLog("log-warn", "[TICKET] No ServiceNow config saved");
        }

        if (cfg.jiraUrl && cfg.jiraEmail && cfg.jiraToken && cfg.jiraProject) {
          setJiraConfig({
            url: cfg.jiraUrl,
            email: cfg.jiraEmail,
            token: cfg.jiraToken,
            project: cfg.jiraProject,
          });
          addLog(
            "log-ok",
            `[TICKET] Loaded Jira config — project ${cfg.jiraProject}`
          );
        } else {
          addLog("log-warn", "[TICKET] No Jira config saved");
        }
      } catch (e) {
        addLog("log-warn", `[TICKET] Could not load config: ${String(e)}`);
      }
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Auto-create ticket on PC change ─────────────────────────
  useEffect(() => {
    if (!pcName || pcName === prevPcName) {
      return;
    }
    setPrevPcName(pcName);
    if (!autoCreate) {
      addLog(
        "log-info",
        `[TICKET] Auto-create disabled — skipping ticket for ${pcName}`
      );
      return;
    }

    const fixes = logs
      .filter((l) => l.cls === "log-ok" && l.msg.includes("[OK]"))
      .slice(0, 5)
      .map((l) => l.msg.replace("[OK] ", ""));
    const newTicket: Ticket = {
      id: generateTicketId(),
      machine: pcName,
      technician: "Current Technician",
      subject: `[ShiroScout] Support Session — ${pcName} — ${new Date().toLocaleDateString()}`,
      body: generateTicketBody(pcName, fixes),
      priority: "P3-Medium",
      status: "Draft",
      createdAt: new Date().toLocaleString(),
      fixes,
      aiFindings: 0,
    };
    setTickets((p) => [newTicket, ...p]);
    addLog(
      "log-info",
      `[TICKET] Auto-created draft ticket ${newTicket.id} for ${pcName}`
    );
    setEditingId(newTicket.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcName, autoCreate]);

  const handleSend = useCallback(
    (updated: Ticket) => {
      setTickets((p) =>
        p.map((t) =>
          t.id === updated.id
            ? {
                ...updated,
                status: "Sent",
                sentAt: new Date().toLocaleString(),
              }
            : t
        )
      );
      addLog("log-ok", `[TICKET] Email sent for ticket ${updated.id}`);
    },
    [addLog]
  );

  const handleSkip = useCallback(
    (id: string) => {
      setTickets((p) =>
        p.map((t) => (t.id === id ? { ...t, status: "Skipped" } : t))
      );
      addLog("log-info", `[TICKET] Ticket ${id} skipped`);
    },
    [addLog]
  );

  function handleNewManual() {
    const fixes = logs
      .filter((l) => l.cls === "log-ok")
      .slice(0, 5)
      .map((l) => l.msg.replace("[OK] ", ""));
    const t: Ticket = {
      id: generateTicketId(),
      machine: pcName || "UNKNOWN",
      technician: "Current Technician",
      subject: `[ShiroScout] Manual Ticket — ${pcName || "UNKNOWN"} — ${new Date().toLocaleDateString()}`,
      body: generateTicketBody(pcName || "UNKNOWN", fixes),
      priority: "P3-Medium",
      status: "Draft",
      createdAt: new Date().toLocaleString(),
      fixes,
      aiFindings: 0,
    };
    setTickets((p) => [t, ...p]);
    setEditingId(t.id);
    addLog("log-info", `[TICKET] Manual ticket ${t.id} created`);
  }

  // ── Create ticket from AI findings payload ──────────────────
  useEffect(() => {
    if (!aiPayload?.findings?.length) {
      return;
    }
    if (aiPayload._consumed) {
      return;
    }

    const findings = aiPayload.findings;
    const fixes = findings.map((f) => {
      const status =
        f.approveState === "done"
          ? "Remediated"
          : f.approveState === "approved"
            ? "Approved"
            : f.approveState === "pending"
              ? "Pending"
              : "Skipped";
      return `[${f.level}] ${f.title} — ${status}${f.command ? ` — \`${f.command.substring(0, 80)}\`` : ""}`;
    });

    const ticketBody = `ShiroScout AI Diagnostic Report — ${new Date().toLocaleString()}\n\nMachine: ${aiPayload.machine || pcName}\nTechnician: Connected via ShiroScout\n\nFINDINGS (${findings.length} total):\n${findings
      .map((f, i) => {
        const status =
          f.approveState === "done"
            ? "✓ Remediated"
            : f.approveState === "approved"
              ? "✓ Approved"
              : f.approveState === "pending"
                ? "○ Pending"
                : f.approveState === "denied"
                  ? "✗ Skipped"
                  : f.approveState;
        return `  ${i + 1}. [${f.level}] ${f.title}\n     Status: ${status}\n     Summary: ${f.summary}`;
      })
      .join("\n\n")}\n\nACTIONS TAKEN:\n${
      findings
        .filter((f) => f.approveState === "done")
        .map((f) => `  • [${f.level}] ${f.title} — Remediated`)
        .join("\n") || "  — No fixes were applied"
    }\n\nGenerated by ShiroScout v0.1.0-dev`;

    const t: Ticket = {
      id: generateTicketId(),
      machine: aiPayload.machine || pcName || "UNKNOWN",
      technician: "Current Technician",
      subject: `[ShiroScout] AI Diagnostic Report — ${aiPayload.machine || pcName} — ${new Date().toLocaleDateString()}`,
      body: ticketBody,
      priority: "P3-Medium",
      status: "Draft",
      createdAt: new Date().toLocaleString(),
      fixes,
      aiFindings: findings.length,
    };
    setTickets((p) => [t, ...p]);
    setEditingId(t.id);
    addLog(
      "log-info",
      `[TICKET] AI diagnostic ticket ${t.id} created with ${findings.length} findings`
    );
    (aiPayload as any)._consumed = true;
    window.history.replaceState({}, document.title);
  }, [aiPayload, pcName, addLog]);

  const editingTicket = tickets.find((t) => t.id === editingId);
  const sentCount = tickets.filter((t) => t.status === "Sent").length;
  const draftCount = tickets.filter((t) => t.status === "Draft").length;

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
              <path d="M2 9a3 3 0 010-6h20a3 3 0 010 6" />
              <path d="M2 9v11a2 2 0 002 2h16a2 2 0 002-2V9" />
            </svg>
            Tickets
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Session tickets only · auto-created on each PC connection ·{" "}
            {tickets.length} total
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 12px",
              borderRadius: 6,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
            }}
          >
            <span style={{ fontSize: 11, color: ss.textSecondary }}>
              Auto-create tickets
            </span>
            <button
              onClick={() => {
                setAutoCreate((p) => !p);
                addLog(
                  "log-info",
                  `[TICKET] Auto-create ${autoCreate ? "disabled" : "enabled"}`
                );
              }}
              style={{
                width: 36,
                height: 20,
                borderRadius: 10,
                background: autoCreate ? ss.ledGreen : ss.bgActive,
                border: "none",
                cursor: "pointer",
                position: "relative",
                transition: "background .2s",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 2,
                  left: autoCreate ? 18 : 2,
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
          <button
            onClick={handleNewManual}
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
            New Ticket
          </button>
        </div>
      </div>

      {!autoCreate && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            marginBottom: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 8,
            fontSize: 12,
            color: ss.badgeWarn,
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
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" x2="12" y1="9" y2="13" />
            <line x1="12" x2="12.01" y1="17" y2="17" />
          </svg>
          <strong>Auto-create override is ON</strong> — tickets will NOT be
          auto-created on connection.
        </div>
      )}
      {!smtpConfig && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            marginBottom: 14,
            background: ss.badgeInfoBg,
            border: "1px solid rgba(88,166,255,.25)",
            borderRadius: 8,
            fontSize: 12,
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
          SMTP not configured yet — go to{" "}
          <strong style={{ color: ss.accentBlue }}>
            Integrations → Email/SMTP
          </strong>{" "}
          to set up email delivery.
        </div>
      )}

      {/* Stats */}
      {tickets.length > 0 && (
        <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
          {[
            {
              label: "Total",
              count: tickets.length,
              color: ss.badgeInfo,
              bg: ss.badgeInfoBg,
            },
            {
              label: "Draft",
              count: draftCount,
              color: ss.badgeWarn,
              bg: ss.badgeWarnBg,
            },
            {
              label: "Sent",
              count: sentCount,
              color: ss.badgeOk,
              bg: ss.badgeOkBg,
            },
            {
              label: "Skipped",
              count: tickets.filter((t) => t.status === "Skipped").length,
              color: ss.textMuted,
              bg: ss.bgRaised,
            },
          ].map(({ label, count, color, bg }) => (
            <div
              key={label}
              style={{
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 7,
                padding: "7px 12px",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <div
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: color,
                  flexShrink: 0,
                }}
              />
              <span style={{ fontSize: 11, color: ss.textSecondary }}>
                {label}
              </span>
              <span
                style={{
                  fontFamily: ss.fontMono,
                  fontSize: 12,
                  fontWeight: 600,
                  color,
                  background: bg,
                  padding: "0 6px",
                  borderRadius: 10,
                }}
              >
                {count}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {tickets.length === 0 && (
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
          <div style={{ fontSize: 40 }}>🎫</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>
            No tickets yet
          </div>
          <div
            style={{
              fontSize: 12,
              color: ss.textMuted,
              maxWidth: 380,
              lineHeight: 1.7,
            }}
          >
            A ticket is automatically created every time you connect to a new
            PC. The ticket is auto-populated with session data and is editable
            before sending.
          </div>
          <div
            style={{
              padding: "8px 14px",
              borderRadius: 6,
              background: autoCreate ? ss.badgeOkBg : ss.badgeWarnBg,
              border: `1px solid ${autoCreate ? "rgba(63,185,80,.2)" : "rgba(210,153,34,.2)"}`,
              fontSize: 11,
              fontFamily: ss.fontMono,
              color: autoCreate ? ss.badgeOk : ss.badgeWarn,
            }}
          >
            Auto-create:{" "}
            {autoCreate
              ? "ON — will trigger on next connection"
              : "OFF — override active"}
          </div>
        </div>
      )}

      {/* Tickets table */}
      {tickets.length > 0 && (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: ss.bgRaised }}>
                {[
                  "Ticket ID",
                  "Machine",
                  "Subject",
                  "Priority",
                  "Status",
                  "Created",
                  "Actions",
                ].map((h) => (
                  <th
                    key={h}
                    style={{
                      padding: "7px 10px",
                      textAlign: "left",
                      fontSize: 10,
                      fontWeight: 600,
                      color: ss.textMuted,
                      textTransform: "uppercase",
                      letterSpacing: ".06em",
                      borderBottom: `1px solid ${ss.border}`,
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <td
                    style={{
                      padding: "8px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: ss.fontMono,
                        fontSize: 11,
                        color: ss.accentBlue,
                        fontWeight: 600,
                      }}
                    >
                      {ticket.id}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: "8px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: ss.fontMono,
                        fontSize: 11,
                        color: ss.textPrimary,
                      }}
                    >
                      {ticket.machine}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: "8px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                      maxWidth: 220,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        color: ss.textSecondary,
                        display: "-webkit-box",
                        WebkitLineClamp: 1,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                      }}
                    >
                      {ticket.subject}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: "8px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <PriorityBadge priority={ticket.priority} />
                  </td>
                  <td
                    style={{
                      padding: "8px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <StatusBadge status={ticket.status} />
                  </td>
                  <td
                    style={{
                      padding: "8px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: ss.fontMono,
                        fontSize: 10,
                        color: ss.textMuted,
                      }}
                    >
                      {ticket.createdAt}
                    </span>
                    {ticket.sentAt && (
                      <div
                        style={{
                          fontSize: 9,
                          color: ss.ledGreen,
                          marginTop: 1,
                          fontFamily: ss.fontMono,
                        }}
                      >
                        Sent: {ticket.sentAt}
                      </div>
                    )}
                  </td>
                  <td
                    style={{
                      padding: "8px 10px",
                      borderBottom: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    {ticket.status === "Draft" && (
                      <button
                        onClick={() => setEditingId(ticket.id)}
                        style={{
                          padding: "3px 10px",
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
                        Review & Send
                      </button>
                    )}
                    {ticket.status === "Sent" && (
                      <span
                        style={{
                          fontSize: 10,
                          color: ss.textMuted,
                          fontFamily: ss.fontMono,
                        }}
                      >
                        ✓ Sent
                      </span>
                    )}
                    {ticket.status === "Skipped" && (
                      <span
                        style={{
                          fontSize: 10,
                          color: ss.textMuted,
                          fontFamily: ss.fontMono,
                        }}
                      >
                        Skipped
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editingTicket && (
        <TicketEditor
          jiraConfig={jiraConfig}
          onClose={() => setEditingId(null)}
          onSend={handleSend}
          onSkip={handleSkip}
          smtpConfig={smtpConfig}
          snowConfig={snowConfig}
          ticket={editingTicket}
        />
      )}
    </div>
  );
}
