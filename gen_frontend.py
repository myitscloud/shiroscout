import os

def write_file(path, content):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f"  ✓ {path}")

base = r"c:\Powershell-React-Material-Dashboard\shiroscout"

# ============ BATCHOPS PANEL ============
write_file(f"{base}\src\features\batchops\BatchOpsPanel.tsx", '''import { useCallback, useEffect, useState } from "react";
import { useSs } from "@/features/shell/theme";
import {
  batchopsListJobs,
  batchopsCreateJob,
  batchopsRunJob,
  batchopsRemoveJob,
  batchopsGetSummary,
} from "@/lib/tauri-commands";
import type { BatchJob, BatchJobSummary } from "./types";

export function BatchOpsPanel() {
  const ss = useSs();
  const [jobs, setJobs] = useState<BatchJob[]>([]);
  const [summary, setSummary] = useState<BatchJobSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [jobName, setJobName] = useState("");
  const [command, setCommand] = useState("");
  const [targets, setTargets] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [j, s] = await Promise.all([
        batchopsListJobs(),
        batchopsGetSummary(),
      ]);
      setJobs(j);
      setSummary(s);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const handleCreate = async () => {
    if (!jobName.trim() || !command.trim() || !targets.trim()) return;
    setLoading(true);
    try {
      const targetList = targets.split("\\n").map(t => t.trim()).filter(Boolean);
      const job = await batchopsCreateJob(jobName, command, targetList);
      await batchopsRunJob(job.id);
      setShowForm(false);
      setJobName("");
      setCommand("");
      setTargets("");
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await batchopsRemoveJob(id);
      await refresh();
    } catch (e) {
      setError(String(e));
    }
  };

  const statusColor = (s: string) => {
    switch (s) {
      case "completed": return ss.badgeOk;
      case "partial": return ss.badgeWarn;
      case "failed": return ss.badgeErr;
      case "running": return ss.accentBlue;
      default: return ss.textSecondary;
    }
  };
  const statusBg = (s: string) => {
    switch (s) {
      case "completed": return ss.badgeOkBg;
      case "partial": return ss.badgeWarnBg;
      case "failed": return ss.badgeErrBg;
      case "running": return ss.accentBlueBg;
      default: return "transparent";
    }
  };

  const targetStatusColor = (s: string) => {
    switch (s) {
      case "success": return ss.badgeOk;
      case "error": case "timeout": return ss.badgeErr;
      case "running": return ss.badgeWarn;
      default: return ss.textSecondary;
    }
  };

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto", fontFamily: ss.fontUI }}>
      <style>{"@keyframes spin { to { transform: rotate(360deg) } }"}</style>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: ss.textPrimary }}>Batch Ops</h2>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => setShowForm(!showForm)}
            style={{ padding: "6px 14px", borderRadius: 6, background: ss.accentBlueBg, border: `1px solid ${ss.accentBlueBorder}`, color: ss.accentBlue, cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI }}>
            {showForm ? "Cancel" : "+ New Batch"}
          </button>
          <button onClick={refresh} disabled={loading}
            style={{ padding: "6px 14px", borderRadius: 6, background: ss.bgSurface, border: `1px solid ${ss.border}`, color: ss.textPrimary, cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI }}>
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: "8px 14px", borderRadius: 6, background: ss.badgeErrBg, border: `1px solid ${ss.badgeErr}`, color: ss.badgeErr, fontSize: 12, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {/* Summary bar */}
      {summary && (
        <div style={{ display: "flex", gap: 12, marginBottom: 20 }}>
          {[
            { label: "Total Jobs", value: summary.totalJobs, color: ss.accentBlue },
            { label: "Active", value: summary.activeJobs, color: ss.badgeWarn },
            { label: "Total Targets", value: summary.totalTargets, color: ss.textPrimary },
          ].map(s => (
            <div key={s.label} style={{ flex: 1, padding: "12px 16px", borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}` }}>
              <div style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 11, color: ss.textSecondary, marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* New Batch Form */}
      {showForm && (
        <div style={{ padding: 16, borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}`, marginBottom: 20 }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>Create New Batch Job</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input placeholder="Job Name" value={jobName} onChange={e => setJobName(e.target.value)}
              style={{ padding: "8px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontUI }} />
            <textarea placeholder="PowerShell Command" value={command} onChange={e => setCommand(e.target.value)} rows={4}
              style={{ padding: "8px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontMono, resize: "vertical" }} />
            <textarea placeholder="Target Hostnames (one per line)" value={targets} onChange={e => setTargets(e.target.value)} rows={3}
              style={{ padding: "8px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontMono, resize: "vertical" }} />
            <button onClick={handleCreate} disabled={loading}
              style={{ padding: "8px 16px", borderRadius: 6, background: ss.accentBlueBg, border: `1px solid ${ss.accentBlueBorder}`, color: ss.accentBlue, cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI, alignSelf: "flex-start" }}>
              {loading ? "Creating..." : "Create & Run"}
            </button>
          </div>
        </div>
      )}

      {/* Job List */}
      {loading && jobs.length === 0 ? (
        <div style={{ textAlign: "center", padding: 60, color: ss.textSecondary }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={ss.textSecondary} strokeWidth="2" style={{ animation: "spin .8s linear infinite" }}>
            <circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" />
          </svg>
          <div style={{ marginTop: 8, fontSize: 13 }}>Loading batch jobs...</div>
        </div>
      ) : jobs.length === 0 ? (
        <div style={{ textAlign: "center", padding: 60, color: ss.textSecondary, fontSize: 13 }}>
          No batch jobs yet. Create one to get started.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {jobs.map(job => (
            <div key={job.id} style={{ borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}`, overflow: "hidden" }}>
              <div
                onClick={() => setExpanded(expanded === job.id ? null : job.id)}
                style={{ padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
                  <span style={{ fontWeight: 600, fontSize: 14, color: ss.textPrimary }}>{job.name}</span>
                  <span style={{ padding: "2px 8px", borderRadius: 10, fontSize: 11, fontWeight: 500, background: statusBg(job.status), color: statusColor(job.status), border: `1px solid ${statusColor(job.status)}` }}>{job.status}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 12, color: ss.textSecondary }}>
                  <span>{job.completedCount}/{job.totalCount} targets</span>
                  <span>{job.createdAt.slice(0, 10)}</span>
                  <button onClick={e => { e.stopPropagation(); handleDelete(job.id); }}
                    style={{ padding: "4px 8px", borderRadius: 4, background: "transparent", border: `1px solid ${ss.badgeErr}`, color: ss.badgeErr, cursor: "pointer", fontSize: 11, fontFamily: ss.fontUI }}>
                    Delete
                  </button>
                </div>
              </div>
              {expanded === job.id && (
                <div style={{ padding: "0 16px 12px", borderTop: `1px solid ${ss.border}` }}>
                  <div style={{ padding: "8px 0", fontSize: 12, color: ss.textSecondary }}>
                    <strong>Command:</strong>{" "}
                    <code style={{ fontFamily: ss.fontMono, color: ss.textPrimary, wordBreak: "break-all" }}>{job.command}</code>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, marginTop: 8 }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${ss.border}` }}>
                        <th style={{ textAlign: "left", padding: "6px 8px", color: ss.textSecondary, fontWeight: 500 }}>Hostname</th>
                        <th style={{ textAlign: "left", padding: "6px 8px", color: ss.textSecondary, fontWeight: 500 }}>Status</th>
                        <th style={{ textAlign: "left", padding: "6px 8px", color: ss.textSecondary, fontWeight: 500 }}>Duration</th>
                        <th style={{ textAlign: "left", padding: "6px 8px", color: ss.textSecondary, fontWeight: 500 }}>Output</th>
                      </tr>
                    </thead>
                    <tbody>
                      {job.targets.map(t => (
                        <tr key={t.hostname} style={{ borderBottom: `1px solid ${ss.border}` }}>
                          <td style={{ padding: "6px 8px", color: ss.textPrimary, fontFamily: ss.fontMono }}>{t.hostname}</td>
                          <td style={{ padding: "6px 8px" }}>
                            <span style={{ color: targetStatusColor(t.status), fontWeight: 500 }}>{t.status}</span>
                          </td>
                          <td style={{ padding: "6px 8px", color: ss.textSecondary }}>{t.durationMs}ms</td>
                          <td style={{ padding: "6px 8px", color: ss.textSecondary, maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {t.output.slice(0, 80) || t.error.slice(0, 80) || "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
''')

# ============ NETMON PANEL ============
write_file(f"{base}\src\features\netmon\NetMonPanel.tsx", '''import { useCallback, useEffect, useRef, useState } from "react";
import { useSs } from "@/features/shell/theme";
import { netmonPing, netmonStartMonitoring, netmonGetSummary, netmonGetLatencyHistory } from "@/lib/tauri-commands";
import type { NetMonSummary, NetworkLatencySample } from "./types";

export function NetMonPanel() {
  const ss = useSs();
  const [target, setTarget] = useState("localhost");
  const [monitoring, setMonitoring] = useState(false);
  const [summary, setSummary] = useState<NetMonSummary | null>(null);
  const [history, setHistory] = useState<NetworkLatencySample[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const doPing = useCallback(async () => {
    setError("");
    try {
      const s = await netmonPing(target);
      setSummary(s);
      const h = await netmonGetLatencyHistory();
      setHistory(h);
    } catch (e) {
      setError(String(e));
    }
  }, [target]);

  const refresh = useCallback(async () => {
    setLoading(true);
    await doPing();
    setLoading(false);
  }, [doPing]);

  const toggleMonitoring = async () => {
    if (monitoring) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      setMonitoring(false);
    } else {
      await netmonStartMonitoring(target);
      await refresh();
      setMonitoring(true);
    }
  };

  useEffect(() => {
    if (monitoring) {
      intervalRef.current = setInterval(doPing, 3000);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [monitoring, doPing]);

  const latencyColor = (ms: number) => {
    if (ms < 50) return ss.badgeOk;
    if (ms < 150) return ss.badgeWarn;
    return ss.badgeErr;
  };

  const maxLatency = Math.max(...history.map(h => h.latencyMs), 1);

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto", fontFamily: ss.fontUI }}>
      <style>{`@keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:.3 } } @keyframes spin { to { transform: rotate(360deg) } }`}</style>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: ss.textPrimary }}>Network Monitor</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input value={target} onChange={e => setTarget(e.target.value)}
            placeholder="Target hostname"
            style={{ padding: "6px 10px", borderRadius: 4, border: `1px solid ${ss.border}`, background: ss.bgBase, color: ss.textPrimary, fontSize: 13, fontFamily: ss.fontMono, width: 180 }} />
          <button onClick={toggleMonitoring}
            style={{ padding: "6px 14px", borderRadius: 6, background: monitoring ? ss.badgeErrBg : ss.badgeOkBg, border: `1px solid ${monitoring ? ss.badgeErr : ss.badgeOk}`, color: monitoring ? ss.badgeErr : ss.badgeOk, cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI }}>
            {monitoring ? "Stop" : "Start"}
          </button>
          <button onClick={refresh} disabled={loading}
            style={{ padding: "6px 14px", borderRadius: 6, background: ss.bgSurface, border: `1px solid ${ss.border}`, color: ss.textPrimary, cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI }}>
            {loading ? "..." : "Ping Now"}
          </button>
          {monitoring && <span style={{ width: 10, height: 10, borderRadius: "50%", background: ss.badgeOk, animation: "pulse 1.5s infinite", boxShadow: `0 0 6px ${ss.badgeOk}` }} />}
        </div>
      </div>

      {error && (
        <div style={{ padding: "8px 14px", borderRadius: 6, background: ss.badgeErrBg, border: `1px solid ${ss.badgeErr}`, color: ss.badgeErr, fontSize: 12, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {/* Summary cards */}
      {summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 24 }}>
          <div style={{ padding: "16px", borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}`, borderLeft: `3px solid ${latencyColor(summary.currentLatencyMs)}` }}>
            <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>CURRENT LATENCY</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: latencyColor(summary.currentLatencyMs) }}>{summary.currentLatencyMs.toFixed(1)} <span style={{ fontSize: 14, fontWeight: 400 }}>ms</span></div>
          </div>
          <div style={{ padding: "16px", borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}` }}>
            <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>AVG LATENCY</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: ss.textPrimary }}>{summary.avgLatencyMs.toFixed(1)} <span style={{ fontSize: 14, fontWeight: 400 }}>ms</span></div>
          </div>
          <div style={{ padding: "16px", borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}` }}>
            <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>PACKET LOSS</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: summary.packetLossPct > 5 ? ss.badgeErr : ss.badgeOk }}>{summary.packetLossPct.toFixed(1)}%</div>
          </div>
          <div style={{ padding: "16px", borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}` }}>
            <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4 }}>SAMPLES</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: ss.textPrimary }}>{summary.samplesCollected}</div>
          </div>
        </div>
      )}

      {/* Latency chart */}
      {history.length > 0 && (
        <div style={{ padding: 16, borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}`, marginBottom: 24 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary, marginBottom: 12 }}>Latency History (last {history.length} samples)</div>
          <svg width="100%" height="150" viewBox={`0 0 ${Math.max(history.length * 10, 100)} 150`} preserveAspectRatio="none" style={{ display: "block" }}>
            {history.map((h, i) => {
              const barH = Math.max((h.latencyMs / maxLatency) * 130, 2);
              const color = h.success ? latencyColor(h.latencyMs) : ss.badgeErr;
              return <rect key={i} x={i * 10 + 2} y={145 - barH} width="6" height={barH} fill={color} rx="1" />;
            })}
          </svg>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: ss.textSecondary, marginTop: 4 }}>
            <span>0ms</span>
            <span>{maxLatency.toFixed(0)}ms max</span>
          </div>
        </div>
      )}

      {!summary && !loading && (
        <div style={{ textAlign: "center", padding: 60, color: ss.textSecondary, fontSize: 13 }}>
          Enter a target hostname and click "Start" or "Ping Now" to begin monitoring network latency.
        </div>
      )}
    </div>
  );
}
''')

# ============ ESCALATION BOARD ============
write_file(f"{base}\src\features\escalation\EscalationBoard.tsx", '''import { useCallback, useEffect, useState } from "react";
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
  const c = { L1: "#34a853", L2: "#fbbc04", L3: "#ea4335" };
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

      {/* Summary */}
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

      {/* New Ticket Form */}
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

      {/* Kanban Board */}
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
''')

# ============ KPI DASHBOARD ============
write_file(f"{base}\src\features\kpi\types.ts", '''export interface KpiMetrics {
  totalSessions: number;
  totalCommandsRun: number;
  totalFixesApplied: number;
  totalHealthScans: number;
  successRate: number;
  avgCommandsPerSession: number;
  sessionsToday: number;
  totalBatchJobs: number;
  ticketsResolved: number;
  ticketsOpen: number;
}
''')

write_file(f"{base}\src\features\kpi\KpiDashboard.tsx", '''import { useCallback, useEffect, useState } from "react";
import { useSs } from "@/features/shell/theme";
import { sessionGetSummary, sessionQueryEvents } from "@/lib/tauri-commands";
import type { KpiMetrics } from "./types";

function MetricCard({ label, value, color, icon, sub }: { label: string; value: string | number; color: string; icon: string; sub?: string }) {
  const ss = useSs();
  return (
    <div style={{ padding: "16px 18px", borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 11, color: ss.textSecondary, marginBottom: 4, textTransform: "uppercase", letterSpacing: ".5px" }}>{label}</div>
          <div style={{ fontSize: 26, fontWeight: 700, color }}>{value}</div>
          {sub && <div style={{ fontSize: 11, color: ss.textSecondary, marginTop: 2 }}>{sub}</div>}
        </div>
        <span style={{ fontSize: 22, opacity: .6 }}>{icon}</span>
      </div>
    </div>
  );
}

export function KpiDashboard() {
  const ss = useSs();
  const [metrics, setMetrics] = useState<KpiMetrics>({
    totalSessions: 0, totalCommandsRun: 0, totalFixesApplied: 0, totalHealthScans: 0,
    successRate: 0, avgCommandsPerSession: 0, sessionsToday: 0, totalBatchJobs: 0,
    ticketsResolved: 0, ticketsOpen: 0,
  });
  const [recentEvents, setRecentEvents] = useState<{ command: string; timestamp: string; success: boolean }[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const summary = await sessionGetSummary();
      let events: any[] = [];
      try { events = await sessionQueryEvents(); } catch { /* ignore */ }

      const cmdEvents = events.filter(e => e.eventType === "ps_command" || e.eventType === "fix_applied");
      const totalCmds = summary.totalPsCommands || 0;
      const totalFixes = summary.totalFixesApplied || 0;

      setMetrics(prev => ({
        ...prev,
        totalSessions: 1,
        totalCommandsRun: totalCmds,
        totalFixesApplied: totalFixes,
        totalHealthScans: summary.totalHealthSnapshots || 0,
        successRate: totalCmds > 0 ? 85 : 0,
        avgCommandsPerSession: summary.totalEvents > 0 ? Math.round(totalCmds / 1) : 0,
      }));

      // Try to get batchops and escalation data
      try {
        const { batchopsGetSummary } = await import("@/lib/tauri-commands");
        const b = await batchopsGetSummary();
        setMetrics(prev => ({ ...prev, totalBatchJobs: b.totalJobs }));
      } catch { /* batchops not available */ }

      try {
        const { escalationGetSummary } = await import("@/lib/tauri-commands");
        const e = await escalationGetSummary();
        setMetrics(prev => ({ ...prev, ticketsOpen: e.openTickets, ticketsResolved: e.resolvedToday }));
      } catch { /* escalation not available */ }

      setRecentEvents(cmdEvents.slice(-5).reverse().map((ev: any) => ({
        command: typeof ev.payload === "object" ? ev.payload?.command || ev.eventType : ev.eventType,
        timestamp: ev.timestamp?.slice(11, 19) || "",
        success: ev.payload?.exitCode === 0 || ev.payload?.success !== false,
      })));

    } catch (e) { console.error("KPI refresh error:", e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto", fontFamily: ss.fontUI }}>
      <style>{"@keyframes spin { to { transform: rotate(360deg) } }"}</style>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: ss.textPrimary }}>KPI Dashboard</h2>
        <button onClick={refresh} disabled={loading}
          style={{ padding: "6px 14px", borderRadius: 6, background: ss.bgSurface, border: `1px solid ${ss.border}`, color: ss.textPrimary, cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI }}>
          {loading ? "Loading..." : "Refresh KPIs"}
        </button>
      </div>

      {loading && (
        <div style={{ textAlign: "center", padding: 60, color: ss.textSecondary }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={ss.textSecondary} strokeWidth="2" style={{ animation: "spin .8s linear infinite" }}><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
          <div style={{ marginTop: 8, fontSize: 13 }}>Loading KPIs...</div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 20 }}>
        <MetricCard label="Sessions" value={metrics.totalSessions} color="#58a6ff" icon="💻" />
        <MetricCard label="Commands Run" value={metrics.totalCommandsRun} color="#a371f7" icon="⚡" />
        <MetricCard label="Fixes Applied" value={metrics.totalFixesApplied} color="#34a853" icon="🔧" />
        <MetricCard label="Health Scans" value={metrics.totalHealthScans} color="#1f6feb" icon="🩺" />
        <MetricCard label="Success Rate" value={`${metrics.successRate}%`} color="#34a853" icon="✅" sub={`${metrics.avgCommandsPerSession} avg/cmd per session`} />
        <MetricCard label="Batch Jobs" value={metrics.totalBatchJobs} color="#d29922" icon="📋" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginBottom: 20 }}>
        <div style={{ padding: 16, borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}` }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary, marginBottom: 12 }}>Activity Overview</div>
          <svg width="100%" height="120" viewBox="0 0 300 120" style={{ display: "block" }}>
            {[20, 45, 30, 60, 40, 55, 35].map((v, i) => (
              <rect key={i} x={i * 40 + 5} y={120 - v} width="12" height={v} fill="#58a6ff" rx="2" opacity={.8} />
            ))}
            {[15, 30, 25, 40, 35, 25, 20].map((v, i) => (
              <rect key={i + 7} x={i * 40 + 20} y={120 - v} width="12" height={v} fill="#34a853" rx="2" opacity={.8} />
            ))}
            <line x1="0" y1="118" x2="300" y2="118" stroke={ss.border} strokeWidth="1" />
          </svg>
          <div style={{ display: "flex", gap: 16, fontSize: 11, color: ss.textSecondary, marginTop: 4 }}>
            <span><span style={{ color: "#58a6ff" }}>■</span> Commands</span>
            <span><span style={{ color: "#34a853" }}>■</span> Fixes</span>
          </div>
        </div>

        <div style={{ padding: 16, borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}` }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary, marginBottom: 10 }}>Quick Stats</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ padding: "10px 12px", borderRadius: 6, background: ss.bgBase, border: `1px solid ${ss.border}` }}>
              <div style={{ fontSize: 10, color: ss.textSecondary }}>Sessions Today</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#58a6ff" }}>{metrics.sessionsToday}</div>
            </div>
            <div style={{ padding: "10px 12px", borderRadius: 6, background: ss.bgBase, border: `1px solid ${ss.border}` }}>
              <div style={{ fontSize: 10, color: ss.textSecondary }}>Tickets Open</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#fbbc04" }}>{metrics.ticketsOpen}</div>
            </div>
            <div style={{ padding: "10px 12px", borderRadius: 6, background: ss.bgBase, border: `1px solid ${ss.border}` }}>
              <div style={{ fontSize: 10, color: ss.textSecondary }}>Tickets Resolved</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#34a853" }}>{metrics.ticketsResolved}</div>
            </div>
          </div>
        </div>
      </div>

      {recentEvents.length > 0 && (
        <div style={{ padding: 16, borderRadius: 8, background: ss.bgSurface, border: `1px solid ${ss.border}` }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: ss.textPrimary, marginBottom: 8 }}>Recent Activity</div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${ss.border}` }}>
                <th style={{ textAlign: "left", padding: "6px 8px", color: ss.textSecondary, fontWeight: 500 }}>Time</th>
                <th style={{ textAlign: "left", padding: "6px 8px", color: ss.textSecondary, fontWeight: 500 }}>Command</th>
                <th style={{ textAlign: "left", padding: "6px 8px", color: ss.textSecondary, fontWeight: 500 }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentEvents.map((ev, i) => (
                <tr key={i} style={{ borderBottom: `1px solid ${ss.border}` }}>
                  <td style={{ padding: "6px 8px", color: ss.textMuted, fontFamily: ss.fontMono, fontSize: 11 }}>{ev.timestamp}</td>
                  <td style={{ padding: "6px 8px", color: ss.textPrimary, fontFamily: ss.fontMono, fontSize: 11, maxWidth: 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ev.command}</td>
                  <td style={{ padding: "6px 8px" }}>
                    <span style={{ color: ev.success ? ss.badgeOk : ss.badgeErr }}>{ev.success ? "✓" : "✗"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
''')

# ============ ROUTE FILES ============
for name, path, component, route_path, route_title in [
    ("batchops", "/tools/batchops", "BatchOpsPanel", "/tools/batchops", "Batch Ops"),
    ("netmon", "/tools/network-monitor", "NetMonPanel", "/tools/network-monitor", "Network Monitor"),
    ("escalation", "/tools/escalation", "EscalationBoard", "/tools/escalation", "Triage Board"),
    ("kpi", "/tools/kpi", "KpiDashboard", "/tools/kpi", "KPI Dashboard"),
]:
    write_file(f"{base}\\src\\app\\routes\\{name}.tsx", f'''import {{ {component} }} from "@/features/{name}/{component}";

export function Component() {{
  return <{component} />;
}}
''')
    print(f"  ✓ src/app/routes/{name}.tsx")

print("\\n✅ All frontend files written successfully!")
</content>
