import { useEffect, useState } from "react";
import { runHealthSnapshot, type HealthFinding } from "@/lib/tauri-commands";

export default function DesktopHealthSimple() {
  const [findings, setFindings] = useState<HealthFinding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rawJson, setRawJson] = useState<string>("");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const f = await runHealthSnapshot();
      setFindings(f);
      console.log("[test-health] Raw findings count:", f.length);
      console.table(f.map((x) => ({ category: x.category, title: x.title, passed: x.passed, severity: x.severity, fixId: x.fixId, currentValue: x.currentValue, recommendedValue: x.recommendedValue })));
      setRawJson(JSON.stringify(f, null, 2));
    } catch (e) {
      setError(String(e));
      console.error("[test-health] Error:", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const total = findings.length;
  const passed = findings.filter((f) => f.passed).length;
  const failed = total - passed;

  return (
    <div style={{ padding: 24, fontFamily: "system-ui, sans-serif", color: "#e5e5e6", background: "#0d1117", minHeight: "100vh" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>🩺 Desktop Health — Test Page</h1>
        <button
          onClick={load}
          style={{
            padding: "6px 16px", borderRadius: 6, border: "1px solid #30363d",
            background: "#1c2128", color: "#c9d1d9", cursor: "pointer", fontSize: 13,
          }}
        >
          🔄 Scan Again
        </button>
      </div>

      {loading && (
        <div style={{ fontSize: 14, color: "#58a6ff" }}>⏳ Running health checks...</div>
      )}

      {error && (
        <div style={{ background: "rgba(248,81,73,.12)", border: "1px solid rgba(248,81,73,.3)", borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <div style={{ color: "#f85149", fontWeight: 600, fontSize: 13 }}>❌ Error</div>
          <pre style={{ margin: "6px 0 0", fontSize: 11, color: "#8b949e", whiteSpace: "pre-wrap" }}>{error}</pre>
        </div>
      )}

      {!loading && !error && (
        <div style={{ marginBottom: 12, fontSize: 14 }}>
          {passed}/{total} passed
          {failed > 0 && <span style={{ color: "#f85149", marginLeft: 8 }}>{failed} failed</span>}
        </div>
      )}

      {/* Simple pass/fail list */}
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {findings.map((f, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "8px 12px",
              borderRadius: 6,
              background: f.passed ? "rgba(63,185,80,.06)" : "rgba(248,81,73,.06)",
              border: `1px solid ${f.passed ? "rgba(63,185,80,.2)" : "rgba(248,81,73,.2)"}`,
            }}
          >
            <span style={{ fontSize: 18 }}>{f.passed ? "✅" : "❌"}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: f.passed ? "#3fb950" : "#f85149" }}>{f.title}</div>
              <div style={{ fontSize: 10, color: "#8b949e" }}>
                {f.category} · {f.severity} · {f.currentValue} → {f.recommendedValue}
                {f.fixId && <span style={{ color: "#58a6ff", marginLeft: 6 }}>[fix: {f.fixId}]</span>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Empty state */}
      {!loading && !error && findings.length === 0 && (
        <div style={{ color: "#8b949e", fontSize: 13, padding: 20, textAlign: "center" }}>
          No health check results returned. Check browser console for details.
        </div>
      )}

      {/* Raw JSON dump */}
      {rawJson && (
        <details style={{ marginTop: 20 }}>
          <summary style={{ fontSize: 11, color: "#8b949e", cursor: "pointer" }}>Raw JSON (for debugging)</summary>
          <pre style={{ marginTop: 8, fontSize: 10, color: "#c9d1d9", background: "#161b22", padding: 12, borderRadius: 6, overflow: "auto", maxHeight: 400 }}>
            {rawJson}
          </pre>
        </details>
      )}
    </div>
  );
}