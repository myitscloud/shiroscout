import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  getServices,
  restartService as restartSvc,
  startService as startSvc,
  stopService as stopSvc,
} from "@/lib/tauri-commands";
import { FilterTab } from "./components/FilterTab";
import { ServiceRow } from "./components/ServiceRow";
import type {
  ActionMap,
  FilterType,
  RemoteServiceDef,
  ServiceStatus,
  StartupType,
} from "./remote-service-manager-types";

// ─── Main Remote Service Manager ──────────────────────────────
export default function RemoteServiceManager() {
  const { pcName, env, addLog } = useEnvironment();

  const [filter, setFilter] = useState<FilterType>("All");
  const [search, setSearch] = useState("");
  const [actionMap, setActionMap] = useState<ActionMap>({});
  const [services, setServices] = useState<RemoteServiceDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const target = pcName || undefined;
  const isOnline = env.online === "online" || env.online === "slow";

  // ── Load services from remote PC ────────────────────────────
  useEffect(() => {
    async function loadServices() {
      if (!(target && isOnline)) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const svcList = await getServices(target);
        const statusMap: Record<string, ServiceStatus> = {
          Running: "Running",
          Stopped: "Stopped",
          Paused: "Paused",
          StartPending: "Starting",
          StopPending: "Stopping",
          ContinuePending: "Running",
          PausePending: "Paused",
        };
        const startMap: Record<string, StartupType> = {
          Automatic: "Automatic",
          Manual: "Manual",
          Disabled: "Disabled",
          AutomaticDelayedStart: "Automatic (Delayed)",
          Boot: "Automatic",
          System: "Automatic",
        };
        const loaded: RemoteServiceDef[] = svcList.map((s) => ({
          name: s.name,
          display: s.display,
          status: statusMap[s.status] ?? "Stopped",
          startup: startMap[s.startup] ?? "Manual",
          description: s.description ?? "",
          critical: s.critical ?? false,
          pid: s.pid ?? undefined,
        }));
        setServices(loaded);
        addLog(
          "log-info",
          `[REMOTE-SVC] Loaded ${loaded.length} services from ${target}`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        addLog("log-err", `[REMOTE-SVC] Failed to load services: ${msg}`);
      } finally {
        setLoading(false);
      }
    }
    loadServices();
  }, [target, isOnline, refreshKey, addLog]);

  // ── Filter + search ─────────────────────────────────────────
  const filtered = useMemo(() => {
    return services.filter((svc) => {
      const matchFilter =
        filter === "All"
          ? true
          : filter === "Running"
            ? svc.status === "Running"
            : filter === "Stopped"
              ? svc.status === "Stopped"
              : svc.startup.startsWith("Automatic");

      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        svc.name.toLowerCase().includes(q) ||
        svc.display.toLowerCase().includes(q);

      return matchFilter && matchSearch;
    });
  }, [services, filter, search]);

  // ── Stats ────────────────────────────────────────────────────
  const runningCount = services.filter((s) => s.status === "Running").length;
  const stoppedCount = services.filter((s) => s.status === "Stopped").length;
  const pausedCount = services.filter((s) => s.status === "Paused").length;

  // ── Startup type stats ───────────────────────────────────────
  const autoCount = services.filter((s) =>
    s.startup.startsWith("Automatic")
  ).length;
  const manualCount = services.filter((s) => s.startup === "Manual").length;
  const disabledCount = services.filter((s) => s.startup === "Disabled").length;

  // ── Action runner ────────────────────────────────────────────
  const runAction = useCallback(
    async (svc: RemoteServiceDef, action: "start" | "stop" | "restart") => {
      setActionMap((prev) => ({
        ...prev,
        [svc.name]: {
          ...(prev[svc.name] ?? {
            start: "idle",
            stop: "idle",
            restart: "idle",
          }),
          [action]: "running",
        },
      }));

      addLog(
        "log-info",
        `[REMOTE-SVC] ${action.toUpperCase()} ${svc.name} on ${target}`
      );

      try {
        if (action === "start") {
          await startSvc(svc.name, target);
        } else if (action === "stop") {
          await stopSvc(svc.name, target);
        } else {
          await restartSvc(svc.name, target);
        }

        const newStatus: ServiceStatus =
          action === "start"
            ? "Running"
            : action === "stop"
              ? "Stopped"
              : "Running";

        setServices((prev) =>
          prev.map((s) =>
            s.name === svc.name ? { ...s, status: newStatus } : s
          )
        );

        setActionMap((prev) => ({
          ...prev,
          [svc.name]: {
            ...(prev[svc.name] ?? {
              start: "idle",
              stop: "idle",
              restart: "idle",
            }),
            [action]: "done",
          },
        }));

        addLog(
          "log-ok",
          `[OK] ${svc.name} ${action} completed on ${target} — status: ${newStatus}`
        );

        setTimeout(() => {
          setActionMap((prev) => ({
            ...prev,
            [svc.name]: {
              ...(prev[svc.name] ?? {
                start: "idle",
                stop: "idle",
                restart: "idle",
              }),
              [action]: "idle",
            },
          }));
        }, 3000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setActionMap((prev) => ({
          ...prev,
          [svc.name]: {
            ...(prev[svc.name] ?? {
              start: "idle",
              stop: "idle",
              restart: "idle",
            }),
            [action]: "error",
          },
        }));
        addLog(
          "log-err",
          `[ERR] ${svc.name} ${action} failed on ${target}: ${msg}`
        );
        setTimeout(() => {
          setActionMap((prev) => ({
            ...prev,
            [svc.name]: {
              ...(prev[svc.name] ?? {
                start: "idle",
                stop: "idle",
                restart: "idle",
              }),
              [action]: "idle",
            },
          }));
        }, 5000);
      }
    },
    [addLog, target]
  );

  function getActions(name: string) {
    return actionMap[name] ?? { start: "idle", stop: "idle", restart: "idle" };
  }

  // ── Auto-refresh toggle (10s) ──────────────────────────────
  const [autoRefresh, setAutoRefresh] = useState(false);
  const autoRefreshRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (autoRefresh && target && isOnline) {
      autoRefreshRef.current = setInterval(() => {
        setRefreshKey((k) => k + 1);
      }, 10_000);
    }
    return () => {
      if (autoRefreshRef.current) {
        clearInterval(autoRefreshRef.current);
        autoRefreshRef.current = null;
      }
    };
  }, [autoRefresh, target, isOnline]);

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Page header */}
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
              <rect height="8" rx="2" width="20" x="2" y="2" />
              <rect height="8" rx="2" width="20" x="2" y="14" />
              <line x1="6" x2="6.01" y1="6" y2="6" />
              <line x1="6" x2="6.01" y1="18" y2="18" />
            </svg>
            Remote Service Manager
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Start, stop, and restart services on {target || "a remote PC"}
          </div>
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          {/* Auto-refresh toggle */}
          <button
            onClick={() => setAutoRefresh((p) => !p)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "6px 10px",
              borderRadius: 6,
              background: autoRefresh ? ss.badgeOkBg : ss.bgRaised,
              border: `1px solid ${autoRefresh ? "rgba(63,185,80,.35)" : ss.border}`,
              color: autoRefresh ? ss.badgeOk : ss.textMuted,
              fontSize: 10,
              cursor: "pointer",
              fontFamily: ss.fontMono,
              transition: "all .15s",
            }}
            title={autoRefresh ? "Auto-refresh ON (10s)" : "Auto-refresh OFF"}
          >
            {autoRefresh ? "⏳ Auto ON" : "⏸ Auto OFF"}
          </button>
          {/* Refresh button */}
          <button
            disabled={!(target && isOnline)}
            onClick={() => {
              addLog(
                "log-info",
                `[REMOTE-SVC] Refreshing services from ${target}…`
              );
              setRefreshKey((k) => k + 1);
            }}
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
              cursor: target && isOnline ? "pointer" : "not-allowed",
              fontFamily: ss.fontUI,
              opacity: target && isOnline ? 1 : 0.5,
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
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            Refresh
          </button>
        </div>
      </div>

      {/* Connection status */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 14px",
          marginBottom: 14,
          background: isOnline ? ss.badgeOkBg : ss.badgeErrBg,
          border: `1px solid ${isOnline ? "rgba(63,185,80,.25)" : "rgba(248,81,73,.25)"}`,
          borderRadius: 8,
        }}
      >
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            flexShrink: 0,
            background: isOnline ? ss.ledGreen : ss.ledRed,
            boxShadow: isOnline
              ? `0 0 6px ${ss.ledGreenGlow}`
              : `0 0 6px ${ss.ledRedGlow}`,
          }}
        />
        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: isOnline ? ss.ledGreen : ss.ledRed,
            }}
          >
            {isOnline
              ? `${target} is reachable — ${env.latency}ms`
              : `${target || "No target PC"} is unreachable`}
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 1 }}>
            {isOnline
              ? "Remote service control available — WinRM must be enabled on target"
              : "Connect to a remote PC first to manage its services"}
          </div>
        </div>
      </div>

      {/* Stat strip */}
      <div
        style={{
          display: "flex",
          gap: 10,
          marginBottom: 14,
        }}
      >
        {[
          { label: "Running", count: runningCount, color: ss.badgeOk },
          { label: "Stopped", count: stoppedCount, color: ss.badgeErr },
          { label: "Paused", count: pausedCount, color: ss.badgeWarn },
          { label: "Auto", count: autoCount, color: ss.accentBlue },
          { label: "Manual", count: manualCount, color: ss.textMuted },
          { label: "Disabled", count: disabledCount, color: ss.badgeWarn },
          { label: "Total", count: services.length, color: ss.badgeInfo },
        ].map(({ label, count, color }) => (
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
            <div
              style={{
                width: 7,
                height: 7,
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
                fontSize: 13,
                fontWeight: 600,
                color,
              }}
            >
              {count}
            </span>
          </div>
        ))}
      </div>

      {/* Toolbar — filter tabs + search */}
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
        }}
      >
        <FilterTab
          active={filter === "All"}
          label="All"
          onClick={() => setFilter("All")}
          value="All"
        />
        <FilterTab
          active={filter === "Running"}
          label="Running"
          onClick={() => setFilter("Running")}
          value="Running"
        />
        <FilterTab
          active={filter === "Stopped"}
          label="Stopped"
          onClick={() => setFilter("Stopped")}
          value="Stopped"
        />
        <FilterTab
          active={filter === "Automatic"}
          label="Automatic"
          onClick={() => setFilter("Automatic")}
          value="Automatic"
        />

        <div style={{ flex: 1 }} />

        {/* Search */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "0 10px",
            height: 28,
          }}
        >
          <svg
            fill="none"
            height="11"
            stroke={ss.textMuted}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="11"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <input
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search services…"
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontUI,
              fontSize: 11,
              color: ss.textPrimary,
              width: 160,
            }}
            value={search}
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              style={{
                background: "none",
                border: "none",
                color: ss.textMuted,
                cursor: "pointer",
                fontSize: 14,
                lineHeight: 1,
                padding: 0,
              }}
            >
              ×
            </button>
          )}
        </div>

        <span
          style={{
            fontSize: 10,
            color: ss.textMuted,
            fontFamily: ss.fontMono,
            flexShrink: 0,
          }}
        >
          {filtered.length} / {services.length}
        </span>
      </div>

      {/* Loading / Error / Empty states */}
      {loading ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: 40,
            color: ss.textMuted,
            fontSize: 12,
          }}
        >
          <svg
            fill="none"
            height="16"
            stroke={ss.accentBlue}
            strokeWidth="2.5"
            style={{ animation: "ss-spin .8s linear infinite" }}
            viewBox="0 0 24 24"
            width="16"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          Loading services from {target}…
        </div>
      ) : error ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "14px 16px",
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.25)",
            borderRadius: 8,
            fontSize: 11,
            color: ss.badgeErr,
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
          <div>
            <div style={{ fontWeight: 600, marginBottom: 2 }}>
              Failed to connect to {target}
            </div>
            <div style={{ opacity: 0.8 }}>{error}</div>
          </div>
        </div>
      ) : target ? (
        services.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: 40,
              color: ss.textMuted,
              fontSize: 12,
            }}
          >
            No services found on {target}.
          </div>
        ) : (
          /* Services table */
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: ss.bgRaised }}>
                    <th style={{ width: 28, padding: "7px 6px 7px 10px" }} />
                    <th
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
                      Service
                    </th>
                    <th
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
                      Status
                    </th>
                    <th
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
                      Startup
                    </th>
                    <th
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
                      PID
                    </th>
                    <th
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
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        style={{
                          padding: "24px",
                          textAlign: "center",
                          color: ss.textMuted,
                          fontSize: 12,
                        }}
                      >
                        No services match your filter or search.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((svc) => (
                      <ServiceRow
                        actions={getActions(svc.name)}
                        key={svc.name}
                        onRestart={() => runAction(svc, "restart")}
                        onStart={() => runAction(svc, "start")}
                        onStop={() => runAction(svc, "stop")}
                        svc={svc}
                      />
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            padding: 48,
            color: ss.textMuted,
            fontSize: 12,
          }}
        >
          <svg
            fill="none"
            height="32"
            stroke="currentColor"
            strokeWidth="1.5"
            style={{ opacity: 0.4 }}
            viewBox="0 0 24 24"
            width="32"
          >
            <rect height="14" rx="2" width="20" x="2" y="5" />
            <line x1="2" x2="22" y1="10" y2="10" />
          </svg>
          <div style={{ fontWeight: 600, color: ss.textSecondary }}>
            No Remote PC Connected
          </div>
          <div style={{ textAlign: "center", maxWidth: 320, lineHeight: 1.6 }}>
            Connect to a remote PC from the Dashboard or Remote Tools page
            first. Services will be loaded automatically from the connected
            target.
          </div>
        </div>
      )}
    </div>
  );
}
