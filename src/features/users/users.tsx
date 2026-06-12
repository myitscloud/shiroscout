import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  disableLocalUser,
  enableLocalUser,
  getLocalUsers,
  resetLocalUserPassword,
  runPs,
} from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
type UserStatus = "Active" | "Locked" | "Disabled" | "PasswordExpired";
type ActionState = "idle" | "running" | "done" | "error";

interface LocalUser {
  description: string;
  fullName: string;
  groups: string[];
  isAdmin: boolean;
  lastLogon: string;
  passwordAge: number; // days
  passwordLocked: boolean;
  status: UserStatus;
  username: string;
}

type ActionMap = Record<string, Record<string, ActionState>>;

// ─── Shared components ────────────────────────────────────────
function StatusBadge({ status }: { status: UserStatus }) {
  const map: Record<UserStatus, { bg: string; color: string }> = {
    Active: { bg: ss.badgeOkBg, color: ss.badgeOk },
    Locked: { bg: ss.badgeErrBg, color: ss.badgeErr },
    Disabled: { bg: ss.bgRaised, color: ss.textMuted },
    PasswordExpired: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
  };
  const { bg, color } = map[status];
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
        style={{ width: 5, height: 5, borderRadius: "50%", background: color }}
      />
      {status}
    </span>
  );
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: action button with multiple status/variant/hover states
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

  const btnBg = disabled
    ? "transparent"
    : isRunning
      ? ss.bgActive
      : isDone
        ? ss.badgeOkBg
        : isError
          ? ss.badgeErrBg
          : hov
            ? hc.bg
            : ss.bgRaised;

  const btnBorder = disabled
    ? ss.border
    : isRunning
      ? ss.accentBlueBorder
      : isDone
        ? "rgba(63,185,80,.35)"
        : isError
          ? "rgba(248,81,73,.35)"
          : hov
            ? hc.border
            : ss.border;

  const btnColor = disabled
    ? ss.textMuted
    : isRunning
      ? ss.accentBlue
      : isDone
        ? ss.badgeOk
        : isError
          ? ss.badgeErr
          : hov
            ? hc.color
            : ss.textSecondary;

  return (
    <button
      disabled={disabled || isRunning}
      onClick={onClick}
      onMouseEnter={() => !disabled && setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        padding: "4px 10px",
        height: 26,
        background: btnBg,
        border: `1px solid ${btnBorder}`,
        borderRadius: 5,
        fontSize: 10,
        cursor: disabled || isRunning ? "not-allowed" : "pointer",
        color: btnColor,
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

// ─── User row ─────────────────────────────────────────────────
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: user row with expand/collapse, multiple action states, and status display
function UserRow({
  user,
  actions,
  onAction,
  onExpand,
  expanded,
}: {
  user: LocalUser;
  actions: Record<string, ActionState>;
  onAction: (
    user: LocalUser,
    action: string,
    cmd: string,
    extra?: { password?: string; mustChange?: boolean }
  ) => void;
  onExpand: () => void;
  expanded: boolean;
}) {
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdValue, setPwdValue] = useState("");
  const [pwdShow, setPwdShow] = useState(false);
  const [mustChange, setMustChange] = useState(true);

  // Reset password form when row collapses
  const prevExpanded = useRef(expanded);
  useEffect(() => {
    if (prevExpanded.current && !expanded) {
      setPwdOpen(false);
      setPwdValue("");
      setPwdShow(false);
    }
    prevExpanded.current = expanded;
  }, [expanded]);

  const pwdColor =
    user.passwordAge > 90
      ? ss.badgeErr
      : user.passwordAge > 60
        ? ss.badgeWarn
        : ss.badgeOk;

  function handleResetPwd() {
    if (!pwdValue.trim()) {
      return;
    }
    onAction(user, "resetpwd", "", { password: pwdValue, mustChange });
    setPwdOpen(false);
    setPwdValue("");
  }

  return (
    <>
      <tr onClick={onExpand} style={{ cursor: "pointer" }}>
        {/* Expand */}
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
              transform: expanded ? "rotate(90deg)" : "rotate(0)",
              transition: "transform .15s",
            }}
            viewBox="0 0 24 24"
            width="10"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </td>

        {/* Avatar + name */}
        <td
          style={{
            padding: "7px 10px",
            borderBottom: `1px solid ${ss.borderSubtle}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                background: user.isAdmin ? ss.accentBlueBg : ss.bgRaised,
                border: `1px solid ${user.isAdmin ? ss.accentBlueBorder : ss.border}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 11,
                fontWeight: 600,
                flexShrink: 0,
                color: user.isAdmin ? ss.accentBlue : ss.textSecondary,
              }}
            >
              {user.fullName
                .split(" ")
                .map((n) => n[0])
                .join("")
                .substring(0, 2)
                .toUpperCase()}
            </div>
            <div>
              <div
                style={{
                  fontFamily: ss.fontMono,
                  fontSize: 12,
                  color: ss.textPrimary,
                }}
              >
                {user.username}
                {user.isAdmin && (
                  <span
                    style={{
                      marginLeft: 6,
                      fontSize: 9,
                      padding: "1px 5px",
                      borderRadius: 8,
                      background: ss.accentBlueBg,
                      color: ss.accentBlue,
                      fontWeight: 600,
                    }}
                  >
                    ADMIN
                  </span>
                )}
              </div>
              <div style={{ fontSize: 10, color: ss.textMuted }}>
                {user.fullName}
              </div>
            </div>
          </div>
        </td>

        {/* Status */}
        <td
          style={{
            padding: "7px 10px",
            borderBottom: `1px solid ${ss.borderSubtle}`,
          }}
        >
          <StatusBadge status={user.status} />
        </td>

        {/* Last logon */}
        <td
          style={{
            padding: "7px 10px",
            borderBottom: `1px solid ${ss.borderSubtle}`,
          }}
        >
          <span
            style={{
              fontFamily: ss.fontMono,
              fontSize: 11,
              color: ss.textSecondary,
            }}
          >
            {user.lastLogon}
          </span>
        </td>

        {/* Password age */}
        <td
          style={{
            padding: "7px 10px",
            borderBottom: `1px solid ${ss.borderSubtle}`,
          }}
        >
          <span
            style={{ fontFamily: ss.fontMono, fontSize: 11, color: pwdColor }}
          >
            {user.passwordAge}d
          </span>
        </td>

        {/* Actions */}
        <td
          onClick={(e) => e.stopPropagation()}
          style={{
            padding: "7px 10px",
            borderBottom: `1px solid ${ss.borderSubtle}`,
          }}
        >
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {user.status === "Locked" && (
              <ActionBtn
                label="Unlock"
                onClick={() =>
                  onAction(
                    user,
                    "unlock",
                    `Unlock-LocalUser -Name "${user.username}"`
                  )
                }
                status={actions.unlock ?? "idle"}
                variant="success"
              />
            )}
            {user.status === "Disabled" && (
              <ActionBtn
                label="Enable"
                onClick={() =>
                  onAction(
                    user,
                    "enable",
                    `Enable-LocalUser -Name "${user.username}"`
                  )
                }
                status={actions.enable ?? "idle"}
                variant="success"
              />
            )}
            {user.status === "Active" && (
              <ActionBtn
                disabled={user.username === "administrator"}
                label="Disable"
                onClick={() =>
                  onAction(
                    user,
                    "disable",
                    `Disable-LocalUser -Name "${user.username}"`
                  )
                }
                status={actions.disable ?? "idle"}
                variant="danger"
              />
            )}
            <ActionBtn
              label={pwdOpen ? "Cancel" : "Reset PWD"}
              onClick={() => {
                setPwdOpen((p) => !p);
                setPwdValue("");
                setPwdShow(false);
              }}
              status={pwdOpen ? "idle" : (actions.resetpwd ?? "idle")}
              variant={pwdOpen ? "default" : "warning"}
            />
            <ActionBtn
              label="Properties"
              onClick={() =>
                onAction(
                  user,
                  "props",
                  `Get-LocalUser -Name "${user.username}" | Format-List`
                )
              }
              status={actions.props ?? "idle"}
              variant="default"
            />
          </div>
        </td>
      </tr>

      {/* Password reset form */}
      {pwdOpen && (
        <tr>
          <td />
          <td
            colSpan={5}
            onClick={(e) => e.stopPropagation()}
            style={{ padding: "0 10px 6px", background: ss.bgRaised }}
          >
            <div
              style={{
                background: ss.bgBase,
                border: `1px solid ${ss.accentBlueBorder}`,
                borderRadius: 6,
                padding: "10px 12px",
                display: "flex",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: ss.accentBlue,
                  whiteSpace: "nowrap",
                }}
              >
                Reset password — {user.username}
              </span>

              {/* Password input with show/hide toggle */}
              <div
                style={{
                  position: "relative",
                  flex: "1 1 180px",
                  maxWidth: 240,
                }}
              >
                <input
                  autoFocus
                  onChange={(e) => setPwdValue(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleResetPwd()}
                  placeholder="New password…"
                  style={{
                    width: "100%",
                    background: ss.bgRaised,
                    border: `1px solid ${ss.border}`,
                    borderRadius: 5,
                    padding: "5px 30px 5px 10px",
                    fontSize: 11,
                    color: ss.textPrimary,
                    fontFamily: ss.fontMono,
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                  type={pwdShow ? "text" : "password"}
                  value={pwdValue}
                />
                <button
                  onClick={() => setPwdShow((p) => !p)}
                  style={{
                    position: "absolute",
                    right: 6,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    padding: 2,
                    color: ss.textMuted,
                    lineHeight: 0,
                  }}
                >
                  {pwdShow ? (
                    <svg
                      fill="none"
                      height="12"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="12"
                    >
                      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
                      <line x1="1" x2="23" y1="1" y2="23" />
                    </svg>
                  ) : (
                    <svg
                      fill="none"
                      height="12"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="12"
                    >
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>

              {/* Must change at next logon */}
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 11,
                  color: ss.textSecondary,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <input
                  checked={mustChange}
                  onChange={(e) => setMustChange(e.target.checked)}
                  style={{ cursor: "pointer", accentColor: ss.accentBlue }}
                  type="checkbox"
                />
                Must change at next logon
              </label>

              <ActionBtn
                disabled={!pwdValue.trim()}
                label="Apply Reset"
                onClick={handleResetPwd}
                status={actions.resetpwd ?? "idle"}
                variant="warning"
              />
            </div>
          </td>
        </tr>
      )}

      {/* Expanded details */}
      {expanded && (
        <tr>
          <td />
          <td
            colSpan={5}
            style={{ padding: "0 10px 10px", background: ss.bgRaised }}
          >
            <div
              style={{
                background: ss.bgBase,
                border: `1px solid ${ss.border}`,
                borderRadius: 6,
                padding: "10px 12px",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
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
                  <span style={{ color: ss.textMuted }}>Groups: </span>
                  {user.groups.join(", ")}
                </div>
                <div style={{ fontSize: 11, color: ss.textSecondary }}>
                  <span style={{ color: ss.textMuted }}>Description: </span>
                  {user.description}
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
                <span style={{ color: ss.accentBlue }}>PS&gt; </span>
                <span style={{ color: ss.badgeOk }}>
                  Get-LocalUser -Name "{user.username}" | Format-List *
                </span>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ─── Action dispatcher (outside component to keep runAction simple) ──────────
async function dispatchUserAction(
  username: string,
  action: string,
  cmd: string,
  extra?: { password?: string; mustChange?: boolean }
): Promise<void> {
  switch (action) {
    case "enable":
      try {
        await enableLocalUser(username);
      } catch {
        const r = await runPs(
          `Enable-LocalUser -Name "${username}" -ErrorAction Stop`
        );
        if (!r.success) {
          throw new Error(r.stderr?.split("\n")[0] || "Failed");
        }
      }
      break;
    case "disable":
      try {
        await disableLocalUser(username);
      } catch {
        const r = await runPs(
          `Disable-LocalUser -Name "${username}" -ErrorAction Stop`
        );
        if (!r.success) {
          throw new Error(r.stderr?.split("\n")[0] || "Failed");
        }
      }
      break;
    case "resetpwd": {
      const pwd = extra?.password ?? "";
      const mc = extra?.mustChange ?? true;
      if (!pwd) {
        throw new Error("Password must not be empty");
      }
      try {
        await resetLocalUserPassword(username, pwd, mc);
      } catch {
        const safePwd = pwd.replace(/'/g, "''");
        const safeUser = username.replace(/'/g, "''");
        const fallback = `$p = ConvertTo-SecureString '${safePwd}' -AsPlainText -Force; Set-LocalUser -Name '${safeUser}' -Password $p -ErrorAction Stop${mc ? `; net user "${safeUser}" /logonpasswordchg:yes` : ""}`;
        const r = await runPs(fallback);
        if (!r.success) {
          throw new Error(r.stderr?.split("\n")[0] || "Failed");
        }
      }
      break;
    }
    default: {
      const r = await runPs(cmd);
      if (!r.success) {
        throw new Error(r.stderr?.split("\n")[0] || "Failed");
      }
    }
  }
}

// ─── Main Users page ──────────────────────────────────────────
export default function Users() {
  const { addLog } = useEnvironment();
  const [users, setUsers] = useState<LocalUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionMap, setActionMap] = useState<ActionMap>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newUser, setNewUser] = useState({
    username: "",
    fullName: "",
    password: "",
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      // Try the dedicated Tauri command first; fall back to raw PS if the
      // command is not yet registered (while Rust side is being wired up).
      let mapped: LocalUser[];
      try {
        const records = await getLocalUsers();
        const fmtLogon = (d: string | null) => {
          if (!d) {
            return "Never";
          }
          const diff = Date.now() - new Date(d).getTime();
          if (diff < 86_400_000) {
            return `Today ${new Date(d).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" })}`;
          }
          if (diff < 172_800_000) {
            return "Yesterday";
          }
          return new Date(d).toLocaleDateString("en-US", {
            month: "2-digit",
            day: "2-digit",
          });
        };
        mapped = records.map((rec) => ({
          username: rec.username,
          fullName: rec.full_name || rec.username,
          status: rec.password_locked
            ? ("Locked" as const)
            : rec.enabled
              ? ("Active" as const)
              : ("Disabled" as const),
          lastLogon: fmtLogon(rec.last_logon),
          passwordAge: rec.password_age,
          isAdmin: rec.is_admin,
          groups: rec.groups,
          description: rec.description,
          passwordLocked: rec.password_locked,
        }));
      } catch {
        // Fallback: raw PowerShell until Rust command is registered
        const ps =
          "Get-LocalUser | Select-Object Name,FullName,Enabled,PasswordLocked,LastLogon,PasswordLastSet,Description | ConvertTo-Json -Compress";
        const r = await runPs(ps, undefined, 15);
        if (!(r.success && r.stdout)) {
          addLog(
            "log-err",
            "[USR] Failed to load local users: command returned no output"
          );
          setLoading(false);
          return;
        }
        const raw = JSON.parse(r.stdout.trim());
        const arr: Array<{
          Name: string;
          FullName: string | null;
          Enabled: boolean;
          PasswordLocked: boolean | null;
          LastLogon: string | null;
          PasswordLastSet: string | null;
          Description: string | null;
        }> = Array.isArray(raw) ? raw : [raw];
        const adminPs = await runPs(
          `Get-LocalGroupMember -Group "Administrators" | Select-Object -ExpandProperty Name | ConvertTo-Json -Compress`,
          undefined,
          10
        ).catch(() => ({ stdout: "[]", success: true, stderr: undefined }));
        const adminNames: string[] = (() => {
          try {
            const a = JSON.parse(adminPs.stdout);
            return Array.isArray(a)
              ? a.map((n: string) => n.split("\\").pop() ?? n)
              : [];
          } catch {
            return [];
          }
        })();
        const daysSince = (d: string | null) =>
          d ? Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000) : 0;
        const fmtLogon2 = (d: string | null) => {
          if (!d) {
            return "Never";
          }
          const diff = Date.now() - new Date(d).getTime();
          if (diff < 86_400_000) {
            return `Today ${new Date(d).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" })}`;
          }
          if (diff < 172_800_000) {
            return "Yesterday";
          }
          return new Date(d).toLocaleDateString("en-US", {
            month: "2-digit",
            day: "2-digit",
          });
        };
        mapped = arr.map((u) => ({
          username: u.Name,
          fullName: u.FullName || u.Name,
          status: u.PasswordLocked
            ? ("Locked" as const)
            : u.Enabled
              ? ("Active" as const)
              : ("Disabled" as const),
          lastLogon: fmtLogon2(u.LastLogon),
          passwordAge: daysSince(u.PasswordLastSet),
          isAdmin: adminNames.includes(u.Name),
          groups: adminNames.includes(u.Name) ? ["Administrators"] : ["Users"],
          description: u.Description || "",
          passwordLocked: u.PasswordLocked ?? false,
        }));
      }
      setUsers(mapped);
      addLog("log-ok", `[USR] Loaded ${mapped.length} local user(s)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      addLog("log-err", `[USR] Failed to load local users: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return q
      ? users.filter(
          (u) =>
            u.username.toLowerCase().includes(q) ||
            u.fullName.toLowerCase().includes(q)
        )
      : users;
  }, [users, search]);

  const setAction = useCallback(
    (username: string, action: string, state: ActionState) => {
      setActionMap((prev) => ({
        ...prev,
        [username]: { ...(prev[username] ?? {}), [action]: state },
      }));
    },
    []
  );

  const runAction = useCallback(
    async (
      user: LocalUser,
      action: string,
      cmd: string,
      extra?: { password?: string; mustChange?: boolean }
    ) => {
      setAction(user.username, action, "running");
      addLog("log-info", `[USR] ${action.toUpperCase()} ${user.username}`);
      try {
        await dispatchUserAction(user.username, action, cmd, extra);

        setUsers((prev) =>
          prev.map((u) => {
            if (u.username !== user.username) {
              return u;
            }
            if (action === "unlock" || action === "enable") {
              return { ...u, status: "Active" as const, passwordLocked: false };
            }
            if (action === "disable") {
              return { ...u, status: "Disabled" as const };
            }
            return u;
          })
        );

        setAction(user.username, action, "done");
        addLog("log-ok", `[OK] ${user.username} — ${action} completed`);
        setTimeout(() => setAction(user.username, action, "idle"), 3000);
      } catch (err) {
        setAction(user.username, action, "error");
        addLog(
          "log-err",
          `[ERR] ${user.username} ${action} failed: ${err instanceof Error ? err.message : String(err)}`
        );
        setTimeout(() => setAction(user.username, action, "idle"), 5000);
      }
    },
    [addLog, setAction]
  );

  async function handleAddUser() {
    if (!(newUser.username.trim() && newUser.password.trim())) {
      return;
    }
    addLog("log-info", `[USR] Creating new local user: ${newUser.username}`);
    const cmd = `$p = ConvertTo-SecureString '${newUser.password.replace(/'/g, "''")}' -AsPlainText -Force; New-LocalUser -Name '${newUser.username.replace(/'/g, "''")}' -FullName '${(newUser.fullName || newUser.username).replace(/'/g, "''")}' -Password $p -Description 'Created via ShiroScout' -ErrorAction Stop; Add-LocalGroupMember -Group 'Users' -Member '${newUser.username.replace(/'/g, "''")}' -ErrorAction SilentlyContinue`;
    try {
      const result = await runPs(cmd);
      if (!result.success) {
        throw new Error(result.stderr?.split("\n")[0] || "Create failed");
      }
      setUsers((prev) => [
        ...prev,
        {
          username: newUser.username,
          fullName: newUser.fullName || newUser.username,
          status: "Active",
          lastLogon: "Never",
          passwordAge: 0,
          isAdmin: false,
          groups: ["Users"],
          description: "Created via ShiroScout",
          passwordLocked: false,
        },
      ]);
      addLog("log-ok", `[OK] User ${newUser.username} created successfully`);
      setNewUser({ username: "", fullName: "", password: "" });
      setShowAdd(false);
    } catch (err) {
      addLog(
        "log-err",
        `[ERR] Create user failed: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  const activeCount = users.filter((u) => u.status === "Active").length;
  const lockedCount = users.filter((u) => u.status === "Locked").length;
  const disabledCount = users.filter((u) => u.status === "Disabled").length;
  const adminCount = users.filter((u) => u.isAdmin).length;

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
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
            </svg>
            Local Users
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Manage local user accounts — click a row to expand details
          </div>
        </div>
        <button
          onClick={() => setShowAdd((p) => !p)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "6px 12px",
            borderRadius: 6,
            background: showAdd ? ss.accentBlueBg : ss.bgRaised,
            border: `1px solid ${showAdd ? ss.accentBlueBorder : ss.border}`,
            color: showAdd ? ss.accentBlue : ss.textSecondary,
            fontSize: 11,
            cursor: "pointer",
            fontFamily: ss.fontUI,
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
            <line x1="12" x2="12" y1="5" y2="19" />
            <line x1="5" x2="19" y1="12" y2="12" />
          </svg>
          {showAdd ? "Cancel" : "Add User"}
        </button>
      </div>

      {error && (
        <div style={{ padding: "10px 14px", background: ss.badgeErrBg, border: "1px solid rgba(248,81,73,.3)", borderRadius: 6, fontSize: 11, color: ss.badgeErr, fontFamily: ss.fontMono, marginBottom: 12 }}>
          <strong>Error loading users:</strong> {error}
          <button onClick={loadUsers} style={{ marginLeft: 12, padding: "2px 8px", borderRadius: 4, background: ss.bgRaised, border: `1px solid ${ss.border}`, color: ss.textSecondary, cursor: "pointer", fontSize: 10 }}>Retry</button>
        </div>
      )}

      {/* Stats */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        {[
          {
            label: "Active",
            count: activeCount,
            color: ss.badgeOk,
            bg: ss.badgeOkBg,
          },
          {
            label: "Locked",
            count: lockedCount,
            color: ss.badgeErr,
            bg: ss.badgeErrBg,
          },
          {
            label: "Disabled",
            count: disabledCount,
            color: ss.textMuted,
            bg: ss.bgRaised,
          },
          {
            label: "Admins",
            count: adminCount,
            color: ss.accentBlue,
            bg: ss.accentBlueBg,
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

      {/* Add user form */}
      {showAdd && (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.accentBlueBorder}`,
            borderRadius: 8,
            padding: 14,
            marginBottom: 14,
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: ss.accentBlue,
              marginBottom: 10,
            }}
          >
            Create New Local User
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr auto",
              gap: 10,
              alignItems: "end",
            }}
          >
            {[
              { label: "Username *", key: "username", ph: "e.g. jsmith" },
              { label: "Full Name", key: "fullName", ph: "e.g. John Smith" },
              { label: "Password *", key: "password", ph: "Temp password" },
            ].map(({ label, key, ph }) => (
              <div key={key}>
                <div
                  style={{ fontSize: 10, color: ss.textMuted, marginBottom: 4 }}
                >
                  {label}
                </div>
                <input
                  onChange={(e) =>
                    setNewUser((p) => ({ ...p, [key]: e.target.value }))
                  }
                  placeholder={ph}
                  style={{
                    width: "100%",
                    background: ss.bgRaised,
                    border: `1px solid ${ss.border}`,
                    borderRadius: 5,
                    padding: "6px 10px",
                    fontSize: 11,
                    color: ss.textPrimary,
                    fontFamily: ss.fontUI,
                    outline: "none",
                  }}
                  type={key === "password" ? "password" : "text"}
                  value={newUser[key as keyof typeof newUser]}
                />
              </div>
            ))}
            <button
              onClick={handleAddUser}
              style={{
                padding: "6px 14px",
                borderRadius: 5,
                background: ss.accentBlueBg,
                border: `1px solid ${ss.accentBlueBorder}`,
                color: ss.accentBlue,
                fontSize: 11,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
            >
              Create
            </button>
          </div>
        </div>
      )}

      {/* Search + table */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 8,
        }}
      >
        {/* Loading indicator */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            minHeight: 20,
          }}
        >
          {loading && (
            <>
              <svg
                fill="none"
                height="12"
                stroke={ss.accentBlue}
                strokeWidth="2.5"
                style={{
                  animation: "ss-spin .8s linear infinite",
                  flexShrink: 0,
                }}
                viewBox="0 0 24 24"
                width="12"
              >
                <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                <polyline points="21 3 21 9 15 9" />
              </svg>
              <span
                style={{
                  fontSize: 10,
                  color: ss.textMuted,
                  fontFamily: ss.fontUI,
                }}
              >
                Loading users…
              </span>
            </>
          )}
          {!loading && users.length === 0 && (
            <span
              style={{
                fontSize: 10,
                color: ss.badgeWarn,
                fontFamily: ss.fontUI,
              }}
            >
              No users loaded — check activity log for errors
            </span>
          )}
        </div>
      </div>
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
            placeholder="Search users…"
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontUI,
              fontSize: 11,
              color: ss.textPrimary,
              width: 140,
            }}
            value={search}
          />
        </div>
      </div>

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
              {["User", "Status", "Last Logon", "PWD Age", "Actions"].map(
                (h) => (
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
                )
              )}
            </tr>
          </thead>
          <tbody>
            {filtered.map((user) => (
              <UserRow
                actions={actionMap[user.username] ?? {}}
                expanded={expanded === user.username}
                key={user.username}
                onAction={runAction}
                onExpand={() =>
                  setExpanded(expanded === user.username ? null : user.username)
                }
                user={user}
              />
            ))}
          </tbody>
        </table>
      </div>

    </div>
  );
}


