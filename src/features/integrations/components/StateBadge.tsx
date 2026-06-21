import { ss } from "@/features/shell/theme";
import type { IntegrationState } from "../integrations-types";

interface StateBadgeProps {
  state: IntegrationState;
}

export function StateBadge({ state }: StateBadgeProps) {
  const map = {
    connected: { bg: ss.badgeOkBg, color: ss.badgeOk, label: "Connected" },
    disconnected: {
      bg: ss.bgRaised,
      color: ss.textMuted,
      label: "Not Connected",
    },
    testing: { bg: ss.badgeInfoBg, color: ss.badgeInfo, label: "Testing…" },
    error: { bg: ss.badgeErrBg, color: ss.badgeErr, label: "Error" },
  };
  const { bg, color, label } = map[state];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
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
        style={{ width: 5, height: 5, borderRadius: "50%", background: color }}
      />
      {label}
    </span>
  );
}
