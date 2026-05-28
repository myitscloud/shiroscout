import { useCallback, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

type ToolStatus = "idle" | "running" | "done" | "error";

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
        padding: 12,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function GroupTitle({
  children,
  color,
  icon,
}: {
  children: React.ReactNode;
  color?: string;
  icon: React.ReactNode;
}) {
  return (
    <div
      style={{
        fontSize: 10,
        fontWeight: 600,
        color: color ?? ss.textSecondary,
        textTransform: "uppercase",
        letterSpacing: ".07em",
        marginBottom: 8,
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

function FixBtn({
  label,
  cmd,
  status,
  onRun,
  variant = "default",
}: {
  label: string;
  cmd: string;
  status: ToolStatus;
  onRun: (l: string, c: string) => void;
  variant?: "default" | "success" | "warning" | "danger";
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone = status === "done";
  const hoverMap = {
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
  const hc = hoverMap[variant];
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
        background: isRunning
          ? ss.bgActive
          : isDone
            ? ss.badgeOkBg
            : hov
              ? hc.bg
              : ss.bgRaised,
        border: `1px solid ${isRunning ? ss.accentBlueBorder : isDone ? "rgba(63,185,80,.35)" : hov ? hc.border : ss.border}`,
        borderRadius: 6,
        fontSize: 11,
        cursor: isRunning ? "wait" : "pointer",
        color: isRunning
          ? ss.accentBlue
          : isDone
            ? ss.badgeOk
            : hov
              ? hc.color
              : ss.textSecondary,
        transition: "all .12s",
        fontFamily: ss.fontUI,
      }}
    >
      {isRunning ? (
        <svg
          fill="none"
          height="11"
          stroke={ss.accentBlue}
          strokeWidth="2.5"
          style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}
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
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="11"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : (
        <svg
          fill="none"
          height="11"
          stroke="currentColor"
          strokeWidth="2"
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="11"
        >
          <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
      )}
      {label}
    </button>
  );
}

export default function Advanced() {
  const { addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      setTools((p) => ({ ...p, [label]: "running" }));
      addLog("log-info", `[ADV] ${label}: ${cmd.substring(0, 55)}…`);
      await new Promise((r) => setTimeout(r, 1200 + Math.random() * 600));
      setTools((p) => ({ ...p, [label]: "done" }));
      addLog("log-ok", `[OK] ${label} completed`);
      setTimeout(() => setTools((p) => ({ ...p, [label]: "idle" })), 4000);
    },
    [addLog]
  );

  const t = (name: string): ToolStatus => tools[name] ?? "idle";

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      <div style={{ marginBottom: 14 }}>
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
            <line x1="4" x2="4" y1="21" y2="14" />
            <line x1="4" x2="4" y1="10" y2="3" />
            <line x1="12" x2="12" y1="21" y2="12" />
            <line x1="12" x2="12" y1="8" y2="3" />
            <line x1="20" x2="20" y1="21" y2="16" />
            <line x1="20" x2="20" y1="12" y2="3" />
            <line x1="1" x2="7" y1="14" y2="14" />
            <line x1="9" x2="15" y1="8" y2="8" />
            <line x1="17" x2="23" y1="16" y2="16" />
          </svg>
          Advanced Tools
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Registry, activation, performance, environment variables, and advanced
          repair
        </div>
      </div>

      <div
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}
      >
        {/* Registry */}
        <Card>
          <GroupTitle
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
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            }
          >
            Registry
          </GroupTitle>
          <FixBtn
            cmd="reg export HKLM C:\\RegBackup_HKLM.reg /y"
            label="Backup Registry"
            onRun={runTool}
            status={t("Backup Registry")}
            variant="success"
          />
          <FixBtn
            cmd="reg delete 'HKCU\\Software\\Microsoft\\Windows\\Shell' /va /f; Stop-Process explorer; Start-Process explorer"
            label="Fix Desktop Icons"
            onRun={runTool}
            status={t("Fix Desktop Icons")}
          />
          <FixBtn
            cmd="reg delete 'HKCU\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}' /f"
            label="Fix Right-Click Menu"
            onRun={runTool}
            status={t("Fix Right-Click Menu")}
          />
          <FixBtn
            cmd="ie4uinit.exe -show; taskkill /IM explorer.exe /F; del /A /Q '%localappdata%\\IconCache.db'; Start-Process explorer"
            label="Rebuild Icon Cache"
            onRun={runTool}
            status={t("Rebuild Icon Cache")}
          />
          <FixBtn
            cmd="reg add 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' /v EnableLUA /t REG_DWORD /d 1 /f"
            label="Enable UAC"
            onRun={runTool}
            status={t("Enable UAC")}
            variant="warning"
          />
          <FixBtn
            cmd="reg delete 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU' /va /f"
            label="Clear Run History"
            onRun={runTool}
            status={t("Clear Run History")}
          />
        </Card>

        {/* Windows Activation */}
        <Card>
          <GroupTitle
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
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <polyline points="9 12 11 14 15 10" />
              </svg>
            }
          >
            Windows Activation
          </GroupTitle>
          <FixBtn
            cmd="slmgr /xpr"
            label="Check Activation"
            onRun={runTool}
            status={t("Check Activation")}
          />
          <FixBtn
            cmd="slmgr /dlv"
            label="View License Info"
            onRun={runTool}
            status={t("View License Info")}
          />
          <FixBtn
            cmd="slmgr /ato"
            label="Trigger Activation"
            onRun={runTool}
            status={t("Trigger Activation")}
            variant="success"
          />
          <FixBtn
            cmd="(Get-WmiObject -query 'select * from SoftwareLicensingService').OA3xOriginalProductKey"
            label="View Product Key"
            onRun={runTool}
            status={t("View Product Key")}
          />
          <FixBtn
            cmd="msdt.exe -id WindowsActivationDiagnostic"
            label="Activation Troubleshooter"
            onRun={runTool}
            status={t("Activation Troubleshooter")}
          />
          <FixBtn
            cmd="slmgr /cpky"
            label="Remove Product Key"
            onRun={runTool}
            status={t("Remove Product Key")}
            variant="danger"
          />
        </Card>

        {/* Performance */}
        <Card>
          <GroupTitle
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
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
            }
          >
            Performance
          </GroupTitle>
          <FixBtn
            cmd="powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"
            label="Set High Performance"
            onRun={runTool}
            status={t("Set High Performance")}
            variant="success"
          />
          <FixBtn
            cmd="powercfg /energy /output C:\\PowerReport.html; Start-Process C:\\PowerReport.html"
            label="Power Diagnostics"
            onRun={runTool}
            status={t("Power Diagnostics")}
          />
          <FixBtn
            cmd="reg add 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects' /v VisualFXSetting /t REG_DWORD /d 2 /f"
            label="Disable Visual Effects"
            onRun={runTool}
            status={t("Disable Visual Effects")}
          />
          <FixBtn
            cmd="SystemPropertiesPerformance.exe"
            label="Adjust for Performance"
            onRun={runTool}
            status={t("Adjust for Performance")}
          />
          <FixBtn
            cmd="RamMap.exe -Ew"
            label="Clear Standby Memory"
            onRun={runTool}
            status={t("Clear Standby Memory")}
          />
          <FixBtn
            cmd="resmon.exe"
            label="Resource Monitor"
            onRun={runTool}
            status={t("Resource Monitor")}
          />
        </Card>

        {/* Environment Variables */}
        <Card>
          <GroupTitle
            color={ss.badgeOk}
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
            Environment Variables
          </GroupTitle>
          <FixBtn
            cmd="Get-ChildItem Env: | Sort-Object Name | Format-Table Name,Value -AutoSize"
            label="List All Env Vars"
            onRun={runTool}
            status={t("List All Env Vars")}
          />
          <FixBtn
            cmd="$env:PATH -split ';' | Format-List"
            label="View PATH Variable"
            onRun={runTool}
            status={t("View PATH Variable")}
          />
          <FixBtn
            cmd="$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')"
            label="Refresh Env Vars"
            onRun={runTool}
            status={t("Refresh Env Vars")}
          />
          <FixBtn
            cmd="rundll32.exe sysdm.cpl,EditEnvironmentVariables"
            label="Open Env Vars Editor"
            onRun={runTool}
            status={t("Open Env Vars Editor")}
          />
        </Card>

        {/* Windows Features */}
        <Card>
          <GroupTitle
            color={ss.badgeWarn}
            icon={
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <rect height="7" rx="1" width="7" x="3" y="3" />
                <rect height="7" rx="1" width="7" x="14" y="3" />
                <rect height="7" rx="1" width="7" x="3" y="14" />
                <path d="M17.5 14.5l3 3-3 3M14 17.5h3" />
              </svg>
            }
          >
            Windows Features
          </GroupTitle>
          <FixBtn
            cmd="Get-WindowsOptionalFeature -Online | Where State -eq 'Enabled' | Select FeatureName | Sort FeatureName"
            label="List Optional Features"
            onRun={runTool}
            status={t("List Optional Features")}
          />
          <FixBtn
            cmd="Enable-WindowsOptionalFeature -Online -FeatureName 'NetFx3' -All"
            label="Enable .NET 3.5"
            onRun={runTool}
            status={t("Enable .NET 3.5")}
            variant="warning"
          />
          <FixBtn
            cmd="Enable-WindowsOptionalFeature -Online -FeatureName 'TelnetClient'"
            label="Enable Telnet Client"
            onRun={runTool}
            status={t("Enable Telnet Client")}
          />
          <FixBtn
            cmd="Enable-WindowsOptionalFeature -Online -FeatureName 'Microsoft-Hyper-V-All' -All"
            label="Enable Hyper-V"
            onRun={runTool}
            status={t("Enable Hyper-V")}
            variant="warning"
          />
          <FixBtn
            cmd="wsl --install"
            label="Enable WSL"
            onRun={runTool}
            status={t("Enable WSL")}
            variant="warning"
          />
          <FixBtn
            cmd="optionalfeatures.exe"
            label="Open Features Wizard"
            onRun={runTool}
            status={t("Open Features Wizard")}
          />
        </Card>

        {/* System Tools */}
        <Card>
          <GroupTitle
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
                <circle cx="12" cy="12" r="10" />
                <line x1="12" x2="12" y1="8" y2="12" />
                <line x1="12" x2="12.01" y1="16" y2="16" />
              </svg>
            }
          >
            System Tools
          </GroupTitle>
          <FixBtn
            cmd="msconfig.exe"
            label="System Configuration"
            onRun={runTool}
            status={t("System Configuration")}
          />
          <FixBtn
            cmd="compmgmt.msc"
            label="Computer Management"
            onRun={runTool}
            status={t("Computer Management")}
          />
          <FixBtn
            cmd="devmgmt.msc"
            label="Device Manager"
            onRun={runTool}
            status={t("Device Manager")}
          />
          <FixBtn
            cmd="diskmgmt.msc"
            label="Disk Management"
            onRun={runTool}
            status={t("Disk Management")}
          />
          <FixBtn
            cmd="services.msc"
            label="Services Console"
            onRun={runTool}
            status={t("Services Console")}
          />
          <FixBtn
            cmd="perfmon /rel"
            label="Reliability Monitor"
            onRun={runTool}
            status={t("Reliability Monitor")}
          />
        </Card>
      </div>
    </div>
  );
}
