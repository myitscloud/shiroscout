import { ss } from "@/features/shell/theme";
import type { ServiceStatus } from "../remote-service-manager-types";

// ─── StatusBadge Component ────────────────────────────────────
interface StatusBadgeProps {
  status: ServiceStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const map: Record<
    ServiceStatus,
    { bg: string; color: string; label: string }
  > = {
    Running: { bg: ss.badgeOkBg, color: ss.badgeOk, label: "Running" },
    Stopped: { bg: ss.badgeErrBg, color: ss.badgeErr, label: "Stopped" },
    Paused: { bg: ss.badgeWarnBg, color: ss.badgeWarn, label: "Paused" },
    Starting: { bg: ss.badgeInfoBg, color: ss.badgeInfo, label: "Starting…" },
    Stopping: { bg: ss.badgeWarnBg, color: ss.badgeWarn, label: "Stopping…" },
  };
  const { bg, color, label } = map[status];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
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
        style={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          background: color,
          flexShrink: 0,
        }}
      />
      {label}
    </span>
  );
}
