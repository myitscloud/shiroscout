import { ss } from "@/features/shell/theme";
import type { WindowsUpdate } from "../windows-update-types";

interface PendingAlertProps {
  pendingCount: number;
  updates: WindowsUpdate[];
}

export function PendingAlert({ pendingCount, updates }: PendingAlertProps) {
  const criticalPending = updates.filter(
    (u) => u.status === "Pending" && u.severity === "Critical",
  ).length;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        marginBottom: 14,
        background: ss.badgeWarnBg,
        border: "1px solid rgba(210,153,34,.3)",
        borderRadius: 8,
      }}
    >
      <div
        style={{
          width: 10,
          height: 10,
          borderRadius: "50%",
          background: ss.ledYellow,
          boxShadow: `0 0 6px ${ss.ledYellowGlow}`,
          flexShrink: 0,
        }}
      />
      <div>
        <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledYellow }}>
          {pendingCount} update{pendingCount > 1 ? "s" : ""} pending — including{" "}
          {criticalPending} Critical
        </div>
        <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
          Last check: Today 08:00 AM · Next scheduled: Tomorrow 03:00 AM
        </div>
      </div>
    </div>
  );
}