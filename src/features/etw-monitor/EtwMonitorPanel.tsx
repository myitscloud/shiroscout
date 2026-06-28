// src/features/etw-monitor/EtwMonitorPanel.tsx
// Wave 6.4 — ETW Event Monitoring Panel

import { useCallback, useEffect, useRef, useState } from "react";
import { useSs } from "@/features/shell/theme";
import {
  etwStartProvider,
  etwStopMonitoring,
  etwGetEvents,
  etwSessionStatus,
} from "@/lib/tauri-commands";
import type { EtwEvent, EtwSessionInfo } from "./types";
import { ETW_PROVIDERS, SEVERITY_LABELS } from "./types";

const POLL_INTERVAL_MS = 2000;

export function EtwMonitorPanel() {
  const ss = useSs();
  const [session, setSession] = useState<EtwSessionInfo | null>(null);
  const [events, setEvents] = useState<EtwEvent[]>([]);
  const [selectedProvider, setSelectedProvider] = useState("security");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [viewSeconds, setViewSeconds] = useState(60);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Actions ──────────────────────────────────────────────

  const startETW = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      await etwStartProvider(selectedProvider);
      const s = await etwSessionStatus();
      setSession(s);
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(async () => {
        try {
          const evts = await etwGetEvents(viewSeconds);
          setEvents(evts);
          const s2 = await etwSessionStatus();
          setSession(s2);
        } catch { /* silent */ }
      }, POLL_INTERVAL_MS);
    } catch (e) {
      setError(String(e));
    }
    setLoading(false);
  }, [selectedProvider, viewSeconds]);

  const stopETW = useCallback(async () => {
    setError("");
    try {
      await etwStopMonitoring();
      setSession(null);
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    } catch (e) {
      setError(String(e));
    }
  }, []);

  const refreshEvents = useCallback(async () => {
    try {
      const evts = await etwGetEvents(viewSeconds);
      setEvents(evts);
    } catch (e) {
      setError(String(e));
    }
  }, [viewSeconds]);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  useEffect(() => {
    if (session?.active) {
      refreshEvents();
    }
  }, [viewSeconds, session?.active, refreshEvents]);

  // ── Helpers ───────────────────────────────────────────────

  const severityColor = (sev: string) => {
    switch (sev) {
      case "Critical": return ss.badgeErr;
      case "Security": return "#f59e0b";
      case "Hardware": return "#ef4444";
      case "Performance": return "#3b82f6";
      case "Warning": return ss.badgeWarn;
      case "Error": return ss.badgeErr;
      default: return ss.textSecondary;
    }
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts * 1000);
    return d.toLocaleTimeString();
  };

  const providerLabel = (id: string) =>
    ETW_PROVIDERS.find((p) => p.id === id)?.label ?? id;

  // ── Render ────────────────────────────────────────────────

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto", fontFamily: ss.fontUI }}>
      <style>{`
        @keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:.3 } }
        .etw-table { width: 100%; border-collapse: collapse; font-size: 13px; }
        .etw-table th { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); font-weight: 600; }
        .etw-table td { padding: 6px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
        .etw-table tr:hover td { background: var(--bg-hover); }
      `}</style>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: ss.textPrimary }}>
            ETW Event Monitor
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: 12, color: ss.textSecondary }}>
            Real-time Event Tracing for Windows — {session ? (session.mode === "native" ? "🟢 Native" : "🟡 Simulation") : "⚫ Stopped"}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select
            value={selectedProvider}
            onChange={(e) => setSelectedProvider(e.target.value)}
            disabled={!!session?.active}
            style={{
              padding: "6px 10px", borderRadius: 4, border: `1px solid ${ss.border}`,
              background: ss.bgBase, color: ss.textPrimary, fontSize: 13
            }}
          >
            {ETW_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>

          <button
            onClick={session?.active ? stopETW : startETW}
            disabled={loading}
            style={{
              padding: "6px 14px", borderRadius: 6,
              background: session?.active ? ss.badgeErrBg : ss.badgeOkBg,
              border: `1px solid ${session?.active ? ss.badgeErr : ss.badgeOk}`,
              color: session?.active ? ss.badgeErr : ss.badgeOk,
              cursor: "pointer", fontSize: 13, fontFamily: ss.fontUI,
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? "..." : session?.active ? "Stop" : `Start ${providerLabel(selectedProvider)}`}
          </button>

          <button
            onClick={refreshEvents}
            style={{
              padding: "6px 14px", borderRadius: 6,
              background: ss.bgSurface, border: `1px solid ${ss.border}`,
              color: ss.textPrimary, cursor: "pointer", fontSize: 13,
            }}
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Session Info */}
      {session && (
        <div style={{
          display: "flex", gap: 16, marginBottom: 16, padding: 12,
          background: ss.bgSurface, borderRadius: 8, border: `1px solid ${ss.border}`,
          fontSize: 12, color: ss.textSecondary
        }}>
          <span>Session: <strong style={{ color: ss.textPrimary }}>{session.sessionName}</strong></span>
          <span>Mode: <strong style={{ color: ss.textPrimary }}>{session.mode}</strong></span>
          <span>Event IDs: <strong style={{ color: ss.textPrimary }}>{session.monitoredEventIds.length}</strong></span>
          <span>Events collected: <strong style={{ color: ss.textPrimary }}>{events.length}</strong></span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{
          padding: "8px 12px", marginBottom: 12, borderRadius: 6,
          background: ss.badgeErrBg, border: `1px solid ${ss.badgeErr}`,
          color: ss.badgeErr, fontSize: 13
        }}>
          {error}
        </div>
      )}

      {/* Time filter */}
      <div style={{ marginBottom: 12, display: "flex", gap: 8, alignItems: "center", fontSize: 13, color: ss.textSecondary }}>
        <span>Show last:</span>
        {[30, 60, 120, 300].map((sec) => (
          <button
            key={sec}
            onClick={() => setViewSeconds(sec)}
            style={{
              padding: "3px 10px", borderRadius: 4,
              background: viewSeconds === sec ? ss.accentBlue : "transparent",
              border: `1px solid ${viewSeconds === sec ? ss.accentBlue : ss.border}`,
              color: viewSeconds === sec ? "#fff" : ss.textPrimary,
              cursor: "pointer", fontSize: 12,
            }}
          >
            {sec < 60 ? `${sec}s` : `${sec / 60}m`}
          </button>
        ))}
      </div>

      {/* Events table */}
      <div style={{
        background: ss.bgSurface, borderRadius: 8, border: `1px solid ${ss.border}`,
        overflow: "hidden"
      }}>
        <table className="etw-table" style={{ "--border": ss.border, "--bg-hover": ss.bgBase } as React.CSSProperties}>
          <thead>
            <tr>
              <th style={{ color: ss.textSecondary, width: 80 }}>Time</th>
              <th style={{ color: ss.textSecondary, width: 90 }}>Event ID</th>
              <th style={{ color: ss.textSecondary, width: 90 }}>Severity</th>
              <th style={{ color: ss.textSecondary }}>Message</th>
            </tr>
          </thead>
          <tbody>
            {events.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ padding: 24, textAlign: "center", color: ss.textSecondary, fontSize: 14 }}>
                  {session?.active
                    ? "Waiting for events... Ensure the provider is generating events."
                    : "Start a monitoring session to collect ETW events."}
                </td>
              </tr>
            ) : (
              events.slice().reverse().map((evt, i) => (
                <tr key={`${evt.timestamp}-${evt.eventId}-${i}`}>
                  <td style={{ fontFamily: ss.fontMono, color: ss.textSecondary, fontSize: 12 }}>
                    {formatTime(evt.timestamp)}
                  </td>
                  <td style={{ fontFamily: ss.fontMono, fontWeight: 600, color: ss.textPrimary }}>
                    {evt.eventId}
                  </td>
                  <td>
                    <span style={{
                      display: "inline-block", padding: "2px 6px", borderRadius: 4, fontSize: 11,
                      background: severityColor(evt.severity) + "22",
                      color: severityColor(evt.severity),
                      border: `1px solid ${severityColor(evt.severity)}44`,
                    }}>
                      {SEVERITY_LABELS[evt.severity] ?? evt.severity}
                    </span>
                  </td>
                  <td style={{ color: ss.textPrimary, fontSize: 12, maxWidth: 500, overflow: "hidden", textOverflow: "ellipsis" }}>
                    {evt.message}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer stats */}
      <div style={{ marginTop: 12, fontSize: 11, color: ss.textSecondary }}>
        {events.length > 0 && (
          <span>{events.length} events shown ({viewSeconds}s window). Buffer cap: 1000 events.</span>
        )}
      </div>
    </div>
  );
}
