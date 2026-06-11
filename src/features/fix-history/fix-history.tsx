import { useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

export default function FixHistory() {
  const { logs } = useEnvironment();
  const [filter, setFilter] = useState<
    "All" | "ok" | "warn" | "err" | "info" | "ai"
  >("All");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      const matchFilter = filter === "All" || l.cls === `log-${filter}`;
      const q = search.toLowerCase();
      const matchSearch = !q || l.msg.toLowerCase().includes(q);
      return matchFilter && matchSearch;
    });
  }, [logs, filter, search]);

  const colors: Record<string, string> = {
    "log-ok": ss.ledGreen,
    "log-warn": ss.ledYellow,
    "log-err": ss.ledRed,
    "log-info": ss.accentBlue,
    "log-ai": "#a371f7",
  };

  const counts = {
    ok: logs.filter((l) => l.cls === "log-ok").length,
    warn: logs.filter((l) => l.cls === "log-warn").length,
    err: logs.filter((l) => l.cls === "log-err").length,
    info: logs.filter((l) => l.cls === "log-info").length,
    ai: logs.filter((l) => l.cls === "log-ai").length,
  };

  function FilterBtn({
    label,
    value,
    color,
  }: {
    label: string;
    value: typeof filter;
    color?: string;
  }) {
    const active = filter === value;
    return (
      <button
        onClick={() => setFilter(value)}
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
            <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          Fix History
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Complete session log of all commands run, fixes applied, and AI
          actions
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        {[
          {
            label: "Completed",
            count: counts.ok,
            color: ss.ledGreen,
            bg: ss.badgeOkBg,
          },
          {
            label: "Warnings",
            count: counts.warn,
            color: ss.ledYellow,
            bg: ss.badgeWarnBg,
          },
          {
            label: "Errors",
            count: counts.err,
            color: ss.ledRed,
            bg: ss.badgeErrBg,
          },
          {
            label: "Info",
            count: counts.info,
            color: ss.accentBlue,
            bg: ss.badgeInfoBg,
          },
          {
            label: "AI",
            count: counts.ai,
            color: "#a371f7",
            bg: ss.badgePurpleBg,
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
        }}
      >
        <FilterBtn label="All" value="All" />
        <FilterBtn color={ss.ledGreen} label="✓ OK" value="ok" />
        <FilterBtn color={ss.ledYellow} label="⚠ Warn" value="warn" />
        <FilterBtn color={ss.ledRed} label="✖ Error" value="err" />
        <FilterBtn color={ss.accentBlue} label="ℹ Info" value="info" />
        <FilterBtn color="#a371f7" label="🤖 AI" value="ai" />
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
            placeholder="Search history…"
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
              }}
            >
              ×
            </button>
          )}
        </div>
        <span
          style={{ fontSize: 10, color: ss.textMuted, fontFamily: ss.fontMono }}
        >
          {filtered.length} entries
        </span>
      </div>

      {/* Log entries */}
      {logs.length === 0 ? (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            padding: "40px 20px",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 32, marginBottom: 10 }}>📋</div>
          <div
            style={{
              fontSize: 14,
              fontWeight: 600,
              color: ss.textSecondary,
              marginBottom: 6,
            }}
          >
            No history yet
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted }}>
            Run fixes, commands, or let AI analyze logs — everything will appear
            here
          </div>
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
          {filtered.map((entry, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                padding: "8px 14px",
                borderBottom:
                  i < filtered.length - 1
                    ? `1px solid ${ss.borderSubtle}`
                    : "none",
                background: i % 2 === 0 ? "transparent" : ss.bgRaised,
              }}
            >
              {/* Level dot */}
              <div
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  flexShrink: 0,
                  background: colors[entry.cls] ?? ss.textMuted,
                  marginTop: 4,
                }}
              />

              {/* Timestamp */}
              <span
                style={{
                  fontFamily: ss.fontMono,
                  fontSize: 10,
                  color: ss.textMuted,
                  flexShrink: 0,
                  width: 60,
                }}
              >
                {entry.ts}
              </span>

              {/* Message */}
              <span
                style={{
                  fontFamily: ss.fontMono,
                  fontSize: 11,
                  color: colors[entry.cls] ?? ss.textPrimary,
                  flex: 1,
                  wordBreak: "break-word",
                }}
              >
                {entry.msg}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

