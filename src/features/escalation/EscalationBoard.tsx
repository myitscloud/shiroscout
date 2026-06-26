import { useCallback, useEffect, useState } from "react";
import { useSs } from "@/features/shell/theme";
import {
  escalationGetTickets,
  escalationCreateTicket,
  escalationUpdateStatus,
  escalationAssignTicket,
  escalationGetSummary,
} from "@/lib/tauri-commands";
import type { EscalationTicket, EscalationBoardSummary, EscalationLevel, TicketStatus } from "./types";

function levelColor(level: EscalationLevel) {
  const c: Record<string, string> = { L1: "#34a853", L2: "#fbbc04", L3: "#ea4335" };
  return c[level] || "#888";
}

function statusColor(status: TicketStatus) {
  const c: Record<string, string> = { Open: "#58a6ff", InProgress: "#fbbc04", Resolved: "#34a853", Escalated: "#ea4335", Closed: "#888" };
  return c[status] || "#888";
}

export function EscalationBoard() {
  const ss = useSs();
  const [tickets, setTickets] = useState<EscalationTicket[]>([]);
  const [summary, setSummary] = useState<EscalationBoardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<EscalationTicket | null>(null);
  const [form, setForm] = useState({ title: "", description: "", targetPc: "", createdBy: "", level: "L1" as EscalationLevel, tags: "" });
  const [assignInput, setAssignInput] = useState("");
  const [resolutionInput, setResolutionInput] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [t, s] = await Promise.all([escalationGetTickets(), escalationGetSummary()]);
      setTickets(t);
      setSummary(s);
    } catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const handleCreate = async () => {
    if (!form.title.trim()) return;
    try {
      await escalationCreateTicket(form.title, form.description, form.targetPc, form.createdBy, form.level, form.tags.split(",").map(t => t.trim()).filter(Boolean));
      setShowForm(false);
      setForm({ title: "", description: "", targetPc: "", createdBy: "", level: "L1", tags: "" });
      await refresh();
    } catch (e) { setError(String(e)); }
  };

  const handleStatus = async (id: string, status: string) => {
    try { await escalationUpdateStatus(id, status, resolutionInput); await refresh(); setResolutionInput(""); }
    catch (e) { setError(String(e)); }
  };

  const handleAssign = async (id: string) => {
    if (!assignInput.trim()) return;
    try { await escalationAssignTicket(id, assignInput); await refresh(); setAssignInput(""); }
    catch (e) { setError(String(e)); }
  };

  const columns: { title: string; statuses: TicketStatus[] }[] = [
    { title: "Open", statuses: ["Open"] },
    { title: "In Progress / Escalated", statuses: ["InProgress", "Escalated"] },
    { title: "Resolved / Closed", statuses: ["Resolved", "Closed"] },
  ];

  return (
    <div style={{ padding: 24, maxWidth: 1200, margin: "0 auto", fontFamily: ss.fontUI }}>
      <style>{"@keyframes spin { to { transform: rotate(360deg) } }"}</style>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: ss.textPrimary }}>Triage Board</h2>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => setShowForm(!showForm)}
            style={{ padding: "6px 14px", borderRadius: 6, background: ss.accentBlueBg, border: `1px solid ${ss.accentBlueBorder}`, color: ss.accentBlue, cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI }}>
            {showForm ? "Cancel" : "+ New Ticket"}
          </button>
          <button onClick={refresh} disabled={loading}
            style={{ padding: "6px 14px", borderRadius: 6, background: ss.bgSurface, border: `1px solid ${ss.border}`, color: ss.textPrimary, cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI }}>
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: "8px 14px", borderRadius: 6, background: ss.badgeErrBg, border: `1px solid ${ss.badgeErr}`, color: ss.badgeErr, fontSize: 12, marginBottom: 16 }}>{error}</div>
      )}

      {summary && (
        <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
          {[
            { label: "Total", value: summary.totalTickets, color: ss.textPrimary },
            { label: "Open", value: summary.openTickets, color: "#58a6ff" },
            { label: "In Progress", value: summary.inProgress, color: "#fbbc04" },
            { label: "Escalated", value: summary.escalated, color: "#ea4335" },
            { label: "Resolved Today", value: summary.resolvedToday, color: "#34a853" },
          ].map(s => (
            <div key={s.label} style={{ flex: 1, padding: "10px 14px", borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}`, textAlign: "center" }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 10, color: ss.textSecondary, marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <div style={{ padding: 16, borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}`, marginBottom: 16 }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>Create Ticket</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <input placeholder="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} style={{ padding: "8px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontUI }} />
            <select value={form.level} onChange={e => setForm({ ...form, level: e.target.value as EscalationLevel })} style={{ padding: "8px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontUI }}>
              <option value="L1">L1</option><option value="L2">L2</option><option value="L3">L3</option>
            </select>
            <input placeholder="Target PC" value={form.targetPc} onChange={e => setForm({ ...form, targetPc: e.target.value })} style={{ padding: "8px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontUI }} />
            <input placeholder="Created By" value={form.createdBy} onChange={e => setForm({ ...form, createdBy: e.target.value })} style={{ padding: "8px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontUI }} />
          </div>
          <textarea placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3}
            style={{ width: "100%", marginTop: 10, padding: "8px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontUI, resize: "vertical", boxSizing: "border-box" }} />
          <input placeholder="Tags (comma-separated)" value={form.tags} onChange={e => setForm({ ...form, tags: e.target.value })}
            style={{ width: "100%", marginTop: 10, padding: "8px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontUI, boxSizing: "border-box" }} />
          <button onClick={handleCreate} style={{ marginTop: 10, padding: "8px 16px", borderRadius: 6, background: ss.accentBlueBg, border: `1px solid ${ss.accentBlueBorder}`, color: ss.accentBlue, cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI }}>Create Ticket</button>
        </div>
      )}

      {loading && tickets.length === 0 ? (
        <div style={{ textAlign: "center", padding: 60, color: ss.textSecondary }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={ss.textSecondary} strokeWidth="2" style={{ animation: "spin .8s linear infinite" }}><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
          <div style={{ marginTop: 8, fontSize: 13 }}>Loading tickets...</div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, minHeight: 300 }}>
          {columns.map(col => (
            <div key={col.title} style={{ borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}`, padding: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary, marginBottom: 10, paddingBottom: 8, borderBottom: `1px solid ${ss.border}` }}>{col.title}</div>
              {tickets.filter(t => col.statuses.includes(t.status)).map(ticket => (
                <div key={ticket.id}
                  onClick={() => setSelected(selected?.id === ticket.id ? null : ticket)}
                  style={{ padding: 10, marginBottom: 8, borderRadius: 6, background: ss.bgBase, border: `1px solid ${ss.border}`, borderLeft: `3px solid ${levelColor(ticket.level)}`, cursor: "pointer" }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary, marginBottom: 4 }}>{ticket.title}</div>
                  <div style={{ fontSize: 11, color: ss.textSecondary }}>{ticket.targetPc}</div>
                  {ticket.assignedTo && <div style={{ fontSize: 11, color: ss.textSecondary }}>👤 {ticket.assignedTo}</div>}
                  <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
                    <span style={{ padding: "1px 6px", borderRadius: 8, fontSize: 10, background: levelColor(ticket.level) + "22", color: levelColor(ticket.level), border: `1px solid ${levelColor(ticket.level)}` }}>{ticket.level}</span>
                    <span style={{ padding: "1px 6px", borderRadius: 8, fontSize: 10, background: statusColor(ticket.status) + "22", color: statusColor(ticket.status) }}>{ticket.status}</span>
                  </div>

                  {selected?.id === ticket.id && (
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${ss.border}` }}>
                      <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 6 }}>{ticket.description}</div>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 6 }}>
                        {ticket.status === "Open" && <button onClick={() => handleStatus(ticket.id, "InProgress")} style={{ padding: "3px 8px", borderRadius: 4, background: ss.badgeWarnBg, border: `1px solid ${ss.badgeWarn}`, color: ss.badgeWarn, cursor: "pointer", fontSize: 10, fontFamily: ss.fontUI }}>Start</button>}
                        {(ticket.status === "InProgress" || ticket.status === "Escalated") && (
                          <>
                            <button onClick={() => handleStatus(ticket.id, "Resolved")} style={{ padding: "3px 8px", borderRadius: 4, background: ss.badgeOkBg, border: `1px solid ${ss.badgeOk}`, color: ss.badgeOk, cursor: "pointer", fontSize: 10, fontFamily: ss.fontUI }}>Resolve</button>
                            <button onClick={() => handleStatus(ticket.id, "Escalated")} style={{ padding: "3px 8px", borderRadius: 4, background: ss.badgeErrBg, border: `1px solid ${ss.badgeErr}`, color: ss.badgeErr, cursor: "pointer", fontSize: 10, fontFamily: ss.fontUI }}>Escalate</button>
                          </>
                        )}
                        {ticket.status !== "Closed" && ticket.status !== "Resolved" && <button onClick={() => handleStatus(ticket.id, "Closed")} style={{ padding: "3px 8px", borderRadius: 4, background: "transparent", border: `1px solid ${ss.textSecondary}`, color: ss.textSecondary, cursor: "pointer", fontSize: 10, fontFamily: ss.fontUI }}>Close</button>}
                      </div>
                      <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                        <input placeholder="Assign to..." value={assignInput} onChange={e => setAssignInput(e.target.value)} style={{ flex: 1, padding: "4px 6px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 11, fontFamily: ss.fontUI }} />
                        <button onClick={() => handleAssign(ticket.id)} style={{ padding: "4px 8px", borderRadius: 4, background: ss.accentBlueBg, border: `1px solid ${ss.accentBlueBorder}`, color: ss.accentBlue, cursor: "pointer", fontSize: 10, fontFamily: ss.fontUI }}>Assign</button>
                      </div>
                      {(ticket.status === "Resolved" || ticket.status === "Closed") && (
                        <div style={{ marginTop: 6 }}>
                          <input placeholder="Resolution notes..." value={resolutionInput} onChange={e => setResolutionInput(e.target.value)} style={{ width: "100%", padding: "4px 6px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 11, fontFamily: ss.fontUI, boxSizing: "border-box" }} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {tickets.filter(t => col.statuses.includes(t.status)).length === 0 && (
                <div style={{ textAlign: "center", padding: 20, color: ss.textSecondary, fontSize: 11 }}>No tickets</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}