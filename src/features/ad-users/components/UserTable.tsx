import { Fragment } from "react";
import { ss } from "@/features/shell/theme";
import type { ADUser, ActionState } from "../ad-users-types";
import { StatusChip } from "./StatusChip";
import { ActionBtn } from "./ActionBtn";

interface UserTableProps {
  users: ADUser[];
  actionMap: Record<string, Record<string, ActionState>>;
  expanded: string | null;
  sortBy: string;
  toggleSort: (field: string) => void;
  indicator: (field: string) => string;
  onExpand: (sam: string | null) => void;
  onRunAction: (user: ADUser, action: string) => void;
}

export function UserTable({
  users,
  actionMap,
  expanded,
  sortBy,
  toggleSort,
  indicator,
  onExpand,
  onRunAction,
}: UserTableProps) {
  const columns: [string, string][] = [
    ["Account", "samAccount"],
    ["Display Name", "displayName"],
    ["Department", "department"],
    ["Status", "enabled"],
    ["Last Logon", "lastLogon"],
    ["Actions", ""],
  ];

  return (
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
            {columns.map(([label, field]) => (
              <th
                key={field || label}
                onClick={field ? () => toggleSort(field) : undefined}
                style={{
                  padding: "7px 10px",
                  textAlign: "left",
                  fontSize: 10,
                  fontWeight: 600,
                  color:
                    field && sortBy === field ? ss.accentBlue : ss.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: ".06em",
                  borderBottom: `1px solid ${ss.border}`,
                  cursor: field ? "pointer" : "default",
                  userSelect: field ? "none" : undefined,
                }}
              >
                {label}
                {field ? indicator(field) : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const acts = actionMap[user.samAccount] ?? {};
            return (
              <Fragment key={user.samAccount}>
                <tr
                  onClick={() =>
                    onExpand(
                      expanded === user.samAccount ? null : user.samAccount,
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
                          onClick={() => onRunAction(user, "unlock")}
                          status={acts.unlock ?? "idle"}
                          variant="success"
                        />
                      )}
                      {!user.enabled && (
                        <ActionBtn
                          label="Enable"
                          onClick={() => onRunAction(user, "enable")}
                          status={acts.enable ?? "idle"}
                          variant="success"
                        />
                      )}
                      {user.enabled && (
                        <ActionBtn
                          label="Disable"
                          onClick={() => onRunAction(user, "disable")}
                          status={acts.disable ?? "idle"}
                          variant="danger"
                        />
                      )}
                      <ActionBtn
                        label="Reset PWD"
                        onClick={() => onRunAction(user, "resetpwd")}
                        status={acts.resetpwd ?? "idle"}
                        variant="warning"
                      />
                      <ActionBtn
                        label="Properties"
                        onClick={() => onRunAction(user, "props")}
                        status={acts.props ?? "idle"}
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
  );
}