import { ss } from "@/features/shell/theme";
import type { IntegrationConfig, IntegrationId } from "../integrations-types";
import { WORKING_IDS } from "../integrations-utils";
import { StateBadge } from "./StateBadge";

interface IntegrationCardProps {
  integration: IntegrationConfig;
  onConfigure: (id: IntegrationId) => void;
}

export function IntegrationCard({
  integration,
  onConfigure,
}: IntegrationCardProps) {
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${integration.state === "connected" ? "rgba(63,185,80,.25)" : ss.border}`,
        borderRadius: 8,
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 8,
            background:
              integration.state === "connected" ? ss.badgeOkBg : ss.bgRaised,
            border: `1px solid ${integration.state === "connected" ? "rgba(63,185,80,.2)" : ss.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 20,
            flexShrink: 0,
          }}
        >
          {integration.icon}
        </div>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: ss.textPrimary,
              marginBottom: 2,
            }}
          >
            {integration.name}
            {!WORKING_IDS.has(integration.id) && integration.id !== "llm" && (
              <span
                style={{
                  marginLeft: 6,
                  fontSize: 9,
                  padding: "1px 5px",
                  borderRadius: 8,
                  background: ss.bgRaised,
                  color: ss.textMuted,
                  fontFamily: ss.fontMono,
                  fontWeight: 600,
                }}
              >
                PLANNED
              </span>
            )}
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted }}>
            {integration.description}
          </div>
        </div>
        <StateBadge state={integration.state} />
      </div>
      <button
        onClick={() => onConfigure(integration.id)}
        style={{
          padding: "7px",
          borderRadius: 6,
          background:
            integration.state === "connected" ? ss.bgRaised : ss.accentBlueBg,
          border: `1px solid ${integration.state === "connected" ? ss.border : ss.accentBlueBorder}`,
          color:
            integration.state === "connected"
              ? ss.textSecondary
              : ss.accentBlue,
          fontSize: 11,
          cursor: "pointer",
          fontFamily: ss.fontUI,
          fontWeight: 600,
          width: "100%",
        }}
      >
        {integration.state === "connected"
          ? "⚙ Edit Configuration"
          : "Configure"}
      </button>
    </div>
  );
}
