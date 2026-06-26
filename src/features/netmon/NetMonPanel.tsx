import { useCallback, useEffect, useRef, useState } from "react";
import { useSs } from "@/features/shell/theme";
import { netmonPing, netmonStartMonitoring, netmonGetLatencyHistory } from "@/lib/tauri-commands";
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