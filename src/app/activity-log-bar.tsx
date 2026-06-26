import { useEffect, useRef } from "react";
import type { LogEntry } from "@/features/environment/use-environment";
import { useEnvironment } from "@/features/environment/use-environment";
import { useSs } from "@/features/shell/theme";

const LOG_PREFIX_REGEX = /\[.*?\] /;

interface ActivityLogBarProps {
  expanded: boolean;
  onToggle: () => void;
}

export function ActivityLogBar({ expanded, onToggle }: ActivityLogBarProps) {
  const ss = useSs();
  const { logs } = useEnvironment();

  const LOG_COLORS: Record<LogEntry["cls"], string> = {
    "log-ok": ss.ledGreen,
    "log-warn": ss.ledYellow,
    "log-err": ss.ledRed,
    "log-info": ss.accentBlue,
    "log-ai": "#a371f7",
  };
  const entriesRef = useRef<HTMLDivElement>(null);

  const lastLog = logs[0];

  // Auto-scroll to top (newest) when expanded
  useEffect(() => {
    if (expanded && entriesRef.current) {
      entriesRef.current.scrollTop = 0;
    }
  }, [expanded]);

  return (
    <div
      style={{
        flex: expanded ? "0 0 160px" : "0 0 34px",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        background: ss.bgSurface,
        borderTop: `1px solid ${ss.border}`,
        overflow: "hidden",
        transition: "flex .2s ease",
        fontFamily: ss.fontUI,
      }}
    >
      {/* Header row — always visible */}
      <div
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        role="button"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 14px",
          height: ss.logBarH,
          cursor: "pointer",
        }}
        tabIndex={0}
      >
        {/* Terminal icon */}
        <svg
          fill="none"
          height="13"
          role="img"
          stroke={ss.textMuted}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="13"
        >
          <title>Terminal</title>
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" x2="20" y1="19" y2="19" />
        </svg>

        <span
          style={{ fontSize: 11, color: ss.textSecondary, fontWeight: 500 }}
        >
          Activity Log
        </span>

        {/* Last log preview */}
        {lastLog && (
          <span
            style={{
              marginLeft: 12,
              fontFamily: ss.fontMono,
              fontSize: 10,
              color: LOG_COLORS[lastLog.cls],
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              flex: 1,
            }}
          >
            [ {lastLog.ts} ] {lastLog.msg.replace(LOG_PREFIX_REGEX, "")}
          </span>
        )}

        {/* Toggle arrow */}
        <span
          style={{
            marginLeft: "auto",
            color: ss.textMuted,
            fontSize: 10,
            fontFamily: ss.fontMono,
            transition: "transform .2s",
            transform: expanded ? "rotate(-180deg)" : "rotate(0deg)",
          }}
        >
          ▲
        </span>
      </div>

      {/* Log entries — only render when expanded */}
      {expanded && (
        <div
          ref={entriesRef}
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "4px 14px",
          }}
        >
          {logs.length === 0 && (
            <div
              style={{
                fontSize: 10,
                color: ss.textMuted,
                padding: "6px 0",
                fontStyle: "italic",
              }}
            >
              No activity yet. Run diagnostics to see results here.
            </div>
          )}
          {logs.map((entry) => (
            <div
              key={entry.ts}
              style={{
                padding: "2px 0",
                display: "flex",
                gap: 8,
                fontSize: 10,
                fontFamily: ss.fontMono,
                alignItems: "flex-start",
              }}
            >
              <span
                style={{
                  color: LOG_COLORS[entry.cls],
                  flexShrink: 0,
                  fontWeight: 600,
                }}
              >
                {entry.cls === "log-ok"
                  ? "✓"
                  : entry.cls === "log-err"
                    ? "✗"
                    : entry.cls === "log-warn"
                      ? "⚠"
                      : entry.cls === "log-ai"
                        ? "◇"
                        : "·"}
              </span>
              <span style={{ color: ss.textMuted, flexShrink: 0 }}>
                {entry.ts}
              </span>
              <span style={{ color: LOG_COLORS[entry.cls], flex: 1 }}>
                {entry.msg}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}