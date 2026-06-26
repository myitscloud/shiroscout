// src/features/session-playback/SessionPlaybackPanel.tsx
//
// Session Playback — replays recorded session events as a timeline.
// Uses the existing session_recorder backend data (sessionQueryEvents, sessionGetSummary).

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  sessionQueryEvents,
  sessionGetSummary,
  type SessionEvent,
  type SessionSummary,
} from "@/lib/tauri-commands";
import { useSs } from "@/features/shell/theme";

// ─── Helpers ──────────────────────────────────────────────────

function formatTime(iso: string): string {
  return iso.slice(11, 23); // HH:MM:SS.mmm
}

function getEventIcon(eventType: string): string {
  switch (eventType) {
    case "session_start": return "🚀";
    case "system_snapshot": return "💻";
    case "health_snapshot": return "🏥";
    case "ps_command": return "⚡";
    case "fix_applied": return "🔧";
    default: return "📋";
  }
}

function getEventLabel(eventType: string): string {
  switch (eventType) {
    case "session_start": return "Session Started";
    case "system_snapshot": return "System Snapshot";
    case "health_snapshot": return "Health Scan";
    case "ps_command": return "PS Command";
    case "fix_applied": return "Fix Applied";
    default: return eventType;
  }
}

function getEventColor(eventType: string): string {
  switch (eventType) {
    case "session_start": return "#58a6ff";
    case "system_snapshot": return "#7ee787";
    case "health_snapshot": return "#d2a8ff";
    case "ps_command": return "#79c0ff";
    case "fix_applied": return "#ffa657";
    default: return "#8b949e";
  }
}

// ─── Event Detail Renderer ────────────────────────────────────

import type {
  SessionStartPayload,
  SystemSnapshotPayload,
  HealthSnapshotPayload,
  PsCommandPayload,
  FixAppliedPayload,
} from "@/lib/tauri-commands";

function EventDetail({ event }: { event: SessionEvent }) {
  const ss = useSs();

  switch (event.eventType) {
    case "session_start": {
      const p = event.payload as unknown as SessionStartPayload;
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "8px 0" }}>
          <Row label="OS" value={`${p.osCaption || ""} (${p.osVersion || ""})`} />
          <Row label="User" value={p.loggedUser || ""} />
          <Row label="Domain" value={p.domain || ""} />
          <Row label="Hardware" value={`${p.manufacturer || ""} ${p.model || ""}`} />
          <Row label="Serial" value={p.serial || ""} />
        </div>
      );
    }

    case "system_snapshot": {
      const p = event.payload as unknown as SystemSnapshotPayload;
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "8px 0" }}>
          <Row label="CPU" value={`${p.cpuName || ""} (${p.cpuCores ?? "?"}c/${p.cpuThreads ?? "?"}t)`} />
          <Row label="RAM" value={`${Number(p.usedRamGb ?? 0).toFixed(1)} / ${Number(p.totalRamGb ?? 0).toFixed(1)} GB`} />
          <Row label="GPU" value={p.gpuName || ""} />
          <Row label="Disk" value={`${Number(p.diskUsedGb ?? 0).toFixed(1)} / ${Number(p.diskTotalGb ?? 0).toFixed(1)} GB`} />
          <Row label="OS" value={`${p.osName || ""} ${p.osArch || ""}`} />
          <Row label="Uptime" value={p.uptime || ""} />
        </div>
      );
    }

    case "health_snapshot": {
      const p = event.payload as unknown as HealthSnapshotPayload;
      const findings = p.findings || [];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "8px 0" }}>
          <div style={{ display: "flex", gap: 12, marginBottom: 6 }}>
            <span style={{ color: "#3fb950", fontSize: 12, fontWeight: 600 }}>✅ {p.passed ?? 0} passed</span>
            <span style={{ color: "#f85149", fontSize: 12, fontWeight: 600 }}>❌ {p.failed ?? 0} failed</span>
            <span style={{ color: "#8b949e", fontSize: 12 }}>📊 {p.totalChecks ?? 0} total</span>
          </div>
          {findings.map((f, i) => (
            <div key={i} style={{
              display: "flex", alignItems: "center", gap: 6, fontSize: 11,
              color: f.passed ? "#3fb950" : "#f85149", padding: "2px 0",
            }}>
              <span>{f.passed ? "🟢" : "🔴"}</span>
              <span style={{ color: ss.textPrimary, flex: 1 }}>{f.title || ""}</span>
              <span style={{ color: ss.textMuted, fontSize: 10 }}>{f.currentValue || ""}</span>
            </div>
          ))}
        </div>
      );
    }

    case "ps_command": {
      const p = event.payload as unknown as PsCommandPayload;
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "8px 0" }}>
          <div style={{
            background: "rgba(121,192,255,0.08)", borderRadius: 4, padding: "6px 8px",
            fontFamily: ss.fontMono, fontSize: 11, color: "#79c0ff", wordBreak: "break-all",
          }}>
            {p.command || ""}
          </div>
          <div style={{ display: "flex", gap: 8, fontSize: 11, color: ss.textMuted }}>
            <span>⏱ {p.durationMs ?? 0}ms</span>
            <span>🔚 Exit: {p.exitCode ?? 0}</span>
            <span style={{ color: p.success ? "#3fb950" : "#f85149" }}>
              {p.success ? "✅ Success" : "❌ Failed"}
            </span>
          </div>
        </div>
      );
    }

    case "fix_applied": {
      const p = event.payload as unknown as FixAppliedPayload;
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "8px 0" }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "#ffa657" }}>
            🔧 {p.fixId || ""} — {p.description || ""}
          </div>
          <div style={{ display: "flex", gap: 8, fontSize: 11, color: ss.textMuted }}>
            <span>⏱ {p.durationMs ?? 0}ms</span>
            <span style={{ color: p.success ? "#3fb950" : "#f85149" }}>
              {p.success ? "✅ Success" : "❌ Failed"}
            </span>
          </div>
        </div>
      );
    }

    default:
      return (
        <pre style={{ fontSize: 10, color: ss.textMuted, margin: 0, padding: "4px 0" }}>
          {JSON.stringify(event.payload, null, 2)}
        </pre>
      );
  }
}

function Row({ label, value }: { label: string; value: string }) {
  const ss = useSs();
  return (
    <div style={{ display: "flex", gap: 8, fontSize: 11 }}>
      <span style={{ color: ss.textMuted, minWidth: 60 }}>{label}</span>
      <span style={{ color: ss.textPrimary }}>{value}</span>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────

export function SessionPlaybackPanel() {
  const ss = useSs();
  const navigate = useNavigate();
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeEventIdx, setActiveEventIdx] = useState<number | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [evts, sum] = await Promise.all([
        sessionQueryEvents(),
        sessionGetSummary(),
      ]);
      setEvents(evts);
      setSummary(sum);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  useEffect(() => {
    if (!autoPlay || events.length === 0) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }
    const baseDelay = 2000;
    intervalRef.current = setInterval(() => {
      setActiveEventIdx((prev) => {
        if (prev === null) return 0;
        const next = prev + 1;
        if (next >= events.length) {
          setAutoPlay(false);
          return null;
        }
        setTimeout(() => {
          const el = document.getElementById(`session-event-${next}`);
          el?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 50);
        return next;
      });
    }, baseDelay / playSpeed);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoPlay, events.length, playSpeed]);

  const toggleAutoPlay = useCallback(() => {
    setAutoPlay((p) => !p);
    if (!autoPlay && events.length > 0) {
      setActiveEventIdx(0);
    }
  }, [autoPlay, events.length]);

  const jumpToEvent = useCallback((idx: number) => {
    setActiveEventIdx(idx);
    const el = document.getElementById(`session-event-${idx}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  if (loading) {
    return (
      <div style={{ padding: 24, color: ss.textMuted, fontSize: 13, display: "flex", gap: 8, alignItems: "center" }}>
        <div style={{ width: 14, height: 14, border: "2px solid", borderColor: `${ss.accentBlue} transparent`, borderRadius: "50%", animation: "ss-spin .6s linear infinite" }} />
        Loading session events...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 24, color: "#f85149", fontSize: 13, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontWeight: 600 }}>Failed to load session events</div>
        <div style={{ fontSize: 11, color: ss.textMuted, fontFamily: ss.fontMono }}>{error}</div>
        <button onClick={loadEvents} style={{
          alignSelf: "flex-start", padding: "6px 14px", borderRadius: 6,
          background: "#1c2128", border: "1px solid #30363d", color: ss.textPrimary,
          fontSize: 12, cursor: "pointer", fontFamily: ss.fontUI,
        }}>Retry</button>
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div style={{ padding: 48, textAlign: "center", color: ss.textMuted, fontSize: 13, display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
        <div style={{ fontSize: 40, opacity: 0.3 }}>🎬</div>
        <div style={{ fontWeight: 600, fontSize: 15, color: ss.textPrimary }}>No Session Recording</div>
        <div style={{ maxWidth: 400, lineHeight: 1.6 }}>
          No session events have been recorded yet. Events are automatically captured as you use ShiroScout — run scans, execute commands, apply fixes — then come back here to replay them.
        </div>
        <button onClick={() => navigate("/dashboard")} style={{
          marginTop: 8, padding: "8px 18px", borderRadius: 6,
          background: "#1a3a5c", border: "1px solid #388bfd", color: "#58a6ff",
          fontSize: 12, cursor: "pointer", fontFamily: ss.fontUI, fontWeight: 600,
        }}>Go to Dashboard</button>
      </div>
    );
  }

  const psCount = events.filter((e) => e.eventType === "ps_command").length;
  const fixCount = events.filter((e) => e.eventType === "fix_applied").length;
  const healthCount = events.filter((e) => e.eventType === "health_snapshot").length;

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <style>{`@keyframes ss-spin { to { transform: rotate(360deg) } }`}</style>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "12px 20px", borderBottom: `1px solid ${ss.border}`,
        background: ss.bgBase,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 18 }}>🎬</span>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>Session Playback</div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 1 }}>
              {summary?.computerName && `${summary.computerName} · `}
              {summary?.sessionStart && formatTime(summary.sessionStart)} · {events.length} events
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <Badge label={`${psCount} PS`} color="#79c0ff" />
          <Badge label={`${fixCount} Fixes`} color="#ffa657" />
          <Badge label={`${healthCount} Health`} color="#d2a8ff" />
          <div style={{ display: "flex", gap: 2, marginLeft: 6 }}>
            {[1, 2, 5].map((s) => (
              <button key={s} onClick={() => setPlaySpeed(s)}
                style={{
                  padding: "3px 8px", borderRadius: 4, fontSize: 10, fontWeight: 600,
                  fontFamily: ss.fontUI, cursor: "pointer",
                  background: playSpeed === s ? ss.bgActive : "transparent",
                  border: `1px solid ${playSpeed === s ? ss.accentBlue : ss.border}`,
                  color: playSpeed === s ? ss.accentBlue : ss.textMuted,
                }}>
                {s}×
              </button>
            ))}
          </div>
          <button onClick={toggleAutoPlay}
            style={{
              padding: "5px 14px", borderRadius: 6, fontSize: 11, fontWeight: 600,
              fontFamily: ss.fontUI, cursor: "pointer",
              background: autoPlay ? "#f85149" : "#1a3a5c",
              border: `1px solid ${autoPlay ? "#f85149" : "#388bfd"}`,
              color: autoPlay ? "#fff" : "#58a6ff",
            }}>
            {autoPlay ? "⏹ Stop" : "▶ Play"}
          </button>
          <button onClick={loadEvents}
            style={{
              padding: "5px 10px", borderRadius: 6, fontSize: 11,
              fontFamily: ss.fontUI, cursor: "pointer",
              background: "transparent", border: `1px solid ${ss.border}`, color: ss.textMuted,
            }}>↻</button>
        </div>
      </div>

      <div ref={listRef} style={{ flex: 1, overflow: "auto", padding: "12px 20px" }}>
        {activeEventIdx !== null && (
          <div style={{ height: 3, background: ss.bgRaised, borderRadius: 2, marginBottom: 12, overflow: "hidden" }}>
            <div style={{
              height: "100%", width: `${((activeEventIdx + 1) / events.length) * 100}%`,
              background: `linear-gradient(90deg, ${ss.accentBlue}, #3fb950)`,
              borderRadius: 2, transition: "width .3s ease",
            }} />
          </div>
        )}
        <div style={{ position: "relative", paddingLeft: 28 }}>
          <div style={{
            position: "absolute", left: 11, top: 4, bottom: 4, width: 2,
            background: ss.border, borderRadius: 1,
          }} />
          {events.map((event, idx) => {
            const isActive = activeEventIdx === idx;
            const color = getEventColor(event.eventType);
            return (
              <div
                id={`session-event-${idx}`}
                key={`${event.timestamp}-${idx}`}
                onClick={() => jumpToEvent(idx)}
                style={{
                  position: "relative", marginBottom: 6, cursor: "pointer",
                  padding: "8px 12px", borderRadius: 8,
                  background: isActive ? "rgba(88,166,255,0.08)" : "transparent",
                  border: `1px solid ${isActive ? color : "transparent"}`,
                }}>
                <div style={{
                  position: "absolute", left: -17, top: 12, width: 10, height: 10,
                  borderRadius: "50%", background: color, border: `2px solid ${ss.bgBase}`,
                  boxShadow: isActive ? `0 0 0 3px ${color}40` : "none",
                }} />
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                  <span style={{ fontSize: 13 }}>{getEventIcon(event.eventType)}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color }}>{getEventLabel(event.eventType)}</span>
                  <span style={{ fontSize: 10, color: ss.textMuted, marginLeft: "auto", fontFamily: ss.fontMono }}>
                    {formatTime(event.timestamp)}
                  </span>
                </div>
                {isActive && <EventDetail event={event} />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span style={{
      fontSize: 10, fontWeight: 600, padding: "2px 7px", borderRadius: 4,
      background: `${color}18`, color, border: `1px solid ${color}30`,
      fontFamily: "'JetBrains Mono', monospace",
    }}>
      {label}
    </span>
  );
}