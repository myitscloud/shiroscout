import { useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { getNetworkAdapters } from "@/lib/tauri-commands";

// ─── NetworkPopover Component ─────────────────────────────────
interface NetworkPopoverProps {
  onClose: () => void;
}

interface SimpleAdapter {
  ipv4: string;
  subnet: string;
  gateway: string;
  dns: string;
  mac: string;
  adapter: string;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "4px 0",
        borderBottom: `1px solid ${ss.borderSubtle}`,
        gap: 12,
      }}
    >
      <span style={{ fontSize: 10, color: ss.textSecondary, flexShrink: 0 }}>
        {label}
      </span>
      <span
        style={{
          fontSize: 10,
          fontFamily: ss.fontMono,
          color: ss.textPrimary,
          textAlign: "right",
        }}
      >
        {value || "—"}
      </span>
    </div>
  );
}

export function NetworkPopover({ onClose }: NetworkPopoverProps) {
  const { networkInfo, env, checking } = useEnvironment();
  const [fallbackAdapter, setFallbackAdapter] = useState<SimpleAdapter | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // If environment detection returned empty network fields, try getNetworkAdapters()
  // (which uses a reliable CIM-based PS command) as fallback.
  useEffect(() => {
    if (!checking && !networkInfo.ipv4 && !fallbackAdapter) {
      getNetworkAdapters()
        .then((adapters) => {
          const up = adapters.find((a) => a.status === "Up");
          if (up) {
            setFallbackAdapter({
              ipv4: up.ipv4 || "",
              subnet: up.subnet || "",
              gateway: up.gateway || "",
              dns: up.dns || "",
              mac: up.mac || "",
              adapter: up.name || "",
            });
          }
        })
        .catch(() => {
          // Silently fail — popover will just show "—" for network fields
        });
    }
  }, [checking, networkInfo.ipv4, fallbackAdapter]);

  // Merge: prefer networkInfo from environment detection, fall back to adapter fetch
  const displayIpv4 = networkInfo.ipv4 || fallbackAdapter?.ipv4 || "";
  const displaySubnet = networkInfo.subnet || fallbackAdapter?.subnet || "";
  const displayGateway = networkInfo.gateway || fallbackAdapter?.gateway || "";
  const fallbackDns = fallbackAdapter?.dns?.split(",") ?? [];
  const displayDns1 = networkInfo.dns1 || (fallbackDns[0] ?? "");
  const displayDns2 = networkInfo.dns2 || (fallbackDns[1] ?? "");
  const displayAdapter = networkInfo.adapter || fallbackAdapter?.adapter || "";
  const displayMac = networkInfo.mac || fallbackAdapter?.mac || "";

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const isLoading = checking || !(networkInfo.ipv4 || networkInfo.hostname);

  const pingColor =
    env.online === "online"
      ? ss.ledGreen
      : env.online === "slow"
        ? ss.ledYellow
        : env.online === "offline"
          ? ss.ledRed
          : ss.textMuted;

  return (
    <div
      ref={ref}
      style={{
        position: "absolute",
        top: "calc(100% + 8px)",
        left: 0,
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: "12px 14px",
        width: 300,
        zIndex: 9999,
        boxShadow: "0 8px 24px rgba(0,0,0,.5)",
        fontFamily: ss.fontUI,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <svg
            fill="none"
            height="14"
            stroke={ss.accentBlue}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="14"
          >
            <circle cx="12" cy="5" r="3" />
            <circle cx="5" cy="19" r="3" />
            <circle cx="19" cy="19" r="3" />
            <line x1="12" x2="12" y1="8" y2="14" />
            <line x1="12" x2="5" y1="14" y2="16" />
            <line x1="12" x2="19" y1="14" y2="16" />
          </svg>
          <span
            style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary }}
          >
            Network Info
          </span>
          {networkInfo.is_localhost && (
            <span
              style={{
                fontSize: 9,
                padding: "1px 6px",
                borderRadius: 10,
                fontWeight: 600,
                background: ss.badgeInfoBg,
                color: ss.badgeInfo,
                fontFamily: ss.fontMono,
              }}
            >
              LOCALHOST
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          style={{
            background: "none",
            border: "none",
            color: ss.textMuted,
            cursor: "pointer",
            fontSize: 16,
          }}
        >
          ×
        </button>
      </div>

      {isLoading ? (
        <div
          style={{
            padding: "12px 0",
            color: ss.textMuted,
            fontSize: 11,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke={ss.accentBlue}
            strokeWidth="2"
            style={{ animation: "ss-spin .8s linear infinite" }}
            viewBox="0 0 24 24"
            width="12"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          Gathering network information…
        </div>
      ) : (
        <>
          <SectionLabel label="Identity" />
          <Row label="Hostname" value={networkInfo.hostname} />
          <Row label="FQDN" value={networkInfo.fqdn} />

          <SectionLabel label="Network" />
          <Row label="IPv4" value={displayIpv4} />
          <Row label="Subnet" value={displaySubnet} />
          <Row label="Gateway" value={displayGateway} />
          <Row label="DNS 1" value={displayDns1} />
          <Row label="DNS 2" value={displayDns2} />

          <SectionLabel label="Adapter" />
          <Row label="Adapter" value={displayAdapter} />
          <Row label="MAC" value={displayMac} />

          <SectionLabel label="Connectivity" />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "4px 0",
            }}
          >
            <span style={{ fontSize: 10, color: ss.textSecondary }}>Ping</span>
            <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <div
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: pingColor,
                  boxShadow:
                    env.online === "online"
                      ? `0 0 5px ${ss.ledGreenGlow}`
                      : "none",
                }}
              />
              <span
                style={{
                  fontFamily: ss.fontMono,
                  fontSize: 10,
                  color: ss.textPrimary,
                }}
              >
                {networkInfo.ping_ms ? `${networkInfo.ping_ms}ms` : "—"}
              </span>
            </span>
          </div>
        </>
      )}

      <div
        style={{
          marginTop: 10,
          paddingTop: 8,
          borderTop: `1px solid ${ss.border}`,
          fontSize: 9,
          color: ss.textMuted,
          fontFamily: ss.fontMono,
        }}
      >
        Press Enter in hostname field to check a remote PC
      </div>
    </div>
  );
}

function SectionLabel({ label }: { label: string }) {
  return (
    <div
      style={{
        fontSize: 9,
        fontWeight: 600,
        color: ss.textMuted,
        textTransform: "uppercase",
        letterSpacing: ".07em",
        margin: "8px 0 4px",
      }}
    >
      {label}
    </div>
  );
}
