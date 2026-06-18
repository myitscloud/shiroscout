import { useCallback, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { getSecurityLogs } from "@/lib/tauri-commands";
import { exportToCsv } from "@/lib/export-utils";
import { useSortable } from "@/hooks/useSortable";
import type { SecurityEvent, EventCategory, AccessState } from "./security-logs-types";
import { filterEvents } from "./security-logs-utils";
import { FilterBtn } from "./components/FilterBtn";
import { SecurityAlerts } from "./components/SecurityAlerts";
import { SecurityLogTable } from "./components/SecurityLogTable";

export default function SecurityLogs() {
  const { addLog } = useEnvironment();
  const [outcomeFilter, setOutcomeFilter] = useState<
    "All" | "Success" | "Failure" | "Audit"
  >("All");
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | "All">(
    "All",
  );
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [accessState, setAccessState] = useState<AccessState>("loading");

  const loadEvents = useCallback(async () => {
    setRefreshing(true);
    setAccessState("loading");
    addLog("log-info", "[SEC] Refreshing security event log…");
    try {
      const raw = await getSecurityLogs();
      const arr = Array.isArray(raw) ? (raw as unknown as SecurityEvent[]) : [];
      setEvents(arr);
      setAccessState(arr.length === 0 ? "empty" : "ok");
      addLog("log-ok", `[OK] ${arr.length} security events loaded`);
    } catch (err) {
      const msg = String(err).toLowerCase();
      if (msg.includes("access") || msg.includes("privilege")) {
        setAccessState("denied");
        addLog(
          "log-warn",
          "[SEC] Access denied reading Security log — run as administrator",
        );
      } else {
        setAccessState("empty");
        addLog(
          "log-err",
          `[SEC] Failed to load security events: ${String(err)}`,
        );
      }
    }
    setRefreshing(false);
  }, [addLog]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const filtered = useMemo(
    () => filterEvents(events, outcomeFilter, categoryFilter, search),
    [events, outcomeFilter, categoryFilter, search],
  );

  const { sorted, sortBy, toggleSort, indicator } = useSortable(
    filtered,
    "time",
    "desc",
  );

  const failureCount = events.filter((e) => e.outcome === "Failure").length;
  const lockoutCount = events.filter(
    (e) => e.category === "AccountLockout",
  ).length;
  const suspiciousIPs = [
    ...new Set(
      events
        .filter((e) => e.outcome === "Failure" && e.ip !== "-" && e.ip !== "—")
        .map((e) => e.ip),
    ),
  ];

  async function handleRefresh() {
    await loadEvents();
  }

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>
        {"@keyframes ss-spin { to { transform: rotate(360deg) } }"}
      </style>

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
              <title>Security</title>
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            Security Logs
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Logon attempts, account lockouts, privilege use, and policy changes
          </div>
        </div>
        <button
          disabled={refreshing}
          onClick={handleRefresh}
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
            cursor: refreshing ? "wait" : "pointer",
            fontFamily: ss.fontUI,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            style={{
              animation: refreshing ? "ss-spin .8s linear infinite" : "none",
            }}
            viewBox="0 0 24 24"
            width="12"
          >
            <title>Refresh</title>
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <SecurityAlerts
        accessState={accessState}
        failureCount={failureCount}
        lockoutCount={lockoutCount}
        suspiciousIPs={suspiciousIPs}
      />

      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        {[
          {
            label: "Failures",
            count: events.filter((e) => e.outcome === "Failure").length,
            color: ss.badgeErr,
            bg: ss.badgeErrBg,
          },
          {
            label: "Lockouts",
            count: events.filter((e) => e.category === "AccountLockout").length,
            color: ss.badgeWarn,
            bg: ss.badgeWarnBg,
          },
          {
            label: "Successes",
            count: events.filter((e) => e.outcome === "Success").length,
            color: ss.badgeOk,
            bg: ss.badgeOkBg,
          },
          {
            label: "Total",
            count: events.length,
            color: ss.badgeInfo,
            bg: ss.badgeInfoBg,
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
        <div style={{ display: "flex", gap: 4 }}>
          <span
            style={{
              fontSize: 10,
              color: ss.textMuted,
              alignSelf: "center",
              marginRight: 2,
            }}
          >
            OUTCOME:
          </span>
          {(["All", "Success", "Failure", "Audit"] as const).map((o) => (
            <FilterBtn
              active={outcomeFilter === o}
              color={
                o === "Success"
                  ? ss.badgeOk
                  : o === "Failure"
                    ? ss.badgeErr
                    : o === "Audit"
                      ? ss.badgeInfo
                      : undefined
              }
              key={o}
              label={o}
              onClick={() => setOutcomeFilter(o)}
            />
          ))}
        </div>
        <div style={{ width: 1, height: 18, background: ss.border }} />
        <div style={{ display: "flex", gap: 4 }}>
          <span
            style={{
              fontSize: 10,
              color: ss.textMuted,
              alignSelf: "center",
              marginRight: 2,
            }}
          >
            TYPE:
          </span>
          {(
            [
              "All",
              "Logon",
              "AccountLockout",
              "PrivilegeUse",
              "PolicyChange",
            ] as const
          ).map((c) => (
            <FilterBtn
              active={categoryFilter === c}
              key={c}
              label={
                c === "AccountLockout"
                  ? "Lockout"
                  : c === "PrivilegeUse"
                    ? "Privilege"
                    : c === "PolicyChange"
                      ? "Policy"
                      : c
              }
              onClick={() => setCategoryFilter(c)}
            />
          ))}
        </div>
        <div style={{ flex: 1 }} />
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
            <title>Search</title>
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <input
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by account, IP, event ID…"
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontUI,
              fontSize: 11,
              color: ss.textPrimary,
              width: 200,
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
              }}
            >
              ×
            </button>
          )}
        </div>
        <span
          style={{ fontSize: 10, color: ss.textMuted, fontFamily: ss.fontMono }}
        >
          {filtered.length} / {events.length}
        </span>
        <button
          onClick={() =>
            exportToCsv(
              filtered.map((e) => ({
                Time: e.time,
                "Event ID": e.eventId,
                Category: e.category,
                Outcome: e.outcome,
                Account: e.account,
                "Source IP": e.ip,
                Computer: e.computer,
                Details: e.details,
              })),
              "security-logs.csv",
            )
          }
          style={{
            padding: "5px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
          }}
          title="Export as CSV"
        >
          Export CSV
        </button>
      </div>

      <SecurityLogTable
        events={sorted}
        accessState={accessState}
        expanded={expanded}
        sortBy={sortBy}
        toggleSort={toggleSort}
        indicator={indicator}
        onExpand={setExpanded}
      />
    </div>
  );
}