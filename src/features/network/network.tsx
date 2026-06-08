import { useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { getNetworkAdapters } from "@/lib/tauri-commands";

interface AdapterInfo {
  dhcp: boolean;
  dns: string[];
  gateway: string;
  ipv4: string;
  mac: string;
  name: string;
  speed: string;
  status: "Up" | "Down" | "Disconnected";
  subnet: string;
}

// ─── Types ────────────────────────────────────────────────────

// ─── Mock adapter data ────────────────────────────────────────
const ADAPTERS: AdapterInfo[] = [
  {
    name: "Ethernet",
    status: "Up",
    ipv4: "192.168.1.42",
    subnet: "255.255.255.0 (/24)",
    gateway: "192.168.1.1",
    dns: ["192.168.1.10", "8.8.8.8"],
    mac: "A4:C3:F0:11:22:33",
    speed: "1 Gbps",
    dhcp: true,
  },
  {
    name: "Wi-Fi",
    status: "Disconnected",
    ipv4: "—",
    subnet: "—",
    gateway: "—",
    dns: [],
    mac: "B2:D1:44:55:66:77",
    speed: "—",
    dhcp: false,
  },
];

// ─── Shared components ────────────────────────────────────────
function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 14,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function CardTitle({
  children,
  color,
}: {
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: color ?? ss.textSecondary,
        marginBottom: 10,
        textTransform: "uppercase",
        letterSpacing: ".06em",
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      {children}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "4px 0",
        borderBottom: `1px solid ${ss.borderSubtle}`,
      }}
    >
      <span style={{ fontSize: 11, color: ss.textSecondary }}>{label}</span>
      <span
        style={{ fontFamily: ss.fontMono, fontSize: 11, color: ss.textPrimary }}
      >
        {value || "—"}
      </span>
    </div>
  );
}

function statusColor(status: "Up" | "Down" | "Disconnected"): string {
  if (status === "Up") {
    return ss.ledGreen;
  }
  if (status === "Down") {
    return ss.ledRed;
  }
  return ss.ledGrey;
}

function StatusDot({ status }: { status: "Up" | "Down" | "Disconnected" }) {
  const color = statusColor(status);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      <div
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: color,
          flexShrink: 0,
          boxShadow: status === "Up" ? `0 0 5px ${ss.ledGreenGlow}` : "none",
        }}
      />
      <span style={{ fontFamily: ss.fontMono, fontSize: 11, color }}>
        {status}
      </span>
    </span>
  );
}

// ─── Main Network page ────────────────────────────────────────
export default function Network() {
  const { pcName } = useEnvironment();
  const [adapters, setAdapters] = useState<AdapterInfo[]>(ADAPTERS);

  useEffect(() => {
    async function load() {
      try {
        const raw = await getNetworkAdapters();
        if (!raw?.length) {
          return;
        }
        setAdapters(
          raw.map((a) => ({
            name: a.name,
            status: (a.status as "Up" | "Down" | "Disconnected") || "Disconnected",
            ipv4: a.ipv4 || "—",
            subnet: a.subnet || "—",
            gateway: a.gateway || "—",
            dns: a.dns ? a.dns.split(",").filter(Boolean) : [],
            mac: a.mac || "—",
            speed: a.speed || "—",
            dhcp: false,
          }))
        );
      } catch {
        /* keep mock */
      }
    }
    load();
  }, []);


  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            <svg
              fill="none"
              height="18"
              stroke={ss.accentBlue}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="18"
            >
              <title>Network</title>
              <circle cx="12" cy="5" r="3" />
              <circle cx="5" cy="19" r="3" />
              <circle cx="19" cy="19" r="3" />
              <line x1="12" x2="12" y1="8" y2="14" />
              <line x1="12" x2="5" y1="14" y2="16" />
              <line x1="12" x2="19" y1="14" y2="16" />
            </svg>
            Network
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Adapters, diagnostics, and network repair tools for {pcName}
          </div>
        </div>
      </div>

      {/* Adapters */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          marginBottom: 14,
        }}
      >
        {adapters.map((adapter) => (
          <Card key={adapter.name}>
            <CardTitle
              color={adapter.status === "Up" ? ss.ledGreen : ss.textMuted}
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <title>Adapter</title>
                <path d="M5 12.55a11 11 0 0114.08 0" />
                <path d="M1.42 9a16 16 0 0121.16 0" />
                <path d="M8.53 16.11a6 6 0 016.95 0" />
                <line x1="12" x2="12.01" y1="20" y2="20" />
              </svg>
              {adapter.name}
              <StatusDot status={adapter.status} />
            </CardTitle>
            <InfoRow label="IPv4 Address" value={adapter.ipv4} />
            <InfoRow label="Subnet" value={adapter.subnet} />
            <InfoRow label="Gateway" value={adapter.gateway} />
            <InfoRow
              label="DNS Servers"
              value={adapter.dns.join(", ") || "—"}
            />
            <InfoRow label="MAC Address" value={adapter.mac} />
            <InfoRow label="Speed" value={adapter.speed} />
            <InfoRow label="DHCP" value={adapter.dhcp ? "Enabled" : "Static"} />
          </Card>
        ))}
      </div>

    </div>
  );
}