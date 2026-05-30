import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { launchRdp } from "@/lib/tauri-commands";

type ToolStatus = "idle" | "running" | "done" | "error";
type BtnVariant = "default" | "success" | "warning" | "danger";

const RISK_DOT: Record<BtnVariant, string> = {
  default: "#6e7681",
  success: ss.ledGreen,
  warning: ss.ledYellow,
  danger: ss.ledRed,
};

const RISK_LABEL: Record<BtnVariant, string> = {
  default: "LOW RISK",
  success: "SAFE",
  warning: "CAUTION",
  danger: "HIGH RISK",
};

const BTN_HOVER: Record<
  BtnVariant,
  { bg: string; color: string; border: string }
> = {
  default: { bg: ss.bgActive, color: ss.textPrimary, border: "#444c56" },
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
  icon,
}: {
  children: React.ReactNode;
  color?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div
      style={{
        fontSize: 10,
        fontWeight: 600,
        color: color ?? ss.textSecondary,
        marginBottom: 10,
        textTransform: "uppercase",
        letterSpacing: ".07em",
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      {icon}
      {children}
    </div>
  );
}

function InfoRow({
  label,
  value,
  status,
}: {
  label: string;
  value: string;
  status?: "ok" | "warn" | "err";
}) {
  const statusColors = { ok: ss.badgeOk, warn: ss.badgeWarn, err: ss.badgeErr };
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
        style={{
          fontFamily: ss.fontMono,
          fontSize: 11,
          color: status ? statusColors[status] : ss.textPrimary,
        }}
      >
        {value}
      </span>
    </div>
  );
}

// ─── Info tooltip dot ─────────────────────────────────────────
function InfoDot({ info }: { info: string }) {
  const [show, setShow] = useState(false);
  return (
    <span
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      style={{ position: "relative", flexShrink: 0, marginLeft: 2 }}
    >
      <span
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
        }}
      >
        i
      </span>
      {show && (
        <div
          style={{
            position: "absolute",
            right: 0,
            bottom: "calc(100% + 6px)",
            background: "#1c2128",
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "8px 10px",
            fontSize: 10,
            color: ss.textSecondary,
            lineHeight: 1.6,
            width: 220,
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

// ─── Tool button with risk coloring ───────────────────────────
function ToolBtn({
  label,
  cmd,
  status,
  onRun,
  variant = "default",
  info,
}: {
  label: string;
  cmd: string;
  status: ToolStatus;
  onRun: (l: string, c: string) => void;
  variant?: BtnVariant;
  info?: string;
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";
  const hc = BTN_HOVER[variant];

  const bg = isRunning
    ? ss.bgActive
    : isDone
      ? ss.badgeOkBg
      : isError
        ? ss.badgeErrBg
        : hov
          ? hc.bg
          : ss.bgRaised;

  const color = isRunning
    ? ss.accentBlue
    : isDone
      ? ss.badgeOk
      : isError
        ? ss.badgeErr
        : hov
          ? hc.color
          : ss.textSecondary;

  const border = isRunning
    ? ss.accentBlueBorder
    : isDone
      ? "rgba(63,185,80,.35)"
      : isError
        ? "rgba(248,81,73,.35)"
        : hov
          ? hc.border
          : ss.border;

  return (
    <button
      disabled={isRunning}
      onClick={() => !isRunning && onRun(label, cmd)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        width: "100%",
        padding: "7px 9px",
        marginBottom: 5,
        background: bg,
        borderTop: `1px solid ${border}`,
        borderRight: `1px solid ${border}`,
        borderBottom: `1px solid ${border}`,
        borderLeft: `3px solid ${RISK_DOT[variant]}`,
        borderRadius: 6,
        fontSize: 11,
        cursor: isRunning ? "wait" : "pointer",
        color,
        transition: "all .12s",
        fontFamily: ss.fontUI,
        textAlign: "left",
      }}
    >
      {/* Status icon */}
      <span
        style={{
          width: 14,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {isRunning ? (
          <svg
            fill="none"
            height="11"
            stroke={ss.accentBlue}
            strokeWidth="2.5"
            style={{ animation: "ss-spin .8s linear infinite" }}
            viewBox="0 0 24 24"
            width="11"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
        ) : isDone ? (
          <svg
            fill="none"
            height="11"
            stroke={ss.badgeOk}
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="11"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : isError ? (
          <svg
            fill="none"
            height="11"
            stroke={ss.badgeErr}
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="11"
          >
            <line x1="18" x2="6" y1="6" y2="18" />
            <line x1="6" x2="18" y1="6" y2="18" />
          </svg>
        ) : (
          <svg
            fill="none"
            height="11"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="11"
          >
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
        )}
      </span>

      {/* Label */}
      <span style={{ flex: 1 }}>{label}</span>

      {/* Risk label on hover */}
      {hov && !isRunning && !isDone && !isError && (
        <span
          style={{
            fontSize: 8,
            fontFamily: ss.fontMono,
            fontWeight: 700,
            color: RISK_DOT[variant],
            opacity: 0.85,
            whiteSpace: "nowrap",
          }}
        >
          {RISK_LABEL[variant]}
        </span>
      )}

      {/* Running / Done / Error indicator */}
      {isRunning && (
        <span
          style={{ fontSize: 9, color: ss.accentBlue, fontFamily: ss.fontMono }}
        >
          running…
        </span>
      )}
      {isDone && (
        <span
          style={{ fontSize: 9, color: ss.ledGreen, fontFamily: ss.fontMono }}
        >
          done ✓
        </span>
      )}
      {isError && (
        <span
          style={{ fontSize: 9, color: ss.ledRed, fontFamily: ss.fontMono }}
        >
          failed ✗
        </span>
      )}

      {/* Info tooltip dot */}
      {info && <InfoDot info={info} />}
    </button>
  );
}

export default function RemoteTools() {
  const { pcName, env, addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const [customCmd, setCustomCmd] = useState("");
  const [cmdOutput, setCmdOutput] = useState<string[]>([]);
  const [cmdRunning, setCmdRunning] = useState(false);

  // Reset tool states when hostname changes (new target PC)
  useEffect(() => {
    setTools({});
  }, [pcName]);

  const t = (name: string): ToolStatus => tools[name] ?? "idle";

  const rdpStatus = t("Launch RDP Session");

  const launchRdpSession = useCallback(async () => {
    setTools((p) => ({ ...p, ["Launch RDP Session"]: "running" }));
    addLog("log-info", "[RDP] Launching Remote Desktop client…");
    try {
      const result = await launchRdp(); // blank window; tech types target
      setTools((p) => ({ ...p, ["Launch RDP Session"]: "done" }));
      addLog("log-ok", `[RDP] ${result}`);
      setTimeout(
        () => setTools((p) => ({ ...p, ["Launch RDP Session"]: "idle" })),
        4000
      );
    } catch (err) {
      setTools((p) => ({ ...p, ["Launch RDP Session"]: "error" }));
      addLog("log-err", `[RDP] Failed to launch: ${err}`);
      setTimeout(
        () => setTools((p) => ({ ...p, ["Launch RDP Session"]: "idle" })),
        4000
      );
    }
  }, [addLog]);

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      setTools((p) => ({ ...p, [label]: "running" }));
      addLog("log-info", `[REMOTE] ${label}: ${cmd.substring(0, 55)}…`);
      await new Promise((r) => setTimeout(r, 1000 + Math.random() * 600));
      setTools((p) => ({ ...p, [label]: "done" }));
      addLog("log-ok", `[OK] ${label} completed`);
      setTimeout(() => setTools((p) => ({ ...p, [label]: "idle" })), 4000);
    },
    [addLog]
  );

  async function runCustomCmd() {
    if (!customCmd.trim()) {
      return;
    }
    setCmdRunning(true);
    addLog("log-info", `[REMOTE] Custom: ${customCmd.substring(0, 60)}…`);
    setCmdOutput([`PS> ${customCmd}`, "Running…"]);
    await new Promise((r) => setTimeout(r, 1200));
    const fakeOutput = [
      `PS> ${customCmd}`,
      "",
      `ComputerName     : ${pcName}`,
      "Result           : Success",
      `Timestamp        : ${new Date().toLocaleString()}`,
      "",
      "[OK] Command completed successfully",
    ];
    setCmdOutput(fakeOutput);
    addLog("log-ok", `[OK] Remote command completed on ${pcName}`);
    setCmdRunning(false);
  }

  const isOnline = env.online === "online" || env.online === "slow";
  const hasRunAnything = Object.values(tools).some(
    (s) => s === "done" || s === "error"
  );

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Page header */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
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
                <path d="M5 12.55a11 11 0 0114.08 0" />
                <path d="M1.42 9a16 16 0 0121.16 0" />
                <path d="M8.53 16.11a6 6 0 016.95 0" />
                <line x1="12" x2="12.01" y1="20" y2="20" />
              </svg>
              Remote Tools
            </div>
            <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
              PSRemoting, WinRM, RDP, and remote execution for {pcName} ·
              colored left border = risk level
            </div>
          </div>
        </div>
      </div>

      {/* Risk legend + Reset Session + Info */}
      <div
        style={{
          display: "flex",
          gap: 14,
          marginBottom: 12,
          paddingLeft: 2,
          alignItems: "center",
        }}
      >
        {(["success", "warning", "danger"] as BtnVariant[]).map((v) => (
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
            border: `1px solid ${hasRunAnything ? ss.accentBlueBorder : ss.border}`,
            borderRadius: 5,
            padding: "4px 10px",
            fontSize: 10,
            color: hasRunAnything ? ss.accentBlue : ss.textMuted,
            cursor: hasRunAnything ? "pointer" : "default",
            fontFamily: ss.fontUI,
            whiteSpace: "nowrap",
            opacity: hasRunAnything ? 1 : 0.5,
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

      {/* Connection status */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 14px",
          marginBottom: 14,
          background: isOnline ? ss.badgeOkBg : ss.badgeErrBg,
          border: `1px solid ${isOnline ? "rgba(63,185,80,.25)" : "rgba(248,81,73,.25)"}`,
          borderRadius: 8,
        }}
      >
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            flexShrink: 0,
            background: isOnline ? ss.ledGreen : ss.ledRed,
            boxShadow: isOnline
              ? `0 0 6px ${ss.ledGreenGlow}`
              : `0 0 6px ${ss.ledRedGlow}`,
          }}
        />
        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: isOnline ? ss.ledGreen : ss.ledRed,
            }}
          >
            {isOnline
              ? `${pcName} is reachable — ${env.latency}ms`
              : `${pcName} is unreachable`}
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 1 }}>
            {isOnline
              ? "Remote tools available — WinRM and PSRemoting may require additional setup"
              : "Check network connectivity before using remote tools"}
          </div>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 12,
          marginBottom: 12,
        }}
      >
        {/* RDP + Remote Access */}
        <Card>
          <CardTitle
            color={ss.accentBlue}
            icon={
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <rect height="14" rx="2" width="20" x="2" y="3" />
                <path d="M8 21h8M12 17v4" />
              </svg>
            }
          >
            Remote Desktop (RDP)
          </CardTitle>
          <ToolBtn
            cmd={`mstsc /v:${pcName}`}
            info="Launches the native Microsoft Remote Desktop client (mstsc.exe) pointed at the target PC. A blank connection window opens for manual entry."
            label="Launch RDP Session"
            onRun={launchRdpSession}
            status={rdpStatus}
            variant="success"
          />
          <ToolBtn
            cmd="Set-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections -Value 0; Enable-NetFirewallRule -DisplayGroup 'Remote Desktop'"
            info="Enables Remote Desktop connections by setting the registry key to allow connections and creating the necessary firewall rules. Requires administrator privileges."
            label="Enable Remote Desktop"
            onRun={runTool}
            status={t("Enable Remote Desktop")}
            variant="warning"
          />
          <ToolBtn
            cmd="Set-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections -Value 1"
            info="Disables Remote Desktop connections via the registry. Existing RDP sessions will not be terminated, but new connections will be blocked."
            label="Disable Remote Desktop"
            onRun={runTool}
            status={t("Disable Remote Desktop")}
            variant="danger"
          />
          <ToolBtn
            cmd="Get-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections"
            info="Checks whether Remote Desktop is currently enabled or disabled by reading the fDenyTSConnections registry value. Read-only."
            label="Check RDP Status"
            onRun={runTool}
            status={t("Check RDP Status")}
            variant="success"
          />
          <ToolBtn
            cmd="Get-ChildItem Cert:\\LocalMachine\\Remote Desktop"
            info="Lists the SSL/TLS certificates installed on the machine for RDP authentication. Useful for diagnosing certificate mismatch warnings."
            label="RDP Certificate Info"
            onRun={runTool}
            status={t("RDP Certificate Info")}
            variant="success"
          />
        </Card>

        {/* WinRM / PSRemoting */}
        <Card>
          <CardTitle
            color={ss.badgePurple}
            icon={
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <polyline points="4 17 10 11 4 5" />
                <line x1="12" x2="20" y1="19" y2="19" />
              </svg>
            }
          >
            WinRM / PSRemoting
          </CardTitle>
          <ToolBtn
            cmd={`Test-WSMan -ComputerName ${pcName}`}
            info="Tests WinRM connectivity to the target PC using the WS-Management protocol. A successful test means PSRemoting should work. Read-only."
            label="Test WinRM"
            onRun={runTool}
            status={t("Test WinRM")}
            variant="success"
          />
          <ToolBtn
            cmd="Enable-PSRemoting -Force"
            info="Enables PowerShell Remoting (PSRemoting) on the target machine: starts the WinRM service, sets it to auto-start, and creates firewall rules. Requires admin."
            label="Enable PSRemoting"
            onRun={runTool}
            status={t("Enable PSRemoting")}
            variant="warning"
          />
          <ToolBtn
            cmd={`Test-NetConnection -ComputerName ${pcName} -Port 5985`}
            info="Tests TCP port 5985 (WinRM HTTP) connectivity to the target. Does not require WinRM to be running — a port check only. Read-only."
            label="Test PSRemoting"
            onRun={runTool}
            status={t("Test PSRemoting")}
            variant="success"
          />
          <ToolBtn
            cmd="Get-WSManInstance -ResourceURI winrm/config/listener"
            info="Displays the current WinRM listener configuration including IP addresses, ports, and transport (HTTP/HTTPS). Read-only."
            label="Check WinRM Config"
            onRun={runTool}
            status={t("Check WinRM Config")}
            variant="success"
          />
          <ToolBtn
            cmd={`Set-Item WSMan:\\localhost\\Client\\TrustedHosts -Value "${pcName}" -Force`}
            info="Adds the target PC to the local machine's WinRM TrustedHosts list, allowing connections to non-domain machines. Use with caution in production environments."
            label="Set WinRM Trusted Host"
            onRun={runTool}
            status={t("Set WinRM Trusted Host")}
            variant="warning"
          />
        </Card>

        {/* Remote Commands */}
        <Card>
          <CardTitle
            color={ss.ledYellow}
            icon={
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <rect height="14" rx="2" width="20" x="2" y="3" />
                <path d="M9 8l2 2-2 2M13 10h3" />
              </svg>
            }
          >
            Remote Commands
          </CardTitle>
          <ToolBtn
            cmd={`Invoke-Command -ComputerName ${pcName} -ScriptBlock { hostname }`}
            info="Runs the hostname command on the target PC via PSRemoting to verify remote command execution works. Returns the computer name. Read-only."
            label="Get Remote Hostname"
            onRun={runTool}
            status={t("Get Remote Hostname")}
            variant="success"
          />
          <ToolBtn
            cmd={`Get-Process -ComputerName ${pcName} | Sort CPU -Desc | Select -First 15`}
            info="Lists the top 15 processes by CPU usage on the remote PC. Useful for identifying CPU-hungry processes without logging into the machine."
            label="Remote Process List"
            onRun={runTool}
            status={t("Remote Process List")}
            variant="success"
          />
          <ToolBtn
            cmd={`Invoke-Command -ComputerName ${pcName} -ScriptBlock { Get-ComputerInfo | Select OsName,OsVersion,TotalPhysicalMemory }`}
            info="Retrieves OS name, version, and total physical memory from the remote PC. A quick health snapshot without interactive login."
            label="Remote System Info"
            onRun={runTool}
            status={t("Remote System Info")}
            variant="success"
          />
          <ToolBtn
            cmd={`Get-EventLog -ComputerName ${pcName} -LogName System -Newest 20 -EntryType Error | Format-Table`}
            info="Pulls the 20 most recent System event log errors from the remote PC. Quick triage for crash or service failure patterns."
            label="Remote Event Log"
            onRun={runTool}
            status={t("Remote Event Log")}
            variant="success"
          />
          <ToolBtn
            cmd={`Get-Service -ComputerName ${pcName} | Where Status -eq 'Stopped' | Select Name,DisplayName`}
            info="Lists all services that are currently stopped on the remote machine. Use to check if critical services have unexpectedly stopped."
            label="Remote Services"
            onRun={runTool}
            status={t("Remote Services")}
            variant="success"
          />
        </Card>

        {/* Remote Power Management */}
        <Card>
          <CardTitle
            color={ss.ledRed}
            icon={
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <path d="M18.36 6.64a9 9 0 11-12.73 0" />
                <line x1="12" x2="12" y1="2" y2="12" />
              </svg>
            }
          >
            Remote Power Management
          </CardTitle>
          <InfoRow label="Target" value={pcName} />
          <InfoRow
            label="Online Status"
            status={isOnline ? "ok" : "err"}
            value={isOnline ? `Online (${env.latency}ms)` : "Offline"}
          />
          <div style={{ marginTop: 10 }}>
            <ToolBtn
              cmd={`Restart-Computer -ComputerName ${pcName} -Force`}
              info="Forces an immediate restart of the remote PC. All users are disconnected without warning. Applications are not closed gracefully."
              label="Remote Restart"
              onRun={runTool}
              status={t("Remote Restart")}
              variant="warning"
            />
            <ToolBtn
              cmd={`Stop-Computer -ComputerName ${pcName} -Force`}
              info="Forces an immediate shutdown of the remote PC. All users are disconnected without warning. Unsaved work will be permanently lost."
              label="Remote Shutdown"
              onRun={runTool}
              status={t("Remote Shutdown")}
              variant="danger"
            />
            <ToolBtn
              cmd={`Invoke-Command -ComputerName ${pcName} -ScriptBlock { shutdown /r /t 300 /c 'ShiroScout scheduled restart' }`}
              info="Sends a 5-minute restart countdown to all active sessions on the remote PC. Users are prompted to save work. Can be cancelled before the timer expires."
              label="Schedule Restart (5m)"
              onRun={runTool}
              status={t("Schedule Restart (5m)")}
              variant="warning"
            />
            <ToolBtn
              cmd={`Invoke-Command -ComputerName ${pcName} -ScriptBlock { shutdown /a }`}
              info="Cancels any pending scheduled shutdown or restart on the remote PC. Safe and instant. No effect if no shutdown is scheduled."
              label="Cancel Scheduled Shutdown"
              onRun={runTool}
              status={t("Cancel Scheduled Shutdown")}
              variant="success"
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
