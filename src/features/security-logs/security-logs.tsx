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

const INITIAL_SECURITY_EVENTS: SecurityEvent[] = [
  {
    id: 1,
    eventId: 4624,
    time: "05/25 09:01:14",
    category: "Logon",
    outcome: "Success",
    account: "jsmith",
    computer: "DESKTOP-CORP01",
    ip: "192.168.1.42",
    details: "Interactive logon. Logon Type: 2. Auth: Kerberos.",
  },
  {
    id: 2,
    eventId: 4625,
    time: "05/24 23:15:44",
    category: "Logon",
    outcome: "Failure",
    account: "administrator",
    computer: "DESKTOP-CORP01",
    ip: "192.168.1.55",
    details: "Unknown user name or bad password. Logon Type: 3 (Network).",
  },
  {
    id: 3,
    eventId: 4625,
    time: "05/24 23:14:22",
    category: "Logon",
    outcome: "Failure",
    account: "administrator",
    computer: "DESKTOP-CORP01",
    ip: "192.168.1.55",
    details:
      "Unknown user name or bad password. Logon Type: 3 (Network). 2nd attempt.",
  },
  {
    id: 4,
    eventId: 4625,
    time: "05/24 23:13:55",
    category: "Logon",
    outcome: "Failure",
    account: "administrator",
    computer: "DESKTOP-CORP01",
    ip: "192.168.1.55",
    details:
      "Unknown user name or bad password. Logon Type: 3 (Network). 1st attempt.",
  },
  {
    id: 5,
    eventId: 4740,
    time: "05/24 22:30:11",
    category: "AccountLockout",
    outcome: "Audit",
    account: "jdoe",
    computer: "DESKTOP-CORP01",
    ip: "-",
    details: "Account locked after 3 failed attempts. Caller: WORKSTATION-02.",
  },
  {
    id: 6,
    eventId: 4672,
    time: "05/25 09:01:14",
    category: "PrivilegeUse",
    outcome: "Success",
    account: "jsmith",
    computer: "DESKTOP-CORP01",
    ip: "-",
    details: "SeDebugPrivilege, SeChangeNotifyPrivilege assigned to new logon.",
  },
  {
    id: 7,
    eventId: 4634,
    time: "05/25 09:00:58",
    category: "Logoff",
    outcome: "Success",
    account: "jsmith",
    computer: "DESKTOP-CORP01",
    ip: "-",
    details: "Account logged off. Logon Type: 2.",
  },
  {
    id: 8,
    eventId: 4624,
    time: "05/25 08:55:00",
    category: "Logon",
    outcome: "Success",
    account: "jsmith",
    computer: "DESKTOP-CORP01",
    ip: "192.168.1.42",
    details: "Interactive logon after screen unlock.",
  },
  {
    id: 9,
    eventId: 4719,
    time: "05/24 18:00:22",
    category: "PolicyChange",
    outcome: "Audit",
    account: "jsmith",
    computer: "DESKTOP-CORP01",
    ip: "-",
    details: "System audit policy changed. Category: Logon/Logoff.",
  },
  {
    id: 10,
    eventId: 4648,
    time: "05/24 14:20:05",
    category: "Logon",
    outcome: "Failure",
    account: "svc-backup",
    computer: "DESKTOP-CORP01",
    ip: "192.168.1.100",
    details:
      "Logon attempt using explicit credentials. Target: CORP\\svc-backup.",
  },
];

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
      {outcome === "Success"
        ? "✓ SUCCESS"
        : outcome === "Failure"
          ? "✖ FAILURE"
          : "ℹ AUDIT"}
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
  const [events, setEvents] = useState<SecurityEvent[]>(
    INITIAL_SECURITY_EVENTS
  );

  const loadEvents = useCallback(async () => {
    setRefreshing(true);
    addLog("log-info", "[SEC] Refreshing security event log…");
    try {
      const r = await runPs(LOAD_SEC_PS, undefined, 30);
      if (r.success && r.stdout) {
        const raw = JSON.parse(r.stdout.trim());
        const arr = (Array.isArray(raw) ? raw : [raw]) as SecurityEvent[];
        setEvents(arr);
        addLog("log-ok", `[OK] ${arr.length} security events loaded`);
      }
    } catch {
      /* keep mock */
    }
    setRefreshing(false);
  }, [addLog]); // addLog is stable from context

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
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {/* Alert banners */}
      {failureCount >= 3 && (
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
            {filtered.map((evt) => (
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
                          Event {evt.eventId} — {evt.category} — {evt.computer}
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
