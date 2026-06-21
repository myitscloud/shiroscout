import { ss } from "@/features/shell/theme";
import type { AccessState } from "../security-logs-types";

interface SecurityAlertsProps {
  accessState: AccessState;
  failureCount: number;
  lockoutCount: number;
  suspiciousIPs: string[];
}

export function SecurityAlerts({
  accessState,
  failureCount,
  lockoutCount,
  suspiciousIPs,
}: SecurityAlertsProps) {
  if (accessState === "denied") {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 14px",
          marginBottom: 10,
          background: ss.badgeWarnBg,
          border: "1px solid rgba(210,153,34,.25)",
          borderRadius: 8,
        }}
      >
        <svg
          fill="none"
          height="14"
          stroke={ss.badgeWarn}
          strokeWidth="2"
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="14"
        >
          <title>Access Denied</title>
          <rect height="11" rx="2" width="18" x="3" y="11" />
          <path d="M7 11V7a5 5 0 0110 0v4" />
        </svg>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: ss.badgeWarn }}>
            Access denied — administrator privileges required
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
            The Security event log can only be read when running ShiroScout as
            administrator. Restart the app with "Run as Administrator" to view
            security events.
          </div>
        </div>
      </div>
    );
  }

  if (accessState === "loading") {
    return (
      <div
        style={{
          color: ss.textMuted,
          fontSize: 12,
          padding: "12px 0",
          marginBottom: 10,
        }}
      >
        Loading security events…
      </div>
    );
  }

  if (accessState === "ok" && failureCount >= 3) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 14px",
          marginBottom: 10,
          background: ss.badgeErrBg,
          border: "1px solid rgba(248,81,73,.25)",
          borderRadius: 8,
        }}
      >
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            background: ss.ledRed,
            boxShadow: `0 0 6px ${ss.ledRedGlow}`,
            flexShrink: 0,
          }}
        />
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledRed }}>
            {failureCount} failed logon attempts detected — possible brute force
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
            Suspicious IPs: {suspiciousIPs.join(", ")} · {lockoutCount} account
            lockout{lockoutCount === 1 ? "" : "s"}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
