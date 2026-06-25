import React, { useState } from "react";
import { ss } from "@/features/shell/theme";
import type { LogEntry } from "../log-types";

// ─── LogTable Component ───────────────────────────────────────
interface LogTableProps {
  entries: LogEntry[];
  icon: React.ReactNode;
  loading: boolean;
  onRefresh: () => void;
  parseError?: string | null;
  title: string;
}

export function LogTable({
  entries,
  title,
  icon,
  loading,
  parseError,
  onRefresh,
}: LogTableProps) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);

  const filtered =
    search.trim() === ""
      ? entries
      : entries.filter(
          (e) =>
            e.message.toLowerCase().includes(search.toLowerCase()) ||
            e.source.toLowerCase().includes(search.toLowerCase()) ||
            String(e.eventId).includes(search)
        );

  const errCount = entries.filter((e) => e.level === "Error").length;
  const warnCount = entries.filter((e) => e.level === "Warning").length;

  const levelMap = {
    Error: { bg: ss.badgeErrBg, color: ss.badgeErr, label: "✖ ERR" },
    Warning: { bg: ss.badgeWarnBg, color: ss.badgeWarn, label: "⚡ WARN" },
    Information: { bg: ss.badgeInfoBg, color: ss.badgeInfo, label: "ℹ INFO" },
  };

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>
        {"@keyframes ss-log-spin { to { transform: rotate(360deg) } }"}
      </style>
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
          {icon} {title}
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Click a row to expand the full message
        </div>
      </div>

      {/* Stats + controls */}
      <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        {[
          {
            label: "Errors",
            count: errCount,
            color: ss.badgeErr,
            bg: ss.badgeErrBg,
          },
          {
            label: "Warnings",
            count: warnCount,
            color: ss.badgeWarn,
            bg: ss.badgeWarnBg,
          },
          {
            label: "Total",
            count: entries.length,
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
              padding: "7px 12px",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <div
              style={{
                width: 6,
                height: 6,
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
                fontSize: 12,
                fontWeight: 600,
                color,
                background: bg,
                padding: "0 6px",
                borderRadius: 10,
              }}
            >
              {count}
            </span>
          </div>
        ))}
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
            height: 30,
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
            placeholder="Filter…"
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontUI,
              fontSize: 11,
              color: ss.textPrimary,
              width: 120,
            }}
            value={search}
          />
        </div>
        {/* Refresh */}
        <button
          disabled={loading}
          onClick={onRefresh}
          style={{
            padding: "0 12px",
            height: 30,
            borderRadius: 6,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            color: ss.textSecondary,
            fontSize: 11,
            cursor: loading ? "wait" : "pointer",
            fontFamily: ss.fontUI,
            display: "flex",
            alignItems: "center",
            gap: 5,
          }}
          type="button"
        >
          <svg
            fill="none"
            height="11"
            stroke="currentColor"
            strokeWidth="2"
            style={{
              animation: loading ? "ss-log-spin .8s linear infinite" : "none",
            }}
            viewBox="0 0 24 24"
            width="11"
          >
            <title>Refresh</title>
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {/* Parse error banner */}
      {parseError && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 12px",
            marginBottom: 10,
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.25)",
            borderRadius: 5,
            fontSize: 11,
            color: ss.badgeErr,
            fontFamily: ss.fontMono,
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
            <title>Warning</title>
            <circle cx="12" cy="12" r="10" />
            <line x1="15" x2="9" y1="9" y2="15" />
            <line x1="9" x2="15" y1="9" y2="15" />
          </svg>
          {parseError}
        </div>
      )}

      {/* Table */}
      {loading && entries.length === 0 ? (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            padding: "32px 0",
            textAlign: "center",
            color: ss.textMuted,
            fontSize: 12,
          }}
        >
          Loading event log data…
        </div>
      ) : (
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
                {["Time", "Level", "Source", "Event ID", "Message"].map((h) => (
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
                    {entries.length === 0
                      ? "No events loaded — click Refresh"
                      : "No events match the filter"}
                  </td>
                </tr>
              ) : (
                filtered.map((evt, i) => {
                  const lm = levelMap[evt.level];
                  const rowKey = `${evt.eventId}-${evt.source}-${evt.time}`;
                  return (
                    <React.Fragment key={rowKey}>
                      <tr
                        onClick={() => setExpanded(expanded === i ? null : i)}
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
                                expanded === i ? "rotate(90deg)" : "rotate(0)",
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
                              userSelect: "text",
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
                              fontSize: 9,
                              padding: "2px 6px",
                              borderRadius: 10,
                              fontWeight: 600,
                              fontFamily: ss.fontMono,
                              background: lm.bg,
                              color: lm.color,
                            }}
                          >
                            {lm.label}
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
                              fontSize: 11,
                              color: ss.textSecondary,
                              userSelect: "text",
                            }}
                          >
                            {evt.source}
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
                              userSelect: "text",
                            }}
                          >
                            {evt.eventId}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: "6px 10px",
                            borderBottom: `1px solid ${ss.borderSubtle}`,
                            maxWidth: 340,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 11,
                              color: ss.textPrimary,
                              display: "-webkit-box",
                              WebkitLineClamp: 1,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                            }}
                          >
                            {evt.message}
                          </span>
                        </td>
                      </tr>
                      {expanded === i && (
                        <tr key={`${rowKey}-exp`}>
                          <td />
                          <td
                            colSpan={5}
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
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11,
                                  color: ss.textSecondary,
                                  lineHeight: 1.7,
                                  marginBottom: 8,
                                  userSelect: "text",
                                }}
                              >
                                {evt.message}
                              </div>
                              <div
                                style={{
                                  padding: "5px 10px",
                                  background: "#090c10",
                                  borderRadius: 5,
                                  fontFamily: ss.fontMono,
                                  fontSize: 10,
                                }}
                              >
                                <span style={{ color: ss.accentBlue }}>
                                  {"PS>"}{" "}
                                </span>
                                <span style={{ color: ss.badgeOk }}>
                                  Get-WinEvent -LogName{" "}
                                  {(title ?? "").split(" ")[0]} -MaxEvents 5 |
                                  Where-Object Id -eq {evt.eventId} |
                                  Format-List
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
