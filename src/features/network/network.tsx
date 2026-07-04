import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { getNetworkAdapters, runPs } from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
type ToolStatus = "idle" | "running" | "done" | "error";
type ToolVariant = "success" | "warning" | "danger";

const RISK_DOT: Record<ToolVariant, string> = {
  success: ss.ledGreen,
  warning: ss.ledYellow,
  danger: ss.ledRed,
};

const RISK_LABEL: Record<ToolVariant, string> = {
  success: "SAFE",
  warning: "CAUTION",
  danger: "HIGH RISK",
};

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

interface ToolResult {
  name: string;
  output: string[];
  status: ToolStatus;
}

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

// ─── Gateway parsing ──────────────────────────────────────────
// Validates a single IPv4 address (no CIDR suffix, no commas)
const IPV4_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;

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

// ─── Tool output panel — hoisted outside Network() ────────────
function ToolOutput({ result }: { result: ToolResult | undefined }) {
  if (!result?.output?.length || result.status === "idle") {
    return null;
  }
  return (
    <div
      style={{
        background: "#090c10",
        border: "1px solid #1f2937",
        borderRadius: 5,
        padding: "8px 10px",
        fontFamily: ss.fontMono,
        fontSize: 10,
        maxHeight: 90,
        overflowY: "auto",
        marginTop: 6,
      }}
    >
      {result.output.map((line, i) => {
        let lineColor = "#6e7681";
        if (
          line.includes("Successfully") ||
          line.includes("Reply") ||
          line.includes("received")
        ) {
          lineColor = ss.ledGreen;
        } else if (line.includes("error") || line.includes("failed")) {
          lineColor = ss.ledRed;
        }
        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: output lines have no stable id
            key={i}
            style={{ color: lineColor, lineHeight: 1.6 }}
          >
            {line}
          </div>
        );
      })}
    </div>
  );
}

// ─── Tool button icon (hoisted to avoid nested component) ─────
function ToolBtnIcon({
  isRunning,
  isDone,
}: {
  isRunning: boolean;
  isDone: boolean;
}) {
  if (isRunning) {
    return (
      <svg
        fill="none"
        height="11"
        stroke={ss.accentBlue}
        strokeWidth="2.5"
        style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="11"
      >
        <title>Loading</title>
        <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
        <polyline points="21 3 21 9 15 9" />
      </svg>
    );
  }
  if (isDone) {
    return (
      <svg
        fill="none"
        height="11"
        stroke={ss.badgeOk}
        strokeWidth="2.5"
        style={{ flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="11"
      >
        <title>Done</title>
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  return (
    <svg
      fill="none"
      height="11"
      stroke="currentColor"
      strokeWidth="2"
      style={{ flexShrink: 0 }}
      viewBox="0 0 24 24"
      width="11"
    >
      <title>Run</title>
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}

// ─── Tool button ──────────────────────────────────────────────
function ToolBtn({
  label,
  cmd,
  status,
  onRun,
  variant = "success",
  disabled: disabledProp = false,
  info,
}: {
  label: string;
  cmd: string;
  status: ToolStatus;
  onRun: (label: string, cmd: string) => void;
  variant?: ToolVariant;
  disabled?: boolean;
  info?: string;
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone = status === "done";
  const isDisabled = disabledProp || isRunning;

  const hoverMap: Record<
    ToolVariant,
    { bg: string; color: string; border: string }
  > = {
    success: {
      bg: ss.badgeOkBg,
      color: ss.badgeOk,
      border: "rgba(63,185,80,.35)",
    },
    warning: {
      bg: ss.badgeWarnBg,
      color: ss.badgeWarn,
      border: "rgba(210,153,34,.35)",
    },
    danger: {
      bg: ss.badgeErrBg,
      color: ss.badgeErr,
      border: "rgba(248,81,73,.35)",
    },
  };
  const hc = hoverMap[variant];

  let btnBg: string = ss.bgRaised;
  let btnBorder: string = ss.border;
  let btnColor: string = ss.textSecondary;
  if (isRunning) {
    btnBg = ss.bgActive;
    btnBorder = ss.accentBlueBorder;
    btnColor = ss.accentBlue;
  } else if (isDone) {
    btnBg = ss.badgeOkBg;
    btnBorder = "rgba(63,185,80,.35)";
    btnColor = ss.badgeOk;
  } else if (isDisabled) {
    btnColor = ss.textMuted;
  } else if (hov) {
    btnBg = hc.bg;
    btnBorder = hc.border;
    btnColor = hc.color;
  }

  let cursor = "pointer";
  if (isRunning) {
    cursor = "wait";
  } else if (isDisabled) {
    cursor = "not-allowed";
  }

  return (
    <button
      disabled={isDisabled}
      onClick={() => !isDisabled && onRun(label, cmd)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        width: "100%",
        padding: "7px 9px",
        marginBottom: 5,
        background: btnBg,
        borderTop: `1px solid ${btnBorder}`,
        borderRight: `1px solid ${btnBorder}`,
        borderBottom: `1px solid ${btnBorder}`,
        borderLeft: `3px solid ${RISK_DOT[variant]}`,
        borderRadius: 6,
        fontSize: 11,
        cursor,
        color: btnColor,
        textAlign: "left",
        opacity: disabledProp ? 0.5 : 1,
        transition: "all .12s",
        fontFamily: ss.fontUI,
      }}
      type="button"
    >
      <ToolBtnIcon isDone={isDone} isRunning={isRunning} />
      <span style={{ flex: 1 }}>{label}</span>
      {info && <InfoDot info={info} />}
    </button>
  );
}

// ─── Info tooltip dot ─────────────────────────────────────────
function InfoDot({ info }: { info: string }) {
  const [show, setShow] = useState(false);
  return (
    <span style={{ position: "relative", flexShrink: 0, marginLeft: 2 }}>
      <button
        aria-label="More info"
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 13,
          height: 13,
          borderRadius: "50%",
          background: ss.bgActive,
          border: `1px solid ${ss.border}`,
          color: ss.textMuted,
          fontSize: 8,
          fontWeight: 700,
          cursor: "default",
          userSelect: "none",
          fontFamily: ss.fontMono,
          padding: 0,
        }}
        type="button"
      >
        i
      </button>
      {show && (
        <div
          style={{
            position: "absolute",
            right: 0,
            bottom: "calc(100% + 10px)",
            background: "#1c2128",
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "8px 10px",
            fontSize: 10,
            color: ss.textSecondary,
            lineHeight: 1.6,
            width: 280,
            zIndex: 200,
            boxShadow: "0 4px 16px rgba(0,0,0,.5)",
            pointerEvents: "none",
            whiteSpace: "normal",
          }}
        >
          {info}
        </div>
      )}
    </span>
  );
}

// ─── Main Network page ────────────────────────────────────────
export default function Network() {
  const { pcName, addLog } = useEnvironment();
  const [error, setNetError] = useState<string | null>(null);
  const [tools, setTools] = useState<Record<string, ToolResult>>({});
  const [adapters, setAdapters] = useState<AdapterInfo[]>(ADAPTERS);
  const [pingTarget, setPingTarget] = useState("8.8.8.8");
  const [dnsTarget, setDnsTarget] = useState("google.com");

  // Derive the active gateway from the first Up adapter that has one.
  // The gateway field may contain comma-joined IPs from Invoke-Command
  // (e.g. "192.168.1.1,10.0.0.1") — take only the first valid IPv4.
  const rawGateway =
    adapters.find((a) => a.status === "Up" && a.gateway && a.gateway !== "—")
      ?.gateway ?? "";
  const firstGateway = rawGateway.split(",")[0].trim();
  const activeGateway = IPV4_REGEX.test(firstGateway) ? firstGateway : null;

  useEffect(() => {
    async function load() {
      try {
        const raw = await getNetworkAdapters(pcName || undefined);
        if (!raw?.length) {
          return;
        }
        setAdapters(
          raw.map((a) => ({
            name: a.name,
            status:
              (a.status as "Up" | "Down" | "Disconnected") || "Disconnected",
            ipv4: a.ipv4 || "—",
            subnet: a.subnet || "—",
            gateway: a.gateway || "—",
            dns: a.dns ? (a.dns ?? "").split(",").filter(Boolean) : [],
            mac: a.mac || "—",
            speed: a.speed || "—",
            dhcp: false,
          }))
        );
      } catch (err) {
        setNetError(err instanceof Error ? err.message : String(err));
        addLog("log-err", `[NET] Failed to load adapters: ${err}`);
      }
    }
    load();
  }, [pcName]);

  const setToolStatus = useCallback(
    (name: string, status: ToolStatus, output?: string[]) => {
      setTools((prev) => ({
        ...prev,
        [name]: { name, status, output: output ?? prev[name]?.output ?? [] },
      }));
    },
    []
  );

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      setToolStatus(label, "running");
      addLog("log-info", `[NET] ${label}: ${cmd.slice(0, 55)}…`);
      try {
        const result = await runPs(cmd, undefined, 30);
        const output = result.stdout
          ? result.stdout.split("\n").filter(Boolean).slice(0, 20)
          : [];
        if (!result.success) {
          throw new Error(result.stderr?.split("\n")[0] || "Command failed");
        }
        setToolStatus(
          label,
          "done",
          output.length ? output : ["Command completed."]
        );
        addLog("log-ok", `[OK] ${label} completed`);
        setTimeout(() => setToolStatus(label, "idle"), 8000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setToolStatus(label, "error", [`Error: ${msg}`]);
        addLog("log-err", `[ERR] ${label}: ${msg}`);
        setTimeout(() => setToolStatus(label, "idle"), 8000);
      }
    },
    [addLog, setToolStatus]
  );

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

      {error && (
        <div
          style={{
            padding: "10px 14px",
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.3)",
            borderRadius: 6,
            fontSize: 11,
            color: ss.badgeErr,
            fontFamily: ss.fontMono,
            marginBottom: 12,
          }}
        >
          <strong>Error loading adapters:</strong> {error}
        </div>
      )}

      {/* Risk legend */}
      <div
        style={{
          display: "flex",
          gap: 14,
          marginBottom: 12,
          paddingLeft: 2,
          alignItems: "center",
        }}
      >
        {(["success", "warning", "danger"] as ToolVariant[]).map((v) => (
          <div
            key={v}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              fontSize: 10,
              color: ss.textMuted,
            }}
          >
            <span
              style={{
                width: 3,
                height: 14,
                borderRadius: 2,
                background: RISK_DOT[v],
                flexShrink: 0,
              }}
            />
            <span style={{ color: RISK_DOT[v], fontWeight: 600 }}>
              {RISK_LABEL[v]}
            </span>
          </div>
        ))}
        <div style={{ flex: 1 }} />
        <button
          onClick={() => setTools({})}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            background: ss.bgRaised,
            border: `1px solid ${Object.values(tools).some((t) => t.status === "done") ? ss.accentBlueBorder : ss.border}`,
            borderRadius: 5,
            padding: "4px 10px",
            fontSize: 10,
            color: Object.values(tools).some((t) => t.status === "done")
              ? ss.accentBlue
              : ss.textMuted,
            cursor: Object.values(tools).some((t) => t.status === "done")
              ? "pointer"
              : "default",
            fontFamily: ss.fontUI,
            whiteSpace: "nowrap",
            opacity: Object.values(tools).some((t) => t.status === "done")
              ? 1
              : 0.5,
          }}
        >
          <svg
            fill="none"
            height="10"
            stroke="currentColor"
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="10"
          >
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
          </svg>
          Reset Session
        </button>
        <InfoDot info="Green ✓ markers show which tools you have already run this session. They reset automatically when you switch target PCs. Click Reset Session to manually clear all markers." />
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

      {/* Tools grid */}
      <div
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}
      >
        {/* Ping tools */}
        <Card>
          <CardTitle color={ss.accentBlue}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <title>Ping</title>
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            Ping & Connectivity
          </CardTitle>
          <ToolBtn
            cmd={
              activeGateway ? `Test-Connection ${activeGateway} -Count 4` : ""
            }
            disabled={activeGateway === null}
            info="Sends 4 ICMP echo requests to your active gateway. Verifies local network connectivity. Safe read-only test — no changes made."
            label="Ping Gateway"
            onRun={runTool}
            status={tools["Ping Gateway"]?.status ?? "idle"}
            variant="success"
          />
          <div style={{ display: "flex", gap: 6, marginBottom: 5 }}>
            <input
              onChange={(e) => setPingTarget(e.target.value)}
              placeholder="IP or hostname"
              style={{
                flex: 1,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 5,
                padding: "5px 8px",
                fontSize: 11,
                color: ss.textPrimary,
                fontFamily: ss.fontMono,
                outline: "none",
              }}
              value={pingTarget}
            />
          </div>
          <ToolBtn
            cmd={`Test-Connection ${pingTarget} -Count 4`}
            info={`Sends 4 ICMP echo requests to ${pingTarget}. Safe read-only — verifies connectivity to a specific IP or hostname.`}
            label="Ping Target"
            onRun={runTool}
            status={tools["Ping Target"]?.status ?? "idle"}
            variant="success"
          />
          <ToolBtn
            cmd={"Test-NetConnection google.com -TraceRoute"}
            info="Traces the network path to google.com, showing each hop. Useful for identifying where latency or packet loss occurs along the route. Read-only."
            label="Traceroute"
            onRun={runTool}
            status={tools.Traceroute?.status ?? "idle"}
          />
          <ToolBtn
            cmd={"netstat -ano | Select-Object -First 20"}
            info="Shows active TCP connections and listening ports with owning process IDs. Read-only diagnostic. Use to identify unexpected network activity."
            label="Netstat"
            onRun={runTool}
            status={tools.Netstat?.status ?? "idle"}
          />
          <ToolOutput result={tools["Ping Gateway"]} />
          <ToolOutput result={tools["Ping Target"]} />
          <ToolOutput result={tools.Traceroute} />
          <ToolOutput result={tools.Netstat} />
        </Card>

        {/* DNS tools */}
        <Card>
          <CardTitle color={ss.badgePurple}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <title>DNS</title>
              <circle cx="11" cy="11" r="8" />
              <line x1="21" x2="16.65" y1="21" y2="16.65" />
            </svg>
            DNS Tools
          </CardTitle>
          <div style={{ display: "flex", gap: 6, marginBottom: 5 }}>
            <input
              onChange={(e) => setDnsTarget(e.target.value)}
              placeholder="Domain to resolve"
              style={{
                flex: 1,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 5,
                padding: "5px 8px",
                fontSize: 11,
                color: ss.textPrimary,
                fontFamily: ss.fontMono,
                outline: "none",
              }}
              value={dnsTarget}
            />
          </div>
          <ToolBtn
            cmd={`Resolve-DnsName ${dnsTarget}`}
            info={`Resolves ${dnsTarget} to an IP address via DNS. Read-only. Use to verify DNS resolution is functioning correctly.`}
            label="DNS Lookup"
            onRun={runTool}
            status={tools["DNS Lookup"]?.status ?? "idle"}
            variant="success"
          />
          <ToolBtn
            cmd={"Clear-DnsClientCache; ipconfig /flushdns"}
            info="Clears the local DNS resolver cache. Forces Windows to re-query DNS servers for fresh name resolutions. Safe, instant, no connectivity drop."
            label="Flush DNS"
            onRun={runTool}
            status={tools["Flush DNS"]?.status ?? "idle"}
            variant="success"
          />
          <ToolOutput result={tools["DNS Lookup"]} />
          <ToolOutput result={tools["Flush DNS"]} />
        </Card>

        {/* Repair tools */}
        <Card>
          <CardTitle color={ss.ledYellow}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <title>Repair</title>
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            Network Repair
          </CardTitle>
          <ToolBtn
            cmd="netsh int ip reset"
            info="Resets the TCP/IP stack to factory defaults. Fixes deep network stack corruption. Brief connectivity loss during reset. No reboot required."
            label="Reset TCP/IP"
            onRun={runTool}
            status={tools["Reset TCP/IP"]?.status ?? "idle"}
            variant="warning"
          />
          <ToolBtn
            cmd="netsh winsock reset catalog"
            info="Resets Windows Sockets catalog. Fixes socket-level network issues. All programs using Winsock must restart after. No reboot required but recommended."
            label="Reset Winsock"
            onRun={runTool}
            status={tools["Reset Winsock"]?.status ?? "idle"}
            variant="warning"
          />
          <ToolBtn
            cmd="ipconfig /release"
            info="Releases the current DHCP lease, dropping the IP address. Causes temporary connectivity loss until Renew IP is run. First step in DHCP troubleshooting."
            label="Release IP"
            onRun={runTool}
            status={tools["Release IP"]?.status ?? "idle"}
          />
          <ToolBtn
            cmd="ipconfig /renew"
            info="Requests a fresh IP lease from the DHCP server. Restores connectivity after Release IP. New IP may differ from the previous lease."
            label="Renew IP"
            onRun={runTool}
            status={tools["Renew IP"]?.status ?? "idle"}
            variant="success"
          />
          <ToolBtn
            cmd="Get-NetAdapter | Where Status -eq 'Up' | Restart-NetAdapter -Confirm:$false"
            info="Disables then re-enables all active network adapters. 2-5 second connectivity drop. Resolves driver-level NIC hangs. Equivalent to unplug/replug cable."
            label="Restart NIC"
            onRun={runTool}
            status={tools["Restart NIC"]?.status ?? "idle"}
            variant="warning"
          />
          <ToolOutput result={tools["Reset TCP/IP"]} />
          <ToolOutput result={tools["Reset Winsock"]} />
          <ToolOutput result={tools["Release IP"]} />
          <ToolOutput result={tools["Renew IP"]} />
          <ToolOutput result={tools["Restart NIC"]} />
        </Card>
      </div>
    </div>
  );
}
