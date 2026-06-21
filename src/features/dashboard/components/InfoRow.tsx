import { useState } from "react";
import { useSs } from "@/features/shell/theme";
import { Badge } from "./Badge";

// ─── InfoRow Component ────────────────────────────────────────
interface InfoRowProps {
  badge?: { text: string; variant: "ok" | "warn" | "err" | "info" | "purple" };
  label: string;
  onNav?: () => void;
  value?: string;
}

export function InfoRow({ label, value, badge, onNav }: InfoRowProps) {
  const ss = useSs();
  const [hov, setHov] = useState(false);
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "5px 0",
        borderBottom: `1px solid ${ss.borderSubtle}`,
      }}
    >
      <span
        style={{
          color: ss.textSecondary,
          fontSize: 11,
          flex: 1,
          minWidth: 0,
          marginRight: 8,
        }}
      >
        {label}
      </span>
      <div
        style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}
      >
        {badge ? (
          <Badge text={badge.text} variant={badge.variant} />
        ) : (
          <span
            style={{
              fontFamily: ss.fontMono,
              fontSize: 11,
              color: ss.textPrimary,
            }}
          >
            {value}
          </span>
        )}
        {onNav && (
          <button
            aria-label={`Navigate to ${label}`}
            onClick={onNav}
            onMouseEnter={() => setHov(true)}
            onMouseLeave={() => setHov(false)}
            style={{
              background: hov ? ss.bgActive : "none",
              border: `1px solid ${hov ? ss.border : "transparent"}`,
              borderRadius: 4,
              width: 18,
              height: 18,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: hov ? ss.accentBlue : ss.textMuted,
              fontSize: 12,
              transition: "all .12s",
              flexShrink: 0,
            }}
            title="Go to related tool"
          >
            →
          </button>
        )}
      </div>
    </div>
  );
}
