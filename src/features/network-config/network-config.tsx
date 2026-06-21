// src/features/network-config/network-config.tsx
//
// Network Configuration Tool — Item 6 of Phase 2 roadmap.
// View network adapters, ping hosts, test port connectivity.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  type AdapterInfo,
  getNetworkAdapters,
  type PortResult,
  pingHost,
  testPortConnectivity,
} from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────

type TabType = "adapters" | "ping" | "ports";

// ─── Micro-components ─────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: ss.textMuted,
        textTransform: "uppercase",
        letterSpacing: ".08em",
        marginBottom: 8,
        fontFamily: ss.fontUI,
      }}
    >
      {children}
    </div>
  );
}

function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 16,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const isUp = status === "Up" || status === "Operational";
  const bg = isUp ? ss.badgeOkBg : ss.badgeErrBg;
  const color = isUp ? ss.badgeOk : ss.badgeErr;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      <div
        style={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          background: color,
          flexShrink: 0,
        }}
      />
      {status}
    </span>
  );
}

function ActionBtn({
  label,
  onClick,
  running,
  disabled,
}: {
  label: string;
  onClick: () => void;
  running?: boolean;
  disabled?: boolean;
}) {
  const [hov, setHov] = useState(false);
  return (
    <button
      disabled={disabled || running}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: "5px 10px",
        fontSize: 10,
        fontFamily: ss.fontUI,
        background: running ? ss.bgActive : hov ? ss.bgHover : ss.bgRaised,
        border: `1px solid ${running ? ss.accentBlueBorder : ss.border}`,
        borderRadius: 5,
        color: running ? ss.accentBlue : ss.textSecondary,
        cursor: disabled || running ? "not-allowed" : "pointer",
        opacity: disabled ? 0.4 : 1,
        transition: "all .12s",
      }}
    >
      {running && (
        <svg
          fill="none"
          height="9"
          stroke={ss.accentBlue}
          strokeWidth="2.5"
          style={{ animation: "ss-spin .8s linear infinite" }}
          viewBox="0 0 24 24"
          width="9"
        >
          <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
          <polyline points="21 3 21 9 15 9" />
        </svg>
      )}
      {label}
    </button>
  );
}

// ─── Main Component ───────────────────────────────────────────

export default function NetworkConfigPage() {
  const { addLog } = useEnvironment();

  const [tab, setTab] = useState<TabType>("adapters");
  const [adapters, setAdapters] = useState<AdapterInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Ping
  const [pingHostname, setPingHostname] = useState("");
  const [pingResult, setPingResult] = useState<number | null>(null);
  const [pingRunning, setPingRunning] = useState(false);

  // Port test
  const [portHostname, setPortHostname] = useState("");
  const [portList, setPortList] = useState("3389, 443, 80, 22, 5985, 5986");
  const [portResults, setPortResults] = useState<PortResult[]>([]);
  const [portRunning, setPortRunning] = useState(false);

  const loadAdapters = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getNetworkAdapters();
      setAdapters(result);
      addLog("log-info", `Network adapters loaded: ${result.length} adapters`);
    } catch (err) {
      const msg = String(err);
      setError(msg);
      addLog("log-err", `Failed to load network adapters: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    loadAdapters();
  }, [loadAdapters]);

  // ── Ping ───────────────────────────────────────────────────

  const handlePing = useCallback(async () => {
    const host = pingHostname.trim();
    if (!host) {
      return;
    }
    setPingRunning(true);
    setPingResult(null);
    try {
      const ms = await pingHost(host);
      setPingResult(ms);
      addLog("log-info", `Ping ${host}: ${ms}ms`);
    } catch (err) {
      addLog("log-err", `Ping ${host} failed: ${err}`);
      setPingResult(-1);
    } finally {
      setPingRunning(false);
    }
  }, [pingHostname, addLog]);

  // ── Port test ──────────────────────────────────────────────

  const handlePortTest = useCallback(async () => {
    const host = portHostname.trim();
    if (!host) {
      return;
    }
    const ports = portList
      .split(/[,\s]+/)
      .map((s) => Number.parseInt(s))
      .filter((n) => !isNaN(n) && n > 0 && n < 65_536);
    if (ports.length === 0) {
      return;
    }

    setPortRunning(true);
    setPortResults([]);
    try {
      const results = await testPortConnectivity(host, ports);
      setPortResults(results);
      const open = results.filter((r) => r.Open).length;
      addLog(
        "log-info",
        `Port scan ${host}: ${open}/${ports.length} ports open`
      );
    } catch (err) {
      addLog("log-err", `Port scan ${host} failed: ${err}`);
    } finally {
      setPortRunning(false);
    }
  }, [portHostname, portList, addLog]);

  // ── Search filtering ──────────────────────────────────────

  const filteredAdapters = useMemo(() => {
    const q = search.toLowerCase();
    return q
      ? adapters.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            a.status.toLowerCase().includes(q) ||
            (a.ipv4 || "").toLowerCase().includes(q) ||
            (a.mac || "").toLowerCase().includes(q) ||
            (a.speed || "").toLowerCase().includes(q)
        )
      : adapters;
  }, [adapters, search]);

  // ── Stats ──────────────────────────────────────────────────

  const stats = useMemo(() => {
    const up = adapters.filter(
      (a) => a.status === "Up" || a.status === "Operational"
    ).length;
    return { total: adapters.length, up };
  }, [adapters]);

  // ── Tabs ───────────────────────────────────────────────────

  const tabs: { key: TabType; label: string }[] = [
    { key: "adapters", label: "Network Adapters" },
    { key: "ping", label: "Ping" },
    { key: "ports", label: "Port Scanner" },
  ];

  // ── Render ─────────────────────────────────────────────────

  return (
    <div
      style={{
        padding: 20,
        fontFamily: ss.fontUI,
        color: ss.textPrimary,
        maxWidth: 1200,
        margin: "0 auto",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 20,
        }}
      >
        <svg
          fill="none"
          height="20"
          stroke={ss.accentBlue}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="20"
        >
          <line x1="1" x2="23" y1="1" y2="23" />
          <line x1="23" x2="1" y1="1" y2="23" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="12" cy="12" r="10" />
        </svg>
        <span style={{ fontSize: 15, fontWeight: 600, color: ss.textPrimary }}>
          Network Configuration
        </span>
      </div>

      {/* Stats bar */}
      <div
        style={{
          display: "flex",
          gap: 12,
          marginBottom: 12,
          flexWrap: "wrap",
        }}
      >
        <StatBox color={ss.textPrimary} label="Adapters" value={stats.total} />
        <StatBox color={ss.badgeOk} label="Connected" value={stats.up} />
      </div>

      {/* Tab bar */}
      <div
        style={{
          display: "flex",
          gap: 4,
          marginBottom: 12,
          borderBottom: `1px solid ${ss.border}`,
          paddingBottom: 0,
        }}
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              padding: "6px 14px",
              fontSize: 11,
              fontFamily: ss.fontUI,
              fontWeight: tab === t.key ? 600 : 400,
              background: "transparent",
              border: "none",
              borderBottom:
                tab === t.key
                  ? `2px solid ${ss.accentBlue}`
                  : "2px solid transparent",
              color: tab === t.key ? ss.accentBlue : ss.textSecondary,
              cursor: "pointer",
              transition: "all .12s",
              marginBottom: -1,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Search (adapters only) */}
      {tab === "adapters" && (
        <div style={{ position: "relative", marginBottom: 12, maxWidth: 320 }}>
          <svg
            fill="none"
            height="12"
            stroke={ss.textMuted}
            strokeWidth="2"
            style={{
              position: "absolute",
              left: 8,
              top: "50%",
              transform: "translateY(-50%)",
              pointerEvents: "none",
            }}
            viewBox="0 0 24 24"
            width="12"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <input
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search adapters…"
            style={{
              width: "100%",
              padding: "6px 10px 6px 26px",
              fontSize: 11,
              fontFamily: ss.fontUI,
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 5,
              color: ss.textPrimary,
              outline: "none",
              boxSizing: "border-box",
            }}
            value={search}
          />
        </div>
      )}

      {/* Error state */}
      {error && (
        <div
          style={{
            padding: "10px 14px",
            background: ss.badgeErrBg,
            border: `1px solid ${ss.badgeErr}`,
            borderRadius: 6,
            fontSize: 11,
            color: ss.badgeErr,
            fontFamily: ss.fontMono,
            marginBottom: 12,
          }}
        >
          {error}
        </div>
      )}

      {/* ── Adapters Tab ────────────────────────────────────── */}
      {tab === "adapters" && (
        <div>
          {loading ? (
            <div
              style={{
                textAlign: "center",
                padding: "40px 0",
                fontSize: 11,
                color: ss.textMuted,
              }}
            >
              Loading network adapters...
            </div>
          ) : filteredAdapters.length === 0 ? (
            <Card>
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  textAlign: "center",
                  padding: "20px 0",
                }}
              >
                {search
                  ? "No adapters match your search."
                  : "No network adapters found."}
              </div>
            </Card>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {filteredAdapters.map((adapter, i) => (
                <Card key={i} style={{ padding: 12 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 6,
                        background: ss.bgActive,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <svg
                        fill="none"
                        height="14"
                        stroke={
                          adapter.status === "Up" ? ss.badgeOk : ss.textMuted
                        }
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        width="14"
                      >
                        <rect height="14" rx="2" width="20" x="2" y="5" />
                        <line x1="2" x2="22" y1="10" y2="10" />
                      </svg>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          marginBottom: 4,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: ss.textPrimary,
                            fontFamily: ss.fontMono,
                          }}
                        >
                          {adapter.name}
                        </span>
                        <StatusBadge status={adapter.status} />
                      </div>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "2px 16px",
                          fontSize: 10,
                        }}
                      >
                        <DetailField label="IPv4" value={adapter.ipv4 || "—"} />
                        <DetailField
                          label="Subnet"
                          value={adapter.subnet || "—"}
                        />
                        <DetailField
                          label="Gateway"
                          value={adapter.gateway || "—"}
                        />
                        <DetailField label="DNS" value={adapter.dns || "—"} />
                        <DetailField label="MAC" value={adapter.mac || "—"} />
                        <DetailField
                          label="Speed"
                          value={adapter.speed || "—"}
                        />
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Ping Tab ────────────────────────────────────────── */}
      {tab === "ping" && (
        <Card>
          <SectionTitle>Ping a Host</SectionTitle>
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "flex-end",
              marginBottom: 12,
            }}
          >
            <div style={{ flex: 1 }}>
              <label
                style={{
                  fontSize: 10,
                  color: ss.textMuted,
                  fontFamily: ss.fontUI,
                  fontWeight: 500,
                  display: "block",
                  marginBottom: 3,
                }}
              >
                Hostname or IP
              </label>
              <input
                onChange={(e) => setPingHostname(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handlePing()}
                placeholder="e.g. google.com or 8.8.8.8"
                style={{
                  padding: "5px 8px",
                  fontSize: 11,
                  fontFamily: ss.fontMono,
                  background: ss.bgSurface,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 5,
                  color: ss.textPrimary,
                  outline: "none",
                  width: "100%",
                  boxSizing: "border-box",
                }}
                value={pingHostname}
              />
            </div>
            <ActionBtn
              disabled={!pingHostname.trim()}
              label="Ping"
              onClick={handlePing}
              running={pingRunning}
            />
          </div>

          {pingResult !== null && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: 6,
                fontSize: 12,
                fontFamily: ss.fontMono,
                background: pingResult >= 0 ? ss.badgeOkBg : ss.badgeErrBg,
                border: `1px solid ${pingResult >= 0 ? ss.badgeOk : ss.badgeErr}`,
                color: pingResult >= 0 ? ss.badgeOk : ss.badgeErr,
              }}
            >
              {pingResult >= 0
                ? `Reply from ${pingHostname}: ${pingResult}ms`
                : `Request timed out or failed for ${pingHostname}`}
            </div>
          )}
        </Card>
      )}

      {/* ── Port Scanner Tab ────────────────────────────────── */}
      {tab === "ports" && (
        <Card>
          <SectionTitle>Port Scanner</SectionTitle>
          <div
            style={{
              display: "flex",
              gap: 8,
              marginBottom: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ flex: 1, minWidth: 180 }}>
              <label
                style={{
                  fontSize: 10,
                  color: ss.textMuted,
                  fontFamily: ss.fontUI,
                  fontWeight: 500,
                  display: "block",
                  marginBottom: 3,
                }}
              >
                Hostname or IP
              </label>
              <input
                onChange={(e) => setPortHostname(e.target.value)}
                placeholder="e.g. server01.corp.local"
                style={{
                  padding: "5px 8px",
                  fontSize: 11,
                  fontFamily: ss.fontMono,
                  background: ss.bgSurface,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 5,
                  color: ss.textPrimary,
                  outline: "none",
                  width: "100%",
                  boxSizing: "border-box",
                }}
                value={portHostname}
              />
            </div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <label
                style={{
                  fontSize: 10,
                  color: ss.textMuted,
                  fontFamily: ss.fontUI,
                  fontWeight: 500,
                  display: "block",
                  marginBottom: 3,
                }}
              >
                Ports (comma-separated)
              </label>
              <input
                onChange={(e) => setPortList(e.target.value)}
                placeholder="e.g. 3389, 443, 80, 22"
                style={{
                  padding: "5px 8px",
                  fontSize: 11,
                  fontFamily: ss.fontMono,
                  background: ss.bgSurface,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 5,
                  color: ss.textPrimary,
                  outline: "none",
                  width: "100%",
                  boxSizing: "border-box",
                }}
                value={portList}
              />
            </div>
            <div style={{ alignSelf: "flex-end" }}>
              <ActionBtn
                disabled={!portHostname.trim()}
                label="Scan"
                onClick={handlePortTest}
                running={portRunning}
              />
            </div>
          </div>

          {portResults.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {portResults.map((r, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "6px 10px",
                    background: r.Open ? ss.badgeOkBg : ss.bgRaised,
                    border: `1px solid ${r.Open ? ss.badgeOk : ss.border}`,
                    borderRadius: 5,
                  }}
                >
                  <span
                    style={{
                      width: 50,
                      fontFamily: ss.fontMono,
                      fontSize: 11,
                      fontWeight: 600,
                      color: r.Open ? ss.badgeOk : ss.textMuted,
                    }}
                  >
                    Port {r.Port}
                  </span>
                  <span
                    style={{
                      fontSize: 10,
                      color: r.Open ? ss.badgeOk : ss.textMuted,
                      fontFamily: ss.fontMono,
                    }}
                  >
                    {r.Open ? "Open" : "Closed"}
                  </span>
                  <span
                    style={{
                      fontSize: 10,
                      color: ss.textMuted,
                      fontFamily: ss.fontMono,
                      marginLeft: "auto",
                    }}
                  >
                    {r.Latency}ms
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

// ─── Helper sub-components ────────────────────────────────────

function StatBox({
  label,
  value,
  color,
}: {
  label: string;
  value: string | number;
  color: string;
}) {
  return (
    <div
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        padding: "6px 14px",
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      <span
        style={{
          fontSize: 16,
          fontWeight: 700,
          fontFamily: ss.fontMono,
          color,
        }}
      >
        {value}
      </span>
      <span
        style={{ fontSize: 10, color: ss.textMuted, fontFamily: ss.fontUI }}
      >
        {label}
      </span>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span
        style={{
          color: ss.textMuted,
          fontSize: 9,
          textTransform: "uppercase",
          letterSpacing: ".05em",
        }}
      >
        {label}
      </span>{" "}
      <span style={{ color: ss.textPrimary, fontFamily: ss.fontMono }}>
        {value}
      </span>
    </div>
  );
}
