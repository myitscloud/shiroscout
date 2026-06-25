import { useEffect, useRef } from "react";
import type { LogEntry } from "@/features/environment/use-environment";
import { useEnvironment } from "@/features/environment/use-environment";
import { useSs } from "@/features/shell/theme";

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
  // biome-ignore lint/correctness/useExhaustiveDependencies: logs is not needed here; we only scroll on expand toggle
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
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 14px",
          height: ss.logBarH,
          cursor: "pointer",
        }}
      >
        {/* Terminal icon */}
        <svg
          fill="none"
          height="13"
          stroke={ss.textMuted}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="13"
        >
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
            [ {lastLog.ts} ] {lastLog.msg.replace(/\[.*?\] /, "")}
          </span>
        )}

        {/* Toggle arrow */}
        <span
          style={{
            marginLeft: "auto",
            fontFamily: ss.fontMono,
            fontSize: 10,
            color: ss.textMuted,
            flexShrink: 0,
          }}
        >
          {expanded ? "▼ collapse" : "▲ expand"}
        </span>
      </div>

      {/* Expanded log entries */}
      {expanded && (
        <div
          className="ss-selectable"
          ref={entriesRef}
          style={{
            padding: "0 14px 8px",
            overflowY: "auto",
            maxHeight: 160 - ss.logBarH,
            fontFamily: ss.fontMono,
            fontSize: 10,
          }}
        >
          {logs.length === 0 && (
            <div style={{ color: ss.textMuted, padding: "4px 0" }}>
              No log entries yet.
            </div>
          )}
          {logs.map((entry, i) => (
            <div
              key={i}
              style={{
                padding: "2px 0",
                borderBottom: `1px solid ${ss.borderSubtle}`,
                display: "flex",
                gap: 10,
              }}
            >
              <span style={{ color: ss.textMuted, flexShrink: 0 }}>
                {entry.ts}
              </span>
              <span style={{ color: LOG_COLORS[entry.cls] }}>{entry.msg}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
