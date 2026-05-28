import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { clearFixHistory, getFixHistory } from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
interface FixRecord {
  duration_ms: number;
  fix_cmd: string;
  fix_name: string;
  id: number;
  machine: string;
  output: string;
  result: string; // "success" | "failure"
  timestamp: string;
}

type ResultFilter = "All" | "success" | "failure";

// ─── Fix History page ─────────────────────────────────────────
export default function FixHistory() {
  const { addLog } = useEnvironment();
  const [records, setRecords] = useState<FixRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [resultFilter, setResultFilter] = useState<ResultFilter>("All");
  const [machineSearch, setMachineSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [clearing, setClearing] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = (await getFixHistory(200)) as unknown as FixRecord[];
      setRecords(data);
      addLog("log-info", `[HIST] Loaded ${data.length} fix records`);
    } catch (err) {
      addLog(
        "log-err",
        `[ERR] Failed to load fix history: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (resultFilter !== "All" && r.result !== resultFilter) {
        return false;
      }
      if (
        machineSearch &&
        !r.machine.toLowerCase().includes(machineSearch.toLowerCase())
      ) {
        return false;
      }
      if (dateFrom && r.timestamp < dateFrom) {
        return false;
      }
      if (dateTo && r.timestamp > `${dateTo}T23:59:59`) {
        return false;
      }
      return true;
    });
  }, [records, resultFilter, machineSearch, dateFrom, dateTo]);

  const counts = useMemo(
    () => ({
      failure: records.filter((r) => r.result === "failure").length,
      success: records.filter((r) => r.result === "success").length,
    }),
    [records]
  );

  async function clearHistory() {
    if (
      !window.confirm(
        "Clear all fix history?\n\nThis will permanently delete all records from the database."
      )
    ) {
      return;
    }
    setClearing(true);
    try {
      await clearFixHistory();
      setRecords([]);
      setExpanded(null);
      addLog("log-ok", "[HIST] Fix history cleared");
    } catch (err) {
      addLog(
        "log-err",
        `[ERR] Clear failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setClearing(false);
    }
  }

  function exportCsv() {
    const header = "ID,Machine,Fix Name,Command,Result,Duration (ms),Timestamp";
    const rows = filtered.map((r) =>
      [
        r.id,
        r.machine,
        r.fix_name,
        r.fix_cmd,
        r.result,
        r.duration_ms,
        r.timestamp,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = [header, ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fix_history_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addLog("log-ok", `[HIST] Exported ${filtered.length} records to CSV`);
  }

  function formatDuration(ms: number) {
    return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
  }
  function formatTimestamp(ts: string) {
    try {
      return new Date(ts).toLocaleString();
    } catch {
      return ts;
    }
  }

  const tdBorder = (id: number): React.CSSProperties => ({
    padding: "6px 10px",
    borderBottom: expanded === id ? "none" : `1px solid ${ss.borderSubtle}`,
  });

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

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
              <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            Fix History
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            SQLite log of all fixes applied — success and failure records
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            disabled={loading}
            onClick={() => loadHistory()}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "6px 12px",
              borderRadius: 6,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
              fontSize: 11,
              cursor: loading ? "wait" : "pointer",
              fontFamily: ss.fontUI,
            }}
            type="button"
          >
            Refresh
          </button>
          <button
            disabled={filtered.length === 0}
            onClick={exportCsv}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "6px 12px",
              borderRadius: 6,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
              fontSize: 11,
              cursor: filtered.length === 0 ? "default" : "pointer",
              fontFamily: ss.fontUI,
              opacity: filtered.length === 0 ? 0.5 : 1,
            }}
            type="button"
          >
            Export CSV
          </button>
          <button
            disabled={clearing || records.length === 0}
            onClick={clearHistory}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "6px 12px",
              borderRadius: 6,
              background: records.length === 0 ? ss.bgRaised : ss.badgeErrBg,
              border: `1px solid ${records.length === 0 ? ss.border : "rgba(248,81,73,.3)"}`,
              color: records.length === 0 ? ss.textMuted : ss.badgeErr,
              fontSize: 11,
              cursor: clearing || records.length === 0 ? "default" : "pointer",
              fontFamily: ss.fontUI,
              opacity: records.length === 0 ? 0.5 : 1,
            }}
            type="button"
          >
            Clear History
          </button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        {[
          {
            bg: ss.badgeInfoBg,
            color: ss.badgeInfo,
            count: records.length,
            label: "Total",
          },
          {
            bg: ss.badgeOkBg,
            color: ss.badgeOk,
            count: counts.success,
            label: "Success",
          },
          {
            bg: ss.badgeErrBg,
            color: ss.badgeErr,
            count: counts.failure,
            label: "Failure",
          },
        ].map(({ label, count, color, bg }) => (
          <div
            key={label}
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 7,
              padding: "8px 14px",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span style={{ fontSize: 11, color: ss.textSecondary }}>
              {label}
            </span>
            <span
              style={{
                fontFamily: ss.fontMono,
                fontSize: 13,
                fontWeight: 600,
                color,
                background: bg,
                padding: "0 7px",
                borderRadius: 10,
              }}
            >
              {count}
            </span>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: "6px 10px",
          flexWrap: "wrap",
        }}
      >
        {(["All", "success", "failure"] as ResultFilter[]).map((f) => (
          <button
            key={f}
            onClick={() => setResultFilter(f)}
            style={{
              padding: "4px 10px",
              borderRadius: 5,
              fontSize: 11,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              background: resultFilter === f ? ss.bgActive : "none",
              border: `1px solid ${resultFilter === f ? ss.border : "transparent"}`,
              color:
                resultFilter === f
                  ? f === "success"
                    ? ss.badgeOk
                    : f === "failure"
                      ? ss.badgeErr
                      : ss.textPrimary
                  : ss.textSecondary,
              transition: "all .12s",
            }}
            type="button"
          >
            {f === "All" ? "All" : f === "success" ? "Success" : "Failure"}
          </button>
        ))}
        <div
          style={{
            width: 1,
            height: 20,
            background: ss.border,
            margin: "0 4px",
            flexShrink: 0,
          }}
        />
        <input
          onChange={(e) => setMachineSearch(e.target.value)}
          placeholder="Machine…"
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textPrimary,
            fontFamily: ss.fontUI,
            fontSize: 11,
            padding: "2px 8px",
            outline: "none",
            height: 26,
          }}
          value={machineSearch}
        />
        <span style={{ fontSize: 10, color: ss.textMuted }}>From:</span>
        <input
          onChange={(e) => setDateFrom(e.target.value)}
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textPrimary,
            fontFamily: ss.fontUI,
            fontSize: 11,
            padding: "2px 6px",
            outline: "none",
            height: 26,
            colorScheme: "dark",
          }}
          type="date"
          value={dateFrom}
        />
        <span style={{ fontSize: 10, color: ss.textMuted }}>To:</span>
        <input
          onChange={(e) => setDateTo(e.target.value)}
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textPrimary,
            fontFamily: ss.fontUI,
            fontSize: 11,
            padding: "2px 6px",
            outline: "none",
            height: 26,
            colorScheme: "dark",
          }}
          type="date"
          value={dateTo}
        />
        <div style={{ flex: 1 }} />
        <span
          style={{ fontSize: 10, color: ss.textMuted, fontFamily: ss.fontMono }}
        >
          {filtered.length} records
        </span>
      </div>

      {records.length === 0 && !loading ? (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            padding: "40px 20px",
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontSize: 14,
              fontWeight: 600,
              color: ss.textSecondary,
              marginBottom: 6,
            }}
          >
            No fix history yet
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted }}>
            Fix records are written to SQLite when Quick Fixes are applied
          </div>
        </div>
      ) : (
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
              <tr>
                {[
                  { label: "", w: 28 },
                  { label: "Timestamp" },
                  { label: "Machine" },
                  { label: "Fix Name" },
                  { label: "Result", w: 90 },
                  { label: "Duration", w: 80 },
                ].map(({ label, w }) => (
                  <th
                    key={label || "x"}
                    style={{
                      padding: "7px 10px",
                      textAlign: "left",
                      fontSize: 10,
                      fontWeight: 600,
                      color: ss.textMuted,
                      textTransform: "uppercase",
                      letterSpacing: ".06em",
                      borderBottom: `1px solid ${ss.border}`,
                      background: ss.bgRaised,
                      width: w,
                    }}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((record, i) => (
                <Fragment key={record.id}>
                  <tr
                    onClick={() =>
                      setExpanded((e) => (e === record.id ? null : record.id))
                    }
                    style={{
                      cursor: "pointer",
                      background: i % 2 === 0 ? "transparent" : ss.bgRaised,
                    }}
                  >
                    <td style={{ ...tdBorder(record.id), textAlign: "center" }}>
                      <svg
                        fill="none"
                        height="10"
                        stroke={ss.textMuted}
                        strokeWidth="2"
                        style={{
                          transform:
                            expanded === record.id
                              ? "rotate(180deg)"
                              : "rotate(0deg)",
                          transition: "transform .15s",
                        }}
                        viewBox="0 0 24 24"
                        width="10"
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </td>
                    <td style={tdBorder(record.id)}>
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 11,
                          color: ss.textMuted,
                          userSelect: "text",
                        }}
                      >
                        {formatTimestamp(record.timestamp)}
                      </span>
                    </td>
                    <td style={tdBorder(record.id)}>
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 11,
                          color: ss.textPrimary,
                          userSelect: "text",
                        }}
                      >
                        {record.machine}
                      </span>
                    </td>
                    <td style={tdBorder(record.id)}>
                      <span
                        style={{
                          fontSize: 12,
                          color: ss.textPrimary,
                          userSelect: "text",
                        }}
                      >
                        {record.fix_name}
                      </span>
                    </td>
                    <td style={tdBorder(record.id)}>
                      <span
                        style={{
                          fontSize: 10,
                          padding: "2px 8px",
                          borderRadius: 10,
                          fontFamily: ss.fontMono,
                          fontWeight: 600,
                          background:
                            record.result === "success"
                              ? ss.badgeOkBg
                              : ss.badgeErrBg,
                          color:
                            record.result === "success"
                              ? ss.badgeOk
                              : ss.badgeErr,
                        }}
                      >
                        {record.result}
                      </span>
                    </td>
                    <td style={tdBorder(record.id)}>
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 11,
                          color: ss.textMuted,
                        }}
                      >
                        {formatDuration(record.duration_ms)}
                      </span>
                    </td>
                  </tr>
                  {expanded === record.id && (
                    <tr>
                      <td
                        colSpan={6}
                        style={{
                          borderBottom: `1px solid ${ss.borderSubtle}`,
                          padding: 0,
                        }}
                      >
                        <div
                          style={{
                            background: ss.bgRaised,
                            padding: "10px 16px 14px",
                          }}
                        >
                          <div
                            style={{
                              fontSize: 10,
                              color: ss.textMuted,
                              marginBottom: 6,
                              fontFamily: ss.fontMono,
                            }}
                          >
                            Command: {record.fix_cmd}
                          </div>
                          <pre
                            style={{
                              fontFamily: ss.fontMono,
                              fontSize: 11,
                              color: ss.textSecondary,
                              background: ss.bgBase,
                              border: `1px solid ${ss.border}`,
                              borderRadius: 6,
                              padding: "10px 12px",
                              margin: 0,
                              overflowX: "auto",
                              whiteSpace: "pre-wrap",
                              wordBreak: "break-word",
                              userSelect: "text",
                              maxHeight: 200,
                              overflowY: "auto",
                            }}
                          >
                            {record.output || "(no output)"}
                          </pre>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
