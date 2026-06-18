import { Fragment } from "react";
import { ss } from "@/features/shell/theme";
import type { SecurityEvent, AccessState } from "../security-logs-types";
import { CategoryBadge } from "./CategoryBadge";
import { OutcomeBadge } from "./OutcomeBadge";

interface SecurityLogTableProps {
  events: SecurityEvent[];
  accessState: AccessState;
  expanded: number | null;
  sortBy: string;
  toggleSort: (field: string) => void;
  indicator: (field: string) => string;
  onExpand: (id: number | null) => void;
}

export function SecurityLogTable({
  events,
  accessState,
  expanded,
  sortBy,
  toggleSort,
  indicator,
  onExpand,
}: SecurityLogTableProps) {
  const columns: [string, string][] = [
    ["Time", "time"],
    ["Event ID", "eventId"],
    ["Category", "category"],
    ["Outcome", "outcome"],
    ["Account", "account"],
    ["Source IP", "ip"],
    ["Details", "details"],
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
                key={field}
                onClick={() => toggleSort(field)}
                style={{
                  padding: "7px 10px",
                  textAlign: "left",
                  fontSize: 10,
                  fontWeight: 600,
                  color: sortBy === field ? ss.accentBlue : ss.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: ".06em",
                  borderBottom: `1px solid ${ss.border}`,
                  cursor: "pointer",
                  userSelect: "none",
                  whiteSpace: "nowrap",
                }}
              >
                {label}
                {indicator(field)}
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
          ) : events.length === 0 ? (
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
                No security events found.
              </td>
            </tr>
          ) : null}
          {accessState === "ok" &&
            events.map((evt) => (
              <Fragment key={evt.id}>
                <tr
                  onClick={() =>
                    onExpand(expanded === evt.id ? null : evt.id)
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
  );
}