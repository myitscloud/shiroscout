import { ss } from "@/features/shell/theme";
import { driveBarColor, driveTypeColor } from "../disk-utils";
import type { DriveInfo } from "../types";
import { Card } from "./Card";

// ─── DriveCard Component ──────────────────────────────────────
interface DriveCardProps {
  drive: DriveInfo;
}

export function DriveCard({ drive }: DriveCardProps) {
  const pct = Math.round((drive.usedGB / drive.totalGB) * 100);
  const freeGB = drive.totalGB - drive.usedGB;
  const barColor = driveBarColor(pct);
  const typeColor = driveTypeColor(drive.type);

  const healthBadge = {
    Healthy: { bg: ss.badgeOkBg, color: ss.badgeOk },
    Warning: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    Critical: { bg: ss.badgeErrBg, color: ss.badgeErr },
  }[drive.health];

  return (
    <Card>
      {/* Drive header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg
            fill="none"
            height="20"
            stroke={typeColor}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="20"
          >
            <title>Drive</title>
            <ellipse cx="12" cy="5" rx="9" ry="3" />
            <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
            <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
          </svg>
          <div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: ss.textPrimary,
                fontFamily: ss.fontMono,
              }}
            >
              {drive.letter}
            </div>
            <div style={{ fontSize: 10, color: ss.textMuted }}>
              {drive.label} — {drive.type} — {drive.filesystem}
            </div>
          </div>
        </div>
        <span
          style={{
            fontSize: 10,
            padding: "2px 8px",
            borderRadius: 10,
            fontWeight: 600,
            fontFamily: ss.fontMono,
            background: healthBadge.bg,
            color: healthBadge.color,
          }}
        >
          {drive.health}
        </span>
      </div>

      {/* Usage bar */}
      <div style={{ marginBottom: 8 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: 4,
          }}
        >
          <span style={{ fontSize: 10, color: ss.textMuted }}>
            {drive.usedGB} GB used of {drive.totalGB} GB
          </span>
          <span
            style={{
              fontFamily: ss.fontMono,
              fontSize: 12,
              fontWeight: 600,
              color: barColor,
            }}
          >
            {pct}%
          </span>
        </div>
        <div
          style={{
            height: 8,
            background: ss.bgActive,
            borderRadius: 4,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${pct}%`,
              background: barColor,
              borderRadius: 4,
              transition: "width .3s",
            }}
          />
        </div>
        <div
          style={{ display: "flex", justifyContent: "flex-end", marginTop: 3 }}
        >
          <span style={{ fontSize: 10, color: ss.textMuted }}>
            {freeGB} GB free
          </span>
        </div>
      </div>
    </Card>
  );
}
