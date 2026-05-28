import { Fragment, useCallback, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { runPs } from "@/lib/tauri-commands";

type ActionState = "idle" | "running" | "done" | "error";

interface ADUser {
  department: string;
  displayName: string;
  email: string;
  enabled: boolean;
  groups: string[];
  lastLogon: string;
  locked: boolean;
  ou: string;
  passwordExpired: boolean;
  samAccount: string;
  title: string;
}

const AD_USERS: ADUser[] = [
  {
    samAccount: "jsmith",
    displayName: "John Smith",
    email: "jsmith@corp.local",
    department: "IT",
    title: "Systems Administrator",
    enabled: true,
    locked: false,
    passwordExpired: false,
    lastLogon: "Today 09:01",
    groups: ["Domain Admins", "IT Staff", "VPN Users"],
    ou: "OU=IT,DC=corp,DC=local",
  },
  {
    samAccount: "jdoe",
    displayName: "Jane Doe",
    email: "jdoe@corp.local",
    department: "HR",
    title: "HR Coordinator",
    enabled: true,
    locked: true,
    passwordExpired: false,
    lastLogon: "Yesterday",
    groups: ["Domain Users", "HR Staff"],
    ou: "OU=HR,DC=corp,DC=local",
  },
  {
    samAccount: "bwilliams",
    displayName: "Bob Williams",
    email: "bwilliams@corp.local",
    department: "Finance",
    title: "Financial Analyst",
    enabled: true,
    locked: false,
    passwordExpired: true,
    lastLogon: "05/24 14:30",
    groups: ["Domain Users", "Finance", "VPN Users"],
    ou: "OU=Finance,DC=corp,DC=local",
  },
  {
    samAccount: "mgarcia",
    displayName: "Maria Garcia",
    email: "mgarcia@corp.local",
    department: "Sales",
    title: "Sales Manager",
    enabled: true,
    locked: false,
    passwordExpired: false,
    lastLogon: "05/25 08:45",
    groups: ["Domain Users", "Sales", "Management"],
    ou: "OU=Sales,DC=corp,DC=local",
  },
  {
    samAccount: "tdavis",
    displayName: "Tom Davis",
    email: "tdavis@corp.local",
    department: "IT",
    title: "Help Desk Analyst",
    enabled: true,
    locked: false,
    passwordExpired: false,
    lastLogon: "Today 08:15",
    groups: ["Domain Users", "IT Staff", "Help Desk"],
    ou: "OU=IT,DC=corp,DC=local",
  },
  {
    samAccount: "sconnor",
    displayName: "Sarah Connor",
    email: "sconnor@corp.local",
    department: "Marketing",
    title: "Marketing Specialist",
    enabled: false,
    locked: false,
    passwordExpired: false,
    lastLogon: "04/01 11:00",
    groups: ["Domain Users", "Marketing"],
    ou: "OU=Marketing,DC=corp,DC=local",
  },
  {
    samAccount: "svc-backup",
    displayName: "Backup Service",
    email: "svc-backup@corp.local",
    department: "IT",
    title: "Service Account",
    enabled: true,
    locked: false,
    passwordExpired: false,
    lastLogon: "Today 02:00",
    groups: ["Service Accounts", "Backup Operators"],
    ou: "OU=ServiceAccounts,DC=corp,DC=local",
  },
];

function StatusChip({
  label,
  color,
  bg,
}: {
  label: string;
  color: string;
  bg: string;
}) {
  return (
    <span
      style={{
        fontSize: 9,
        padding: "1px 6px",
        borderRadius: 8,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
        marginRight: 4,
      }}
    >
      {label}
    </span>
  );
}

function ActionBtn({
  label,
  onClick,
  status,
  variant = "default",
  disabled,
}: {
  label: string;
  onClick: () => void;
  status: ActionState;
  variant?: "default" | "success" | "danger" | "warning";
  disabled?: boolean;
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";
  const hoverMap = {
    default: { bg: ss.bgActive, color: ss.textPrimary, border: "#444c56" },
    success: {
      bg: ss.badgeOkBg,
      color: ss.badgeOk,
      border: "rgba(63,185,80,.35)",
    },
    danger: {
      bg: ss.badgeErrBg,
      color: ss.badgeErr,
      border: "rgba(248,81,73,.35)",
    },
    warning: {
      bg: ss.badgeWarnBg,
      color: ss.badgeWarn,
      border: "rgba(210,153,34,.35)",
    },
  };
  const hc = hoverMap[variant];
  return (
    <button
      disabled={disabled || isRunning}
      onClick={onClick}
      onMouseEnter={() => !disabled && setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "3px 9px",
        height: 24,
        background: disabled
          ? "transparent"
          : isRunning
            ? ss.bgActive
            : isDone
              ? ss.badgeOkBg
              : isError
                ? ss.badgeErrBg
                : hov
                  ? hc.bg
                  : ss.bgRaised,
        border: `1px solid ${disabled ? ss.border : isRunning ? ss.accentBlueBorder : isDone ? "rgba(63,185,80,.35)" : isError ? "rgba(248,81,73,.35)" : hov ? hc.border : ss.border}`,
        borderRadius: 5,
        fontSize: 10,
        cursor: disabled || isRunning ? "not-allowed" : "pointer",
        color: disabled
          ? ss.textMuted
          : isRunning
            ? ss.accentBlue
            : isDone
              ? ss.badgeOk
              : isError
                ? ss.badgeErr
                : hov
                  ? hc.color
                  : ss.textSecondary,
        transition: "all .12s",
        fontFamily: ss.fontUI,
        opacity: disabled ? 0.4 : 1,
        flexShrink: 0,
      }}
    >
      {isRunning ? (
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
      ) : isDone ? (
        <svg
          fill="none"
          height="9"
          stroke={ss.badgeOk}
          strokeWidth="2.5"
          viewBox="0 0 24 24"
          width="9"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : isError ? (
        <svg
          fill="none"
          height="9"
          stroke={ss.badgeErr}
          strokeWidth="2.5"
          viewBox="0 0 24 24"
          width="9"
        >
          <line x1="18" x2="6" y1="6" y2="18" />
          <line x1="6" x2="18" y1="6" y2="18" />
        </svg>
      ) : null}
      {label}
    </button>
  );
}

export default function ADUsers() {
  const { env, addLog } = useEnvironment();
  const [users, setUsers] = useState<ADUser[]>(AD_USERS);
  const [actionMap, setActionMap] = useState<
    Record<string, Record<string, ActionState>>
  >({});
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adSearch, setAdSearch] = useState("");
  const [searching, setSearching] = useState(false);

  const isDomainLocked =
    env.envType === "workgroup" || env.envType === "checking";

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return q
      ? users.filter(
          (u) =>
            u.samAccount.toLowerCase().includes(q) ||
            u.displayName.toLowerCase().includes(q) ||
            u.department.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q)
        )
      : users;
  }, [users, search]);

  const setAction = useCallback(
    (sam: string, action: string, state: ActionState) => {
      setActionMap((p) => ({
        ...p,
        [sam]: { ...(p[sam] ?? {}), [action]: state },
      }));
    },
    []
  );

  const runAction = useCallback(
    async (user: ADUser, action: string, cmd: string) => {
      setAction(user.samAccount, action, "running");
      addLog(
        "log-info",
        `[AD] ${action} ${user.samAccount}: ${cmd.substring(0, 60)}…`
      );
      try {
        const result = await runPs(cmd, undefined, 30);
        if (result.success) {
          setUsers((p) =>
            p.map((u) => {
              if (u.samAccount !== user.samAccount) {
                return u;
              }
              if (action === "unlock") {
                return { ...u, locked: false };
              }
              if (action === "disable") {
                return { ...u, enabled: false };
              }
              if (action === "enable") {
                return { ...u, enabled: true };
              }
              return u;
            })
          );
          setAction(user.samAccount, action, "done");
          addLog("log-ok", `[OK] AD: ${user.samAccount} — ${action} completed`);
        } else {
          setAction(user.samAccount, action, "error");
          addLog(
            "log-err",
            `[ERR] AD ${action} failed: ${result.stderr || "Unknown error"}`
          );
        }
      } catch (e) {
        setAction(user.samAccount, action, "error");
        addLog("log-err", `[ERR] AD ${action} exception: ${String(e)}`);
      }
      setTimeout(() => setAction(user.samAccount, action, "idle"), 4000);
    },
    [addLog, setAction]
  );

  async function handleADSearch() {
    if (!adSearch.trim()) {
      return;
    }
    setSearching(true);
    addLog("log-info", `[AD] Searching Active Directory for: ${adSearch}…`);
    const q = adSearch.trim().replace(/'/g, "");
    const cmd = `
$ErrorActionPreference = 'Stop'
try {
  $users = Get-ADUser -Filter "SamAccountName -like '*${q}*' -or Name -like '*${q}*' -or EmailAddress -like '*${q}*'" \`
    -Properties DisplayName,Department,Title,Enabled,LockedOut,PasswordExpired,LastLogonDate,EmailAddress,MemberOf |
    Select-Object -First 50
  $result = $users | ForEach-Object {
    $groups = @()
    try { $groups = $_.MemberOf | ForEach-Object { (Get-ADGroup $_).Name } } catch {}
    $ou = $_.DistinguishedName -replace '^CN=[^,]+,',''
    [PSCustomObject]@{
      samAccount      = $_.SamAccountName
      displayName     = if($_.DisplayName){$_.DisplayName}else{$_.SamAccountName}
      email           = if($_.EmailAddress){$_.EmailAddress}else{""}
      department      = if($_.Department){$_.Department}else{""}
      title           = if($_.Title){$_.Title}else{""}
      enabled         = [bool]$_.Enabled
      locked          = [bool]$_.LockedOut
      passwordExpired = [bool]$_.PasswordExpired
      lastLogon       = if($_.LastLogonDate){$_.LastLogonDate.ToString('MM/dd HH:mm')}else{'Never'}
      groups          = $groups
      ou              = $ou
    }
  }
  $result | ConvertTo-Json -Depth 3
} catch { Write-Error $_.Exception.Message }`;
    try {
      const result = await runPs(cmd, undefined, 30);
      if (result.success && result.stdout.trim()) {
        const raw = JSON.parse(result.stdout);
        const parsed: ADUser[] = (Array.isArray(raw) ? raw : [raw]).map(
          (u) => ({
            samAccount: u.samAccount ?? "",
            displayName: u.displayName ?? u.samAccount ?? "",
            email: u.email ?? "",
            department: u.department ?? "",
            title: u.title ?? "",
            enabled: Boolean(u.enabled),
            locked: Boolean(u.locked),
            passwordExpired: Boolean(u.passwordExpired),
            lastLogon: u.lastLogon ?? "Unknown",
            groups: Array.isArray(u.groups) ? u.groups : [],
            ou: u.ou ?? "",
          })
        );
        setUsers(parsed);
        addLog(
          "log-ok",
          `[OK] AD search: ${parsed.length} user(s) found for "${adSearch}"`
        );
      } else {
        addLog(
          "log-warn",
          `[WARN] AD search returned no results${result.stderr ? `: ${result.stderr}` : ""}`
        );
      }
    } catch (e) {
      addLog("log-err", `[ERR] AD search failed: ${String(e)}`);
    }
    setSearching(false);
  }

  if (isDomainLocked) {
    return (
      <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
        <div style={{ marginBottom: 14 }}>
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
              <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            AD Users
            <span
              style={{
                fontSize: 10,
                padding: "2px 7px",
                borderRadius: 10,
                background: ss.accentBlueBg,
                color: ss.accentBlue,
                fontFamily: ss.fontMono,
                fontWeight: 600,
              }}
            >
              AD
            </span>
          </div>
        </div>
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "40px 20px",
              gap: 14,
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: "50%",
                background: ss.badgeErrBg,
                border: "1px solid rgba(248,81,73,.3)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                fill="none"
                height="24"
                stroke={ss.badgeErr}
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="24"
              >
                <rect height="11" rx="2" width="18" x="3" y="11" />
                <path d="M7 11V7a5 5 0 0110 0v4" />
              </svg>
            </div>
            <div>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: ss.badgeErr,
                  marginBottom: 6,
                }}
              >
                Domain-Joined Environment Required
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: ss.textMuted,
                  maxWidth: 340,
                  lineHeight: 1.6,
                }}
              >
                Active Directory user management requires this machine to be
                joined to a domain. The DOMAIN LED is currently showing red or
                checking.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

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
              <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
              <circle cx="12" cy="7" r="4" />
              <path d="M16 3.13a4 4 0 010 7.75" />
            </svg>
            AD Users — {env.domainName}
            <span
              style={{
                fontSize: 10,
                padding: "2px 7px",
                borderRadius: 10,
                background: ss.accentBlueBg,
                color: ss.accentBlue,
                fontFamily: ss.fontMono,
                fontWeight: 600,
              }}
            >
              AD
            </span>
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Active Directory user management — unlock, disable, reset passwords,
            group membership
          </div>
        </div>
      </div>

      {/* AD Search bar */}
      <div
        style={{
          display: "flex",
          gap: 8,
          marginBottom: 14,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: 12,
        }}
      >
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 10,
              color: ss.textMuted,
              marginBottom: 4,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: ".06em",
            }}
          >
            Search Active Directory
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <div
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 6,
                padding: "0 10px",
                height: 32,
              }}
            >
              <svg
                fill="none"
                height="12"
                stroke={ss.textMuted}
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" x2="16.65" y1="21" y2="16.65" />
              </svg>
              <input
                onChange={(e) => setAdSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleADSearch()}
                placeholder="Search by name, SAM, email, department…"
                style={{
                  flex: 1,
                  background: "none",
                  border: "none",
                  outline: "none",
                  fontFamily: ss.fontUI,
                  fontSize: 11,
                  color: ss.textPrimary,
                }}
                value={adSearch}
              />
            </div>
            <button
              disabled={searching}
              onClick={handleADSearch}
              style={{
                padding: "0 16px",
                borderRadius: 6,
                background: ss.accentBlueBg,
                border: `1px solid ${ss.accentBlueBorder}`,
                color: ss.accentBlue,
                fontSize: 11,
                cursor: searching ? "wait" : "pointer",
                fontFamily: ss.fontUI,
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              {searching && (
                <svg
                  fill="none"
                  height="11"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  style={{ animation: "ss-spin .8s linear infinite" }}
                  viewBox="0 0 24 24"
                  width="11"
                >
                  <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                  <polyline points="21 3 21 9 15 9" />
                </svg>
              )}
              Search AD
            </button>
          </div>
          <div
            style={{
              fontSize: 10,
              color: ss.textMuted,
              marginTop: 4,
              fontFamily: ss.fontMono,
            }}
          >
            PS: Get-ADUser -Filter "Name -like '*{adSearch || "query"}*'"
            -Properties * | Select
            SamAccountName,DisplayName,Department,Enabled,LockedOut
          </div>
        </div>
      </div>

      {/* Filter/search */}
      <div
        style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}
      >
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
            placeholder="Filter table…"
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
        </div>
      </div>

      {/* Users table */}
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
                "Account",
                "Display Name",
                "Department",
                "Status",
                "Last Logon",
                "Actions",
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
            {filtered.map((user) => {
              const acts = actionMap[user.samAccount] ?? {};
              return (
                <Fragment key={user.samAccount}>
                  <tr
                    onClick={() =>
                      setExpanded(
                        expanded === user.samAccount ? null : user.samAccount
                      )
                    }
                    style={{ cursor: "pointer" }}
                  >
                    <td
                      style={{
                        width: 28,
                        padding: "7px 6px 7px 10px",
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
                            expanded === user.samAccount
                              ? "rotate(90deg)"
                              : "rotate(0)",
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
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 12,
                          color: ss.textPrimary,
                        }}
                      >
                        {user.samAccount}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span style={{ fontSize: 11, color: ss.textSecondary }}>
                        {user.displayName}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span style={{ fontSize: 11, color: ss.textMuted }}>
                        {user.department}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <div>
                        {!user.enabled && (
                          <StatusChip
                            bg={ss.bgRaised}
                            color={ss.textMuted}
                            label="DISABLED"
                          />
                        )}
                        {user.locked && (
                          <StatusChip
                            bg={ss.badgeErrBg}
                            color={ss.badgeErr}
                            label="LOCKED"
                          />
                        )}
                        {user.passwordExpired && (
                          <StatusChip
                            bg={ss.badgeWarnBg}
                            color={ss.badgeWarn}
                            label="PWD EXP"
                          />
                        )}
                        {user.enabled &&
                          !user.locked &&
                          !user.passwordExpired && (
                            <StatusChip
                              bg={ss.badgeOkBg}
                              color={ss.badgeOk}
                              label="ACTIVE"
                            />
                          )}
                      </div>
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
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
                        {user.lastLogon}
                      </span>
                    </td>
                    <td
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <div
                        style={{ display: "flex", gap: 4, flexWrap: "wrap" }}
                      >
                        {user.locked && (
                          <ActionBtn
                            label="Unlock"
                            onClick={() =>
                              runAction(
                                user,
                                "unlock",
                                `Unlock-ADAccount -Identity "${user.samAccount}"`
                              )
                            }
                            status={acts["unlock"] ?? "idle"}
                            variant="success"
                          />
                        )}
                        {!user.enabled && (
                          <ActionBtn
                            label="Enable"
                            onClick={() =>
                              runAction(
                                user,
                                "enable",
                                `Enable-ADAccount -Identity "${user.samAccount}"`
                              )
                            }
                            status={acts["enable"] ?? "idle"}
                            variant="success"
                          />
                        )}
                        {user.enabled && (
                          <ActionBtn
                            label="Disable"
                            onClick={() =>
                              runAction(
                                user,
                                "disable",
                                `Disable-ADAccount -Identity "${user.samAccount}"`
                              )
                            }
                            status={acts["disable"] ?? "idle"}
                            variant="danger"
                          />
                        )}
                        <ActionBtn
                          label="Reset PWD"
                          onClick={() =>
                            runAction(
                              user,
                              "resetpwd",
                              `Set-ADAccountPassword -Identity "${user.samAccount}" -Reset -NewPassword (ConvertTo-SecureString "TempPass123!" -AsPlainText -Force)`
                            )
                          }
                          status={acts["resetpwd"] ?? "idle"}
                          variant="warning"
                        />
                        <ActionBtn
                          label="Properties"
                          onClick={() =>
                            runAction(
                              user,
                              "props",
                              `Get-ADUser -Identity "${user.samAccount}" -Properties * | Format-List`
                            )
                          }
                          status={acts["props"] ?? "idle"}
                          variant="default"
                        />
                      </div>
                    </td>
                  </tr>
                  {expanded === user.samAccount && (
                    <tr key={`${user.samAccount}-exp`}>
                      <td />
                      <td
                        colSpan={6}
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
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: 10,
                          }}
                        >
                          <div>
                            <div
                              style={{
                                fontSize: 10,
                                color: ss.textMuted,
                                marginBottom: 4,
                                textTransform: "uppercase",
                                letterSpacing: ".06em",
                              }}
                            >
                              Account Details
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: ss.textSecondary,
                                marginBottom: 2,
                              }}
                            >
                              <span style={{ color: ss.textMuted }}>
                                Email:{" "}
                              </span>
                              {user.email}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: ss.textSecondary,
                                marginBottom: 2,
                              }}
                            >
                              <span style={{ color: ss.textMuted }}>
                                Title:{" "}
                              </span>
                              {user.title}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: ss.textSecondary,
                                marginBottom: 2,
                              }}
                            >
                              <span style={{ color: ss.textMuted }}>
                                Groups:{" "}
                              </span>
                              {user.groups.join(", ")}
                            </div>
                            <div
                              style={{ fontSize: 11, color: ss.textSecondary }}
                            >
                              <span style={{ color: ss.textMuted }}>OU: </span>
                              <span
                                style={{
                                  fontFamily: ss.fontMono,
                                  fontSize: 10,
                                }}
                              >
                                {user.ou}
                              </span>
                            </div>
                          </div>
                          <div
                            style={{
                              background: "#090c10",
                              border: "1px solid #1f2937",
                              borderRadius: 5,
                              padding: "7px 10px",
                              fontFamily: ss.fontMono,
                              fontSize: 9.5,
                            }}
                          >
                            <span style={{ color: ss.accentBlue }}>
                              PS&gt;{" "}
                            </span>
                            <span style={{ color: ss.badgeOk }}>
                              Get-ADUser -Identity "{user.samAccount}"
                              -Properties * | Format-List
                              SamAccountName,DisplayName,Enabled,LockedOut,PasswordExpired,MemberOf
                            </span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
