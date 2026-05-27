import { useState, useCallback } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

type ToolStatus = "idle" | "running" | "done" | "error";

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 12, ...style }}>
      {children}
    </div>
  );
}

function GroupTitle({ children, color, icon }: { children: React.ReactNode; color?: string; icon: React.ReactNode }) {
  return (
    <div style={{
      fontSize: 10, fontWeight: 600, color: color ?? ss.textSecondary,
      textTransform: "uppercase", letterSpacing: ".07em",
      marginBottom: 8, display: "flex", alignItems: "center", gap: 6,
    }}>
      {icon}{children}
    </div>
  );
}

function FixBtn({ label, cmd, status, onRun, variant = "default" }: {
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
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2.5"
          style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}>
          <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9"/><polyline points="21 3 21 9 15 9"/>
        </svg>
      ) : isDone ? (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ss.badgeOk} strokeWidth="2.5" style={{ flexShrink: 0 }}>
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      ) : (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
          <polygon points="5 3 19 12 5 21 5 3"/>
        </svg>
      )}
      {label}
    </button>
  );
}

export default function Advanced() {
  const { addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});

  const runTool = useCallback(async (label: string, cmd: string) => {
    setTools((p) => ({ ...p, [label]: "running" }));
    addLog("log-info", `[ADV] ${label}: ${cmd.substring(0, 55)}…`);
    await new Promise((r) => setTimeout(r, 1200 + Math.random() * 600));
    setTools((p) => ({ ...p, [label]: "done" }));
    addLog("log-ok", `[OK] ${label} completed`);
    setTimeout(() => setTools((p) => ({ ...p, [label]: "idle" })), 4000);
  }, [addLog]);

  const t = (name: string): ToolStatus => tools[name] ?? "idle";

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{`@keyframes ss-spin { to { transform: rotate(360deg) } }`}</style>

      <div style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2">
            <line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/>
            <line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/>
            <line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>
          </svg>
          Advanced Tools
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Registry, activation, performance, environment variables, and advanced repair
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>

        {/* Registry */}
        <Card>
          <GroupTitle color={ss.badgePurple} icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>}>
            Registry
          </GroupTitle>
          <FixBtn label="Backup Registry"        cmd="reg export HKLM C:\\RegBackup_HKLM.reg /y"                              status={t("Backup Registry")}        onRun={runTool} variant="success" />
          <FixBtn label="Fix Desktop Icons"      cmd="reg delete 'HKCU\\Software\\Microsoft\\Windows\\Shell' /va /f; Stop-Process explorer; Start-Process explorer" status={t("Fix Desktop Icons")} onRun={runTool} />
          <FixBtn label="Fix Right-Click Menu"   cmd="reg delete 'HKCU\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}' /f" status={t("Fix Right-Click Menu")} onRun={runTool} />
          <FixBtn label="Rebuild Icon Cache"     cmd="ie4uinit.exe -show; taskkill /IM explorer.exe /F; del /A /Q '%localappdata%\\IconCache.db'; Start-Process explorer" status={t("Rebuild Icon Cache")} onRun={runTool} />
          <FixBtn label="Enable UAC"             cmd="reg add 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' /v EnableLUA /t REG_DWORD /d 1 /f" status={t("Enable UAC")} onRun={runTool} variant="warning" />
          <FixBtn label="Clear Run History"      cmd="reg delete 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU' /va /f" status={t("Clear Run History")} onRun={runTool} />
        </Card>

        {/* Windows Activation */}
        <Card>
          <GroupTitle color={ss.ledYellow} icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>}>
            Windows Activation
          </GroupTitle>
          <FixBtn label="Check Activation"       cmd="slmgr /xpr"                                                               status={t("Check Activation")}       onRun={runTool} />
          <FixBtn label="View License Info"      cmd="slmgr /dlv"                                                               status={t("View License Info")}      onRun={runTool} />
          <FixBtn label="Trigger Activation"     cmd="slmgr /ato"                                                               status={t("Trigger Activation")}     onRun={runTool} variant="success" />
          <FixBtn label="View Product Key"       cmd="(Get-WmiObject -query 'select * from SoftwareLicensingService').OA3xOriginalProductKey" status={t("View Product Key")} onRun={runTool} />
          <FixBtn label="Activation Troubleshooter" cmd="msdt.exe -id WindowsActivationDiagnostic"                             status={t("Activation Troubleshooter")} onRun={runTool} />
          <FixBtn label="Remove Product Key"     cmd="slmgr /cpky"                                                              status={t("Remove Product Key")}     onRun={runTool} variant="danger" />
        </Card>

        {/* Performance */}
        <Card>
          <GroupTitle color={ss.accentBlue} icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>}>
            Performance
          </GroupTitle>
          <FixBtn label="Set High Performance"   cmd="powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"               status={t("Set High Performance")}   onRun={runTool} variant="success" />
          <FixBtn label="Power Diagnostics"      cmd="powercfg /energy /output C:\\PowerReport.html; Start-Process C:\\PowerReport.html" status={t("Power Diagnostics")} onRun={runTool} />
          <FixBtn label="Disable Visual Effects" cmd="reg add 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects' /v VisualFXSetting /t REG_DWORD /d 2 /f" status={t("Disable Visual Effects")} onRun={runTool} />
          <FixBtn label="Adjust for Performance" cmd="SystemPropertiesPerformance.exe"                                          status={t("Adjust for Performance")} onRun={runTool} />
          <FixBtn label="Clear Standby Memory"   cmd="RamMap.exe -Ew"                                                          status={t("Clear Standby Memory")}   onRun={runTool} />
          <FixBtn label="Resource Monitor"       cmd="resmon.exe"                                                               status={t("Resource Monitor")}       onRun={runTool} />
        </Card>

        {/* Environment Variables */}
        <Card>
          <GroupTitle color={ss.badgeOk} icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>}>
            Environment Variables
          </GroupTitle>
          <FixBtn label="List All Env Vars"      cmd="Get-ChildItem Env: | Sort-Object Name | Format-Table Name,Value -AutoSize" status={t("List All Env Vars")}     onRun={runTool} />
          <FixBtn label="View PATH Variable"     cmd="$env:PATH -split ';' | Format-List"                                       status={t("View PATH Variable")}     onRun={runTool} />
          <FixBtn label="Refresh Env Vars"       cmd="$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')" status={t("Refresh Env Vars")} onRun={runTool} />
          <FixBtn label="Open Env Vars Editor"   cmd="rundll32.exe sysdm.cpl,EditEnvironmentVariables"                          status={t("Open Env Vars Editor")}   onRun={runTool} />
        </Card>

        {/* Windows Features */}
        <Card>
          <GroupTitle color={ss.badgeWarn} icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14.5l3 3-3 3M14 17.5h3"/></svg>}>
            Windows Features
          </GroupTitle>
          <FixBtn label="List Optional Features" cmd="Get-WindowsOptionalFeature -Online | Where State -eq 'Enabled' | Select FeatureName | Sort FeatureName" status={t("List Optional Features")} onRun={runTool} />
          <FixBtn label="Enable .NET 3.5"        cmd="Enable-WindowsOptionalFeature -Online -FeatureName 'NetFx3' -All"        status={t("Enable .NET 3.5")}        onRun={runTool} variant="warning" />
          <FixBtn label="Enable Telnet Client"   cmd="Enable-WindowsOptionalFeature -Online -FeatureName 'TelnetClient'"       status={t("Enable Telnet Client")}   onRun={runTool} />
          <FixBtn label="Enable Hyper-V"         cmd="Enable-WindowsOptionalFeature -Online -FeatureName 'Microsoft-Hyper-V-All' -All" status={t("Enable Hyper-V")} onRun={runTool} variant="warning" />
          <FixBtn label="Enable WSL"             cmd="wsl --install"                                                            status={t("Enable WSL")}             onRun={runTool} variant="warning" />
          <FixBtn label="Open Features Wizard"   cmd="optionalfeatures.exe"                                                     status={t("Open Features Wizard")}   onRun={runTool} />
        </Card>

        {/* System Tools */}
        <Card>
          <GroupTitle color={ss.ledRed} icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>}>
            System Tools
          </GroupTitle>
          <FixBtn label="System Configuration"  cmd="msconfig.exe"                                                              status={t("System Configuration")}  onRun={runTool} />
          <FixBtn label="Computer Management"   cmd="compmgmt.msc"                                                              status={t("Computer Management")}   onRun={runTool} />
          <FixBtn label="Device Manager"        cmd="devmgmt.msc"                                                               status={t("Device Manager")}        onRun={runTool} />
          <FixBtn label="Disk Management"       cmd="diskmgmt.msc"                                                              status={t("Disk Management")}       onRun={runTool} />
          <FixBtn label="Services Console"      cmd="services.msc"                                                              status={t("Services Console")}      onRun={runTool} />
          <FixBtn label="Reliability Monitor"   cmd="perfmon /rel"                                                              status={t("Reliability Monitor")}   onRun={runTool} />
        </Card>
      </div>
    </div>
  );
}
