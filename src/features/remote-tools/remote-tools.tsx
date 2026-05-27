import { useState, useCallback } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

type ToolStatus = "idle" | "running" | "done" | "error";

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 14, ...style }}>{children}</div>;
}

function CardTitle({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <div style={{ fontSize: 10, fontWeight: 600, color: color ?? ss.textSecondary, marginBottom: 10, textTransform: "uppercase", letterSpacing: ".07em", display: "flex", alignItems: "center", gap: 6 }}>
      {children}
    </div>
  );
}

function InfoRow({ label, value, status }: { label: string; value: string; status?: "ok" | "warn" | "err" }) {
  const statusColors = { ok: ss.badgeOk, warn: ss.badgeWarn, err: ss.badgeErr };
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0", borderBottom: `1px solid ${ss.borderSubtle}` }}>
      <span style={{ fontSize: 11, color: ss.textSecondary }}>{label}</span>
      <span style={{ fontFamily: ss.fontMono, fontSize: 11, color: status ? statusColors[status] : ss.textPrimary }}>{value}</span>
    </div>
  );
}

function ToolBtn({ label, cmd, status, onRun, variant = "default" }: {
  label: string; cmd: string; status: ToolStatus;
  onRun: (l: string, c: string) => void;
  variant?: "default" | "success" | "warning" | "danger";
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone    = status === "done";
  const hoverMap = {
    default: { bg: ss.bgActive,    color: ss.textPrimary, border: "#444c56"              },
    success: { bg: ss.badgeOkBg,   color: ss.badgeOk,     border: "rgba(63,185,80,.35)"  },
    warning: { bg: ss.badgeWarnBg, color: ss.badgeWarn,   border: "rgba(210,153,34,.35)" },
    danger:  { bg: ss.badgeErrBg,  color: ss.badgeErr,    border: "rgba(248,81,73,.35)"  },
  };
  const hc = hoverMap[variant];
  return (
    <button
      disabled={isRunning}
      onClick={() => !isRunning && onRun(label, cmd)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex", alignItems: "center", gap: 7,
        width: "100%", padding: "7px 9px", marginBottom: 5,
        background: isRunning ? ss.bgActive : isDone ? ss.badgeOkBg : hov ? hc.bg : ss.bgRaised,
        border: `1px solid ${isRunning ? ss.accentBlueBorder : isDone ? "rgba(63,185,80,.35)" : hov ? hc.border : ss.border}`,
        borderRadius: 6, fontSize: 11, cursor: isRunning ? "wait" : "pointer",
        color: isRunning ? ss.accentBlue : isDone ? ss.badgeOk : hov ? hc.color : ss.textSecondary,
        transition: "all .12s", fontFamily: ss.fontUI,
      }}
    >
      {isRunning ? (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2.5" style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}>
          <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9"/><polyline points="21 3 21 9 15 9"/>
        </svg>
      ) : isDone ? (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ss.badgeOk} strokeWidth="2.5" style={{ flexShrink: 0 }}><polyline points="20 6 9 17 4 12"/></svg>
      ) : (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}><polygon points="5 3 19 12 5 21 5 3"/></svg>
      )}
      {label}
    </button>
  );
}

export default function RemoteTools() {
  const { pcName, env, addLog } = useEnvironment();
  const [tools,       setTools]       = useState<Record<string, ToolStatus>>({});
  const [customCmd,   setCustomCmd]   = useState("");
  const [cmdOutput,   setCmdOutput]   = useState<string[]>([]);
  const [cmdRunning,  setCmdRunning]  = useState(false);

  const runTool = useCallback(async (label: string, cmd: string) => {
    setTools((p) => ({ ...p, [label]: "running" }));
    addLog("log-info", `[REMOTE] ${label}: ${cmd.substring(0, 55)}…`);
    await new Promise((r) => setTimeout(r, 1000 + Math.random() * 600));
    setTools((p) => ({ ...p, [label]: "done" }));
    addLog("log-ok", `[OK] ${label} completed`);
    setTimeout(() => setTools((p) => ({ ...p, [label]: "idle" })), 4000);
  }, [addLog]);

  const t = (name: string): ToolStatus => tools[name] ?? "idle";

  async function runCustomCmd() {
    if (!customCmd.trim()) return;
    setCmdRunning(true);
    addLog("log-info", `[REMOTE] Custom: ${customCmd.substring(0, 60)}…`);
    setCmdOutput([`PS> ${customCmd}`, "Running…"]);
    await new Promise((r) => setTimeout(r, 1200));
    const fakeOutput = [
      `PS> ${customCmd}`,
      "",
      "ComputerName     : " + pcName,
      "Result           : Success",
      "Timestamp        : " + new Date().toLocaleString(),
      "",
      "[OK] Command completed successfully",
    ];
    setCmdOutput(fakeOutput);
    addLog("log-ok", `[OK] Remote command completed on ${pcName}`);
    setCmdRunning(false);
  }

  const isOnline = env.online === "online" || env.online === "slow";

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{`@keyframes ss-spin { to { transform: rotate(360deg) } }`}</style>

      <div style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2">
            <path d="M5 12.55a11 11 0 0114.08 0"/><path d="M1.42 9a16 16 0 0121.16 0"/>
            <path d="M8.53 16.11a6 6 0 016.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>
          </svg>
          Remote Tools
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          PSRemoting, WinRM, RDP, and remote execution for {pcName}
        </div>
      </div>

      {/* Connection status */}
      <div style={{
        display: "flex", alignItems: "center", gap: 10,
        padding: "10px 14px", marginBottom: 14,
        background: isOnline ? ss.badgeOkBg : ss.badgeErrBg,
        border: `1px solid ${isOnline ? "rgba(63,185,80,.25)" : "rgba(248,81,73,.25)"}`,
        borderRadius: 8,
      }}>
        <div style={{
          width: 10, height: 10, borderRadius: "50%", flexShrink: 0,
          background: isOnline ? ss.ledGreen : ss.ledRed,
          boxShadow: isOnline ? `0 0 6px ${ss.ledGreenGlow}` : `0 0 6px ${ss.ledRedGlow}`,
        }} />
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: isOnline ? ss.ledGreen : ss.ledRed }}>
            {isOnline ? `${pcName} is reachable — ${env.latency}ms` : `${pcName} is unreachable`}
          </div>
          <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 1 }}>
            {isOnline ? "Remote tools available — WinRM and PSRemoting may require additional setup" : "Check network connectivity before using remote tools"}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>

        {/* RDP + Remote Access */}
        <Card>
          <CardTitle color={ss.accentBlue}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>
            </svg>
            Remote Desktop (RDP)
          </CardTitle>
          <ToolBtn label="Launch RDP Session"    cmd={`mstsc /v:${pcName}`}                                    status={t("Launch RDP Session")}    onRun={runTool} variant="success" />
          <ToolBtn label="Enable Remote Desktop" cmd="Set-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections -Value 0; Enable-NetFirewallRule -DisplayGroup 'Remote Desktop'" status={t("Enable Remote Desktop")} onRun={runTool} variant="warning" />
          <ToolBtn label="Disable Remote Desktop"cmd="Set-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections -Value 1" status={t("Disable Remote Desktop")} onRun={runTool} variant="danger" />
          <ToolBtn label="Check RDP Status"      cmd="Get-ItemProperty -Path 'HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections" status={t("Check RDP Status")} onRun={runTool} />
          <ToolBtn label="RDP Certificate Info"  cmd="Get-ChildItem Cert:\\LocalMachine\\Remote Desktop"       status={t("RDP Certificate Info")}   onRun={runTool} />
        </Card>

        {/* WinRM / PSRemoting */}
        <Card>
          <CardTitle color={ss.badgePurple}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
            </svg>
            WinRM / PSRemoting
          </CardTitle>
          <ToolBtn label="Test WinRM"             cmd={`Test-WSMan -ComputerName ${pcName}`}                   status={t("Test WinRM")}             onRun={runTool} variant="success" />
          <ToolBtn label="Enable PSRemoting"      cmd="Enable-PSRemoting -Force"                               status={t("Enable PSRemoting")}      onRun={runTool} variant="warning" />
          <ToolBtn label="Test PSRemoting"        cmd={`Test-NetConnection -ComputerName ${pcName} -Port 5985`} status={t("Test PSRemoting")}       onRun={runTool} />
          <ToolBtn label="Check WinRM Config"     cmd="Get-WSManInstance -ResourceURI winrm/config/listener"   status={t("Check WinRM Config")}     onRun={runTool} />
          <ToolBtn label="Set WinRM Trusted Host" cmd={`Set-Item WSMan:\\localhost\\Client\\TrustedHosts -Value "${pcName}" -Force`} status={t("Set WinRM Trusted Host")} onRun={runTool} variant="warning" />
        </Card>

        {/* Remote Commands */}
        <Card>
          <CardTitle color={ss.ledYellow}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="3" width="20" height="14" rx="2"/><path d="M9 8l2 2-2 2M13 10h3"/>
            </svg>
            Remote Commands
          </CardTitle>
          <ToolBtn label="Get Remote Hostname"   cmd={`Invoke-Command -ComputerName ${pcName} -ScriptBlock { hostname }`} status={t("Get Remote Hostname")} onRun={runTool} variant="success" />
          <ToolBtn label="Remote Process List"   cmd={`Get-Process -ComputerName ${pcName} | Sort CPU -Desc | Select -First 15`} status={t("Remote Process List")} onRun={runTool} />
          <ToolBtn label="Remote System Info"    cmd={`Invoke-Command -ComputerName ${pcName} -ScriptBlock { Get-ComputerInfo | Select OsName,OsVersion,TotalPhysicalMemory }`} status={t("Remote System Info")} onRun={runTool} />
          <ToolBtn label="Remote Event Log"      cmd={`Get-EventLog -ComputerName ${pcName} -LogName System -Newest 20 -EntryType Error | Format-Table`} status={t("Remote Event Log")} onRun={runTool} />
          <ToolBtn label="Remote Services"       cmd={`Get-Service -ComputerName ${pcName} | Where Status -eq 'Stopped' | Select Name,DisplayName`} status={t("Remote Services")} onRun={runTool} />
        </Card>

        {/* Remote Power */}
        <Card>
          <CardTitle color={ss.ledRed}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18.36 6.64a9 9 0 11-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>
            </svg>
            Remote Power Management
          </CardTitle>
          <InfoRow label="Target" value={pcName} />
          <InfoRow label="Online Status" value={isOnline ? `Online (${env.latency}ms)` : "Offline"} status={isOnline ? "ok" : "err"} />
          <div style={{ marginTop: 8 }}>
            <ToolBtn label="Remote Restart"       cmd={`Restart-Computer -ComputerName ${pcName} -Force`}     status={t("Remote Restart")}       onRun={runTool} variant="warning" />
            <ToolBtn label="Remote Shutdown"      cmd={`Stop-Computer -ComputerName ${pcName} -Force`}        status={t("Remote Shutdown")}      onRun={runTool} variant="danger"  />
            <ToolBtn label="Schedule Restart (5m)"cmd={`Invoke-Command -ComputerName ${pcName} -ScriptBlock { shutdown /r /t 300 /c 'ShiroScout scheduled restart' }`} status={t("Schedule Restart (5m)")} onRun={runTool} variant="warning" />
            <ToolBtn label="Cancel Scheduled Shutdown" cmd={`Invoke-Command -ComputerName ${pcName} -ScriptBlock { shutdown /a }`} status={t("Cancel Scheduled Shutdown")} onRun={runTool} variant="success" />
          </div>
        </Card>
      </div>

      {/* Custom remote command */}
      <Card>
        <CardTitle color={ss.accentBlue}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
          </svg>
          Custom Remote Command — Invoke-Command against {pcName}
        </CardTitle>
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <div style={{
            flex: 1, display: "flex", alignItems: "center", gap: 8,
            background: "#090c10", border: `1px solid #1f2937`,
            borderRadius: 6, padding: "0 10px",
          }}>
            <span style={{ fontFamily: ss.fontMono, fontSize: 11, color: ss.accentBlue, flexShrink: 0 }}>
              Invoke-Command -ComputerName {pcName} {"{"} 
            </span>
            <input
              value={customCmd}
              onChange={(e) => setCustomCmd(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runCustomCmd()}
              placeholder="Get-Service Spooler"
              style={{
                flex: 1, background: "none", border: "none", outline: "none",
                fontFamily: ss.fontMono, fontSize: 11,
                color: ss.badgeOk, padding: "8px 0",
              }}
            />
            <span style={{ fontFamily: ss.fontMono, fontSize: 11, color: ss.accentBlue, flexShrink: 0 }}>{"}"}</span>
          </div>
          <button
            onClick={runCustomCmd}
            disabled={cmdRunning || !customCmd.trim()}
            style={{
              padding: "0 16px", borderRadius: 6,
              background: ss.accentBlueBg, border: `1px solid ${ss.accentBlueBorder}`,
              color: ss.accentBlue, fontSize: 11,
              cursor: cmdRunning ? "wait" : "pointer", fontFamily: ss.fontUI,
              display: "flex", alignItems: "center", gap: 5,
            }}
          >
            {cmdRunning ? (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                style={{ animation: "ss-spin .8s linear infinite" }}>
                <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9"/><polyline points="21 3 21 9 15 9"/>
              </svg>
            ) : (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="5 3 19 12 5 21 5 3"/>
              </svg>
            )}
            Run
          </button>
        </div>
        {cmdOutput.length > 0 && (
          <div style={{
            background: "#090c10", border: `1px solid #1f2937`,
            borderRadius: 5, padding: "8px 12px",
            fontFamily: ss.fontMono, fontSize: 10,
            maxHeight: 120, overflowY: "auto",
          }}>
            {cmdOutput.map((line, i) => (
              <div key={i} style={{
                color: line.startsWith("PS>") ? ss.accentBlue
                     : line.includes("[OK]") ? ss.ledGreen
                     : line.startsWith("Running") ? ss.badgeWarn
                     : "#6e7681",
                lineHeight: 1.6,
              }}>
                {line}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
