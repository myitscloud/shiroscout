// RequireHost — guards pages that need a connected host target.
// Shows a "Connect to a host first" placeholder when pcName is empty,
// or a "Host offline" banner when the target is unreachable.

import type { ReactNode } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { useSs } from "@/features/shell/theme";

interface RequireHostProps {
  children: ReactNode;
  /** Override the default placeholder message */
  message?: string;
}

export function RequireHost({ children, message }: RequireHostProps) {
  const ss = useSs();
  const { pcName, env } = useEnvironment();

  // No host connected
  if (!pcName || pcName === "" || pcName === "LOCALHOST") {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          minHeight: 300,
          gap: 12,
          color: ss.textMuted,
          fontFamily: ss.fontUI,
          textAlign: "center",
          padding: 32,
        }}
      >
        <svg
          fill="none"
          height="32"
          stroke={ss.textMuted}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
          viewBox="0 0 24 24"
          width="32"
        >
          <rect height="14" rx="2" width="20" x="2" y="3" />
          <path d="M8 21h8M12 17v4" />
          <path d="M9 8l2 2-2 2M13 10h3" />
        </svg>
        <div style={{ fontSize: 14, fontWeight: 600, color: ss.textSecondary }}>
          {message || "No target host selected"}
        </div>
        <div style={{ fontSize: 12, maxWidth: 320, lineHeight: 1.5 }}>
          Type a PC name or IP address in the navbar above, then press Enter to connect.
          All host-aware tools will automatically target that machine.
        </div>
      </div>
    );
  }

  // Host is offline
  if (env.online === "offline") {
    return (
      <div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 12px",
            marginBottom: 16,
            background: "rgba(248,81,73,.08)",
            border: "1px solid rgba(248,81,73,.2)",
            borderRadius: 6,
            color: "#f85149",
            fontSize: 12,
            fontFamily: ss.fontUI,
          }}
        >
          <span style={{ fontWeight: 600 }}>●</span>
          <span>
            <strong>{pcName}</strong> is unreachable. Tools will attempt local
            fallback where available.
          </span>
        </div>
        {children}
      </div>
    );
  }

  // Host connected — show children normally
  return <>{children}</>;
}