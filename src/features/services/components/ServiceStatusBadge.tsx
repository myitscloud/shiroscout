import { ss } from "@/features/shell/theme";

export type ServiceStatus =
  | "Running"
  | "Stopped"
  | "Paused"
  | "Starting"
  | "Stopping";

const STATUS_COLORS: Record<
  ServiceStatus,
  { bg: string; color: string; label: string }
> = {
  Running: { bg: ss.badgeOkBg, color: ss.badgeOk, label: "Running" },
  Stopped: { bg: ss.badgeErrBg, color: ss.badgeErr, label: "Stopped" },
  Paused: { bg: ss.badgeWarnBg, color: ss.badgeWarn, label: "Paused" },
  Starting: { bg: ss.badgeInfoBg, color: ss.badgeInfo, label: "Starting…" },
  Stopping: { bg: ss.badgeWarnBg, color: ss.badgeWarn, label: "Stopping…" },
};

interface ServiceStatusBadgeProps {
  status: ServiceStatus;
}

export function ServiceStatusBadge({ status }: ServiceStatusBadgeProps) {
  const { bg, color, label } = STATUS_COLORS[status];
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
      <span
        aria-hidden="true"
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
