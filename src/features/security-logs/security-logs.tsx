import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { runPs } from "@/lib/tauri-commands";

type EventCategory =
  | "Logon"
  | "Logoff"
  | "AccountLockout"
  | "PrivilegeUse"
  | "PolicyChange"
  | "ObjectAccess";

interface SecurityEvent {
  account: string;
  category: EventCategory;
  computer: string;
  details: string;
  eventId: number;
  id: number;
  ip: string;
  outcome: "Success" | "Failure" | "Audit";
  time: string;
}

const LOAD_SEC_PS = `
$ids = @(4624,4625,4634,4647,4648,4672,4673,4719,4720,4740)
$i = 0
Get-WinEvent -LogName Security -MaxEvents 300 -ErrorAction SilentlyContinue |
  Where-Object { $_.Id -in $ids } |
  Select-Object -First 100 |
  ForEach-Object {
    $i++; $eid = [int]$_.Id; $p = $_.Properties
    if     ($eid -in @(4624,4625,4648)) { $cat = 'Logon' }
    elseif ($eid -in @(4634,4647))      { $cat = 'Logoff' }
    elseif ($eid -in @(4740,4720))      { $cat = 'AccountLockout' }
    elseif ($eid -in @(4672,4673))      { $cat = 'PrivilegeUse' }
    elseif ($eid -eq 4719)              { $cat = 'PolicyChange' }
    else                                { $cat = 'ObjectAccess' }
    if     ($eid -eq 4625)              { $out = 'Failure' }
    elseif ($eid -in @(4740,4720,4719)) { $out = 'Audit' }
    else                                { $out = 'Success' }
    $acct = if ($eid -in @(4624,4625,4648) -and $p.Count -gt 5)   { [string]$p[5].Value }
            elseif ($eid -in @(4634,4647) -and $p.Count -gt 1)    { [string]$p[1].Value }
            elseif ($eid -eq 4740 -and $p.Count -gt 0)            { [string]$p[0].Value }
            elseif ($eid -in @(4672,4673) -and $p.Count -gt 1)    { [string]$p[1].Value }
            elseif ($eid -eq 4719 -and $p.Count -gt 1)            { [string]$p[1].Value }
            else                                                   { '-' }
    $ipv = '-'
    if ($eid -eq 4624 -and $p.Count -gt 18) {
      $v = [string]$p[18].Value
      if ($v -and $v -notin @('-','::1','127.0.0.1')) { $ipv = $v }
    } elseif ($eid -eq 4625 -and $p.Count -gt 19) {
      $v = [string]$p[19].Value
      if ($v -and $v -notin @('-','::1','127.0.0.1')) { $ipv = $v }
    }
    [PSCustomObject]@{
      id       = $i
      eventId  = $eid
      time     = $_.TimeCreated.ToString('MM/dd HH:mm:ss')
      category = $cat
      outcome  = $out
      account  = if ($acct -and $acct -ne '-') { $acct } else { '-' }
      computer = ($_.MachineName -replace '\\..*','')
      ip       = $ipv
      details  = ($_.Message -split '\r?\n')[0] -replace '^(.{0,120}).*','$1'
    }
  } | ConvertTo-Json -Compress
`.trim();

const CATEGORY_LABELS: Record<EventCategory, string> = {
  Logon: "Logon",
  Logoff: "Logoff",
  AccountLockout: "Lockout",
  PrivilegeUse: "Privilege",
  PolicyChange: "Policy",
  ObjectAccess: "Object",
};

function OutcomeBadge({ outcome }: { outcome: SecurityEvent["outcome"] }) {
  const map = {
    Success: { bg: ss.badgeOkBg, color: ss.badgeOk },
    Failure: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Audit: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
  };
  const { bg, color } = map[outcome];
  return (
    <span
      style={{
        padding: "2px 7px",
        borderRadius: 10,
        fontSize: 9,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      {outcome === "Success" && "✓ SUCCESS"}
      {outcome === "Failure" && "✖ FAILURE"}
      {outcome === "Audit" && "ℹ AUDIT"}
    </span>
  );
}

function CategoryBadge({ category }: { category: EventCategory }) {
  const colorMap: Record<EventCategory, string> = {
    Logon: ss.accentBlue,
    Logoff: ss.textSecondary,
    AccountLockout: ss.badgeErr,
    PrivilegeUse: ss.badgePurple,
    PolicyChange: ss.badgeWarn,
    ObjectAccess: ss.textSecondary,
  };
  return (
    <span
      style={{
        fontSize: 9,
        padding: "2px 7px",
        borderRadius: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: ss.bgRaised,
        color: colorMap[category],
        border: `1px solid ${ss.border}`,
      }}
    >
      {CATEGORY_LABELS[category]}
    </span>
  );
}

type AccessState = "ok" | "denied" | "loading" | "empty";

function isAccessDenied(stdout: string, stderr: string, success: boolean) {
  const combined = `${stdout} ${stderr}`.toLowerCase();
  return (
    combined.includes("access is denied") ||
    combined.includes("the caller does not have the required privilege") ||
    combined.includes("openevtlog") ||
    (!success && combined.includes("security"))
  );
}

function parseSecurityEvents(stdout: string): SecurityEvent[] {
  const trimmed = stdout.trim();
  if (!trimmed || trimmed === "null") {
    return [];
  }
  const raw = JSON.parse(trimmed);
  return (Array.isArray(raw) ? raw : [raw]) as SecurityEvent[];
}

export default function SecurityLogs() {
  const { addLog } = useEnvironment();
  const [outcomeFilter, setOutcomeFilter] = useState<
    "All" | "Success" | "Failure" | "Audit"
  >("All");
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | "All">(
    "All"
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
      const r = await runPs(LOAD_SEC_PS, undefined, 30);
      if (isAccessDenied(r.stdout ?? "", r.stderr ?? "", r.success)) {
        setAccessState("denied");
        addLog(
          "log-warn",
          "[SEC] Access denied — run as administrator to read Security log"
        );
        setRefreshing(false);
        return;
      }
      if (r.success && r.stdout) {
        const arr = parseSecurityEvents(r.stdout);
        setEvents(arr);
        setAccessState(arr.length === 0 ? "empty" : "ok");
        addLog("log-ok", `[OK] ${arr.length} security events loaded`);
      } else {
        setEvents([]);
        setAccessState("empty");
      }
    } catch (err) {
      const msg = String(err).toLowerCase();
      if (msg.includes("access") || msg.includes("privilege")) {
        setAccessState("denied");
        addLog(
          "log-warn",
          "[SEC] Access denied reading Security log — run as administrator"
        );
      } else {
        setAccessState("empty");
        addLog(
          "log-err",
          `[SEC] Failed to load security events: ${String(err)}`
        );
      }
    }
    setRefreshing(false);
  }, [addLog]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const filtered = useMemo(() => {
    return events.filter((e) => {
      const matchOutcome =
        outcomeFilter === "All" || e.outcome === outcomeFilter;
      const matchCategory =
        categoryFilter === "All" || e.category === categoryFilter;
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        e.account.toLowerCase().includes(q) ||
        e.ip.includes(q) ||
        String(e.eventId).includes(q);
      return matchOutcome && matchCategory && matchSearch;
    });
  }, [events, outcomeFilter, categoryFilter, search]);

  const failureCount = events.filter((e) => e.outcome === "Failure").length;
  const lockoutCount = events.filter(
    (e) => e.category === "AccountLockout"
  ).length;
  const suspiciousIPs = [
    ...new Set(
      events
        .filter((e) => e.outcome === "Failure" && e.ip !== "-" && e.ip !== "—")
        .map((e) => e.ip)
    ),
  ];

  async function handleRefresh() {
    await loadEvents();
  }

  function FilterBtn({
    label,
    active,
    onClick,
    color,
  }: {
    label: string;
    active: boolean;
    onClick: () => void;
    color?: string;
  }) {
    return (
      <button
        onClick={onClick}
        style={{
          padding: "4px 10px",
          borderRadius: 5,
          fontSize: 11,
          cursor: "pointer",
          fontFamily: ss.fontUI,
          background: active ? ss.bgActive : "none",
          border: `1px solid ${active ? ss.border : "transparent"}`,
          color: active ? (color ?? ss.textPrimary) : ss.textSecondary,
          transition: "all .12s",
        }}
      >
        {label}
      </button>
    );
  }

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Header */}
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

      {/* Access denied banner */}
      {accessState === "denied" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            marginBottom: 10,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 8,
          }}
        >
          <svg
            fill="none"
            height="14"
            stroke={ss.badgeWarn}
            strokeWidth="2"
            style={{ flexShrink: 0 }}
            viewBox="0 0 24 24"
            width="14"
          >
            <title>Access Denied</title>
            <rect height="11" rx="2" width="18" x="3" y="11" />
            <path d="M7 11V7a5 5 0 0110 0v4" />
          </svg>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.badgeWarn }}>
              Access denied — administrator privileges required
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              The Security event log can only be read when running ShiroScout as
              administrator. Restart the app with "Run as Administrator" to view
              security events.
            </div>
          </div>
        </div>
      )}

      {/* Loading state */}
      {accessState === "loading" && (
        <div
          style={{
            color: ss.textMuted,
            fontSize: 12,
            padding: "12px 0",
            marginBottom: 10,
          }}
        >
          Loading security events…
        </div>
      )}

      {/* Alert banners */}
      {accessState === "ok" && failureCount >= 3 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            marginBottom: 10,
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.25)",
            borderRadius: 8,
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: ss.ledRed,
              boxShadow: `0 0 6px ${ss.ledRedGlow}`,
              flexShrink: 0,
            }}
          />
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledRed }}>
              {failureCount} failed logon attempts detected — possible brute
              force
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Suspicious IPs: {suspiciousIPs.join(", ")} · {lockoutCount}{" "}
              account lockout{lockoutCount === 1 ? "" : "s"}
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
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

      {/* Toolbar */}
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
      </div>

      {/* Table */}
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
            <tr style={{ background: ss.bgRaised }}>
              <th style={{ width: 28 }} />
              {[
                "Time",
                "Event ID",
                "Category",
                "Outcome",
                "Account",
                "Source IP",
                "Details",
              ].map((h) => (
                <th
                  key={h}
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
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {accessState === "denied" ? (
              <tr>
                <td
                  colSpan={8}
                  style={{
                    padding: "24px",
                    textAlign: "center",
                    color: ss.badgeWarn,
                    fontSize: 12,
                  }}
                >
                  Administrator access required to read the Security event log.
                </td>
              </tr>
            ) : accessState === "loading" ? (
              <tr>
                <td
                  colSpan={8}
                  style={{
                    padding: "24px",
                    textAlign: "center",
                    color: ss.textMuted,
                    fontSize: 12,
                  }}
                >
                  Loading…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  style={{
                    padding: "24px",
                    textAlign: "center",
                    color: ss.textMuted,
                    fontSize: 12,
                  }}
                >
                  {events.length === 0
                    ? "No security events found."
                    : "No events match the current filter."}
                </td>
              </tr>
            ) : null}
            {accessState === "ok" &&
              filtered.map((evt) => (
                <Fragment key={evt.id}>
                  <tr
                    onClick={() =>
                      setExpanded(expanded === evt.id ? null : evt.id)
                    }
                    style={{ cursor: "pointer" }}
                  >
                    <td
                      style={{
                        width: 28,
                        padding: "6px 6px 6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <svg
                        fill="none"
                        height="10"
                        stroke={ss.textMuted}
                        strokeWidth="2"
                        style={{
                          transform:
                            expanded === evt.id ? "rotate(90deg)" : "rotate(0)",
                          transition: "transform .15s",
                        }}
                        viewBox="0 0 24 24"
                        width="10"
                      >
                        <title>Expand</title>
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 10,
                          color: ss.textMuted,
                        }}
                      >
                        {evt.time}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 11,
                          color: ss.accentBlue,
                        }}
                      >
                        {evt.eventId}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <CategoryBadge category={evt.category} />
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <OutcomeBadge outcome={evt.outcome} />
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 11,
                          color: ss.textPrimary,
                        }}
                      >
                        {evt.account}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 11,
                          color:
                            evt.outcome === "Failure" &&
                            evt.ip !== "-" &&
                            evt.ip !== "—"
                              ? ss.badgeErr
                              : ss.textMuted,
                        }}
                      >
                        {evt.ip}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                        maxWidth: 240,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11,
                          color: ss.textSecondary,
                          display: "-webkit-box",
                          WebkitLineClamp: 1,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {evt.details}
                      </span>
                    </td>
                  </tr>
                  {expanded === evt.id && (
                    <tr>
                      <td />
                      <td
                        colSpan={7}
                        style={{
                          padding: "0 10px 10px",
                          background: ss.bgRaised,
                        }}
                      >
                        <div
                          style={{
                            background: ss.bgBase,
                            border: `1px solid ${ss.border}`,
                            borderRadius: 6,
                            padding: "10px 12px",
                            fontSize: 11,
                            color: ss.textSecondary,
                            lineHeight: 1.7,
                          }}
                        >
                          <div
                            style={{
                              marginBottom: 6,
                              fontWeight: 600,
                              color: ss.textPrimary,
                            }}
                          >
                            Event {evt.eventId} — {evt.category} —{" "}
                            {evt.computer}
                          </div>
                          {evt.details}
                          <div
                            style={{
                              marginTop: 8,
                              padding: "6px 10px",
                              background: "#090c10",
                              borderRadius: 5,
                              fontFamily: ss.fontMono,
                              fontSize: 10,
                              color: ss.accentBlue,
                            }}
                          >
                            PS&gt;{" "}
                            <span style={{ color: ss.badgeOk }}>
                              Get-WinEvent -LogName Security -MaxEvents 10 |
                              Where-Object Id -eq {evt.eventId} | Format-List
                            </span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
