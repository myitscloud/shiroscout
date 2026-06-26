import { useCallback, useEffect, useState } from "react";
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
      const targetList = targets.split("\n").map(t => t.trim()).filter(Boolean);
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