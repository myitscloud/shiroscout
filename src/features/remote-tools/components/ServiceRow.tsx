import { useState } from "react";
import { ss } from "@/features/shell/theme";
import type { RemoteServiceDef } from "../remote-service-manager-types";
import type { ActionStatus } from "../remote-service-manager-types";
import { StatusBadge } from "./StatusBadge";
import { StartupBadge } from "./StartupBadge";
import { SvcBtn } from "./SvcBtn";

// ─── ServiceRow Component ─────────────────────────────────────
export interface ServiceRowProps {
  actions: { start: ActionStatus; stop: ActionStatus; restart: ActionStatus };
  onRestart: () => void;
  onStart: () => void;
  onStop: () => void;
  svc: RemoteServiceDef;
}

export function ServiceRow({
  svc,
  actions,
  onStart,
  onStop,
  onRestart,
}: ServiceRowProps) {
  const [expanded, setExpanded] = useState(false);
  const isRunning = svc.status === "Running";
  const isStopped = svc.status === "Stopped";
  const isDisabled = svc.startup === "Disabled";

  return (
    <>
      <tr
        onClick={() => setExpanded((p) => !p)}
        style={{ cursor: "pointer" }}
      >
        {/* Expand arrow */}
        <td style={{ width: 28, paddingRight: 0 }}>
          <svg
            fill="none"
            height="10"
            stroke={ss.textMuted}
            strokeWidth="2"
            style={{
              transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform .15s",
            }}
            viewBox="0 0 24 24"
            width="10"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </td>

        {/* Service name */}
        <td>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span
              style={{
                fontFamily: ss.fontMono,
                fontSize: 11,
                color: ss.textPrimary,
              }}
            >
              {svc.name}
            </span>
            {svc.critical && (
              <span
                style={{
                  fontSize: 9,
                  padding: "1px 5px",
                  borderRadius: 8,
                  background: ss.badgeErrBg,
                  color: ss.badgeErr,
                  fontFamily: ss.fontMono,
                  fontWeight: 600,
                }}
                title="Critical system service — stop with caution"
              >
                CRITICAL
              </span>
            )}
          </div>
          <div style={{ fontSize: 10, color: ss.textMuted, marginTop: 1 }}>
            {svc.display}
          </div>
        </td>

        {/* Status */}
        <td>
          <StatusBadge status={svc.status} />
        </td>

        {/* Startup */}
        <td>
          <StartupBadge type={svc.startup} />
        </td>

        {/* PID */}
        <td>
          <span
            style={{
              fontFamily: ss.fontMono,
              fontSize: 10,
              color: ss.textMuted,
            }}
          >
            {svc.pid ?? "—"}
          </span>
        </td>

        {/* Actions */}
        <td onClick={(e) => e.stopPropagation()}>
          <div style={{ display: "flex", gap: 5 }}>
            <SvcBtn
              disabled={isRunning || isDisabled}
              icon={
                <svg
                  fill="none"
                  height="9"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  viewBox="0 0 24 24"
                  width="9"
                >
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              }
              label="Start"
              onClick={onStart}
              status={actions.start}
              variant="success"
            />
            <SvcBtn
              disabled={isStopped || isDisabled || svc.critical}
              icon={
                <svg
                  fill="none"
                  height="9"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  viewBox="0 0 24 24"
                  width="9"
                >
                  <rect height="12" width="12" x="6" y="6" />
                </svg>
              }
              label="Stop"
              onClick={onStop}
              status={actions.stop}
              variant="danger"
            />
            <SvcBtn
              disabled={isDisabled}
              icon={
                <svg
                  fill="none"
                  height="9"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  viewBox="0 0 24 24"
                  width="9"
                >
                  <polyline points="23 4 23 10 17 10" />
                  <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
                </svg>
              }
              label="Restart"
              onClick={onRestart}
              status={actions.restart}
              variant="default"
            />
          </div>
        </td>
      </tr>

      {/* Expanded description row */}
      {expanded && (
        <tr>
          <td />
          <td colSpan={5} style={{ paddingTop: 0, paddingBottom: 8 }}>
            <div
              style={{
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 5,
                padding: "7px 10px",
                fontSize: 11,
                color: ss.textSecondary,
                display: "flex",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <span>{svc.description}</span>
              <span
                style={{
                  fontFamily: ss.fontMono,
                  fontSize: 10,
                  color: ss.textMuted,
                }}
              >
                Service: {svc.name} ({svc.display})
              </span>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}