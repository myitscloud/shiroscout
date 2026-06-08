import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { useTrackPs } from "@/hooks/use-track-ps";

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

type AdvBtnVariant = "default" | "success" | "warning" | "danger";

const ADV_BTN_HOVER: Record<
  AdvBtnVariant,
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

const RISK_DOT: Record<AdvBtnVariant, string> = {
  default: "#6e7681",
  success: ss.ledGreen,
  warning: ss.ledYellow,
  danger: ss.ledRed,
};

const RISK_LABEL: Record<AdvBtnVariant, string> = {
  default: "LOW RISK",
  success: "SAFE",
  warning: "CAUTION",
  danger: "HIGH RISK",
};

function FixBtnIcon({ status }: { status: ToolStatus }) {
  if (status === "running") {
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
  if (status === "done") {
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
  if (status === "error") {
    return (
      <svg
        fill="none"
        height="11"
        stroke={ss.badgeErr}
        strokeWidth="2.5"
        style={{ flexShrink: 0 }}
        viewBox="0 0 24 24"
        width="11"
      >
        <title>Error</title>
        <line x1="18" x2="6" y1="6" y2="18" />
        <line x1="6" x2="18" y1="6" y2="18" />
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

function FixBtn({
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
  variant?: AdvBtnVariant;
  info?: string;
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const hc = ADV_BTN_HOVER[variant];

  let btnBg: string = ss.bgRaised;
  let btnBorder: string = ss.border;
  let btnColor: string = ss.textSecondary;
  if (isRunning) {
    btnBg = ss.bgActive;
    btnBorder = ss.accentBlueBorder;
    btnColor = ss.accentBlue;
  } else if (status === "done") {
    btnBg = ss.badgeOkBg;
    btnBorder = "rgba(63,185,80,.35)";
    btnColor = ss.badgeOk;
  } else if (status === "error") {
    btnBg = ss.badgeErrBg;
    btnBorder = "rgba(248,81,73,.35)";
    btnColor = ss.badgeErr;
  } else if (hov) {
    btnBg = hc.bg;
    btnBorder = hc.border;
    btnColor = hc.color;
  }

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
        background: btnBg,
        borderTop: `1px solid ${btnBorder}`,
        borderRight: `1px solid ${btnBorder}`,
        borderBottom: `1px solid ${btnBorder}`,
        borderLeft: `3px solid ${RISK_DOT[variant]}`,
        borderRadius: 6,
        fontSize: 11,
        cursor: isRunning ? "wait" : "pointer",
        color: btnColor,
        transition: "all .12s",
        textAlign: "left",
        fontFamily: ss.fontUI,
      }}
      type="button"
    >
      <FixBtnIcon status={status} />
      <span style={{ flex: 1 }}>{label}</span>
      {info && <InfoDot info={info} />}
    </button>
  );
}

export default function Advanced() {
  const { pcName, addLog } = useEnvironment();

  // Reset tool states when hostname changes (new target PC)
  useEffect(() => {
    setTools({});
  }, [pcName]);
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const trackPs = useTrackPs({ page: "advanced", timeoutSecs: 30 });

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      setTools((p) => ({ ...p, [label]: "running" }));
      addLog("log-info", `[ADV] ${label}: ${cmd.slice(0, 55)}…`);
      try {
        const result = await trackPs(cmd);
        if (result.success) {
          setTools((p) => ({ ...p, [label]: "done" }));
          addLog("log-ok", `[OK] ${label} completed`);
        } else {
          setTools((p) => ({ ...p, [label]: "error" }));
          addLog(
            "log-err",
            `[ERR] ${label}: ${result.stderr?.split("\n")[0] || "Command failed"}`
          );
        }
      } catch (err) {
        setTools((p) => ({ ...p, [label]: "error" }));
        addLog(
          "log-err",
          `[ERR] ${label}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    },
    [addLog]
  );

  const runBatch = useCallback(
    async (label: string, commands: { label: string; cmd: string }[]) => {
      const batchLabel = `${label} — Run All (${commands.length})`;
      const script = [
        `Write-Output "=== ${label} Batch Started ==="`,
        ...commands.map(
          (c) =>
            `Write-Output "--- ${c.label} ---"\ntry { ${c.cmd} } catch { Write-Output "FAILED: $_" }`
        ),
        `Write-Output "=== Batch Complete ==="`,
      ].join("\n");
      addLog("log-info", `[ADV] ${batchLabel}`);
      setTools((p) => ({ ...p, [batchLabel]: "running" }));
      try {
        const result = await trackPs(script);
        if (result.success) {
          setTools((p) => ({ ...p, [batchLabel]: "done" }));
          addLog("log-ok", `[OK] ${batchLabel} completed`);
        } else {
          setTools((p) => ({ ...p, [batchLabel]: "error" }));
          addLog(
            "log-err",
            `[ERR] ${batchLabel}: ${result.stderr?.split("\n")[0] || "Command failed"}`
          );
        }
      } catch (err) {
        setTools((p) => ({ ...p, [batchLabel]: "error" }));
        addLog(
          "log-err",
          `[ERR] ${batchLabel}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
      setTimeout(() => setTools((p) => ({ ...p, [batchLabel]: "idle" })), 4000);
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
            <title>Advanced Tools</title>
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
          repair · colored left border = risk level
        </div>
      </div>

      {/* Risk legend */}
      <div
        style={{ display: "flex", gap: 14, marginBottom: 12, paddingLeft: 2, alignItems: "center" }}
      >
        {(["success", "warning", "danger"] as AdvBtnVariant[]).map((v) => (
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
            border: `1px solid ${Object.values(tools).some(s => s === "done" || s === "error") ? ss.accentBlueBorder : ss.border}`,
            borderRadius: 5,
            padding: "4px 10px",
            fontSize: 10,
            color: Object.values(tools).some(s => s === "done" || s === "error") ? ss.accentBlue : ss.textMuted,
            cursor: Object.values(tools).some(s => s === "done" || s === "error") ? "pointer" : "default",
            fontFamily: ss.fontUI,
            whiteSpace: "nowrap",
            opacity: Object.values(tools).some(s => s === "done" || s === "error") ? 1 : 0.5,
          }}
        >
          <svg fill="none" height="10" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="10">
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
          </svg>
          Reset Session
        </button>
        <InfoDot info="Green ✓ markers show which tools you have already run this session. They reset automatically when you switch target PCs. Click Reset Session to manually clear all markers." />
      </div>

      <div
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}
      >
        {/* Registry */}
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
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
                  <title>Registry</title>
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
              }
            >
              Registry
            </GroupTitle>
            <button
              onClick={() => runBatch("Registry", [
                { label: "Backup Registry", cmd: "reg export HKLM C:\\RegBackup_HKLM.reg /y" },
                { label: "Fix Desktop Icons", cmd: "reg delete 'HKCU\\Software\\Microsoft\\Windows\\Shell' /va /f; Stop-Process explorer; Start-Process explorer" },
                { label: "Fix Right-Click Menu", cmd: "reg delete 'HKCU\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}' /f" },
                { label: "Rebuild Icon Cache", cmd: "Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue; Remove-Item -Path '$env:LOCALAPPDATA\\IconCache.db' -Force -ErrorAction SilentlyContinue; Start-Process explorer" },
                { label: "Enable UAC", cmd: "reg add 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' /v EnableLUA /t REG_DWORD /d 1 /f" },
                { label: "Clear Run History", cmd: "reg delete 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU' /va /f" },
              ])}
              style={{
                fontSize: 10,
                padding: "3px 9px",
                borderRadius: 4,
                background: ss.bgActive,
                border: `1px solid ${ss.border}`,
                color: ss.textMuted,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                whiteSpace: "nowrap",
              }}
              title="Run all 6 items as a single script"
            >
              ▶▶ Run All (6)
            </button>
          </div>
          <FixBtn
            cmd="reg export HKLM C:\\RegBackup_HKLM.reg /y"
            info="Exports the entire HKEY_LOCAL_MACHINE hive to C:\RegBackup_HKLM.reg. Creates a restore point for the registry. Run before making registry changes."
            label="Backup Registry"
            onRun={runTool}
            status={t("Backup Registry")}
            variant="success"
          />
          <FixBtn
            cmd="reg delete 'HKCU\\Software\\Microsoft\\Windows\\Shell' /va /f; Stop-Process explorer; Start-Process explorer"
            info="Clears desktop shell settings from the registry and restarts Explorer. Fixes misplaced, invisible, or duplicate desktop icons."
            label="Fix Desktop Icons"
            onRun={runTool}
            status={t("Fix Desktop Icons")}
            variant="success"
          />
          <FixBtn
            cmd="reg delete 'HKCU\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}' /f"
            info="Removes the registry key that forces the modern Windows 11 right-click menu. Restores the legacy full context menu immediately without a reboot."
            label="Fix Right-Click Menu"
            onRun={runTool}
            status={t("Fix Right-Click Menu")}
            variant="success"
          />
          <FixBtn
            cmd="Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue; Remove-Item -Path '$env:LOCALAPPDATA\\IconCache.db' -Force -ErrorAction SilentlyContinue; Start-Process explorer"
            info="Stops Explorer, deletes the icon cache database, then restarts Explorer. Fixes broken, blank, or incorrectly displayed application icons."
            label="Rebuild Icon Cache"
            onRun={runTool}
            status={t("Rebuild Icon Cache")}
            variant="success"
          />
          <FixBtn
            cmd="reg add 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' /v EnableLUA /t REG_DWORD /d 1 /f"
            info="Re-enables User Account Control (UAC) via registry. A reboot is required to take effect. Use after a third-party tool or script disabled UAC."
            label="Enable UAC"
            onRun={runTool}
            status={t("Enable UAC")}
            variant="warning"
          />
          <FixBtn
            cmd="reg delete 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU' /va /f"
            info="Clears the list of recently typed commands from the Win+R Run dialog. Safe and instant. Useful for privacy or resolving Run dialog issues."
            label="Clear Run History"
            onRun={runTool}
            status={t("Clear Run History")}
            variant="success"
          />
        </Card>

        {/* Windows Activation */}
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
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
                  <title>Activation</title>
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <polyline points="9 12 11 14 15 10" />
                </svg>
              }
            >
              Windows Activation
            </GroupTitle>
            <button
              onClick={() => runBatch("Windows Activation", [
                { label: "Check Activation", cmd: "slmgr /xpr" },
                { label: "View License Info", cmd: "slmgr /dlv" },
                { label: "Trigger Activation", cmd: "slmgr /ato" },
                { label: "View Product Key", cmd: "(Get-WmiObject -query 'select * from SoftwareLicensingService').OA3xOriginalProductKey" },
                { label: "Activation Troubleshooter", cmd: "Start-Process msdt.exe -ArgumentList '-id WindowsActivationDiagnostic'" },
                { label: "Remove Product Key", cmd: "slmgr /cpky" },
              ])}
              style={{
                fontSize: 10,
                padding: "3px 9px",
                borderRadius: 4,
                background: ss.bgActive,
                border: `1px solid ${ss.border}`,
                color: ss.textMuted,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                whiteSpace: "nowrap",
              }}
              title="Run all 6 items as a single script"
            >
              ▶▶ Run All (6)
            </button>
          </div>
          <FixBtn
            cmd="slmgr /xpr"
            info="Displays a dialog showing whether Windows is permanently activated or shows the activation expiry date. Read-only check, makes no changes."
            label="Check Activation"
            onRun={runTool}
            status={t("Check Activation")}
            variant="success"
          />
          <FixBtn
            cmd="slmgr /dlv"
            info="Displays detailed licensing info: edition, activation type, product key channel, partial product key, and license status. Read-only."
            label="View License Info"
            onRun={runTool}
            status={t("View License Info")}
            variant="success"
          />
          <FixBtn
            cmd="slmgr /ato"
            info="Contacts Microsoft activation servers to activate or re-activate Windows. Requires internet and a valid product key. May change the license state."
            label="Trigger Activation"
            onRun={runTool}
            status={t("Trigger Activation")}
            variant="success"
          />
          <FixBtn
            cmd="(Get-WmiObject -query 'select * from SoftwareLicensingService').OA3xOriginalProductKey"
            info="Reads the OEM product key embedded in UEFI firmware (OA3). Only works on OEM machines. Output appears in the activity log."
            label="View Product Key"
            onRun={runTool}
            status={t("View Product Key")}
            variant="success"
          />
          <FixBtn
            cmd="Start-Process msdt.exe -ArgumentList '-id WindowsActivationDiagnostic'"
            info="Opens the built-in Windows Activation troubleshooter wizard. Guides through common activation problems including network and server issues."
            label="Activation Troubleshooter"
            onRun={runTool}
            status={t("Activation Troubleshooter")}
            variant="success"
          />
          <FixBtn
            cmd="slmgr /cpky"
            info="Removes the product key from the registry to prevent theft or extraction. The machine stays activated. Irreversible without re-entering the key."
            label="Remove Product Key"
            onRun={runTool}
            status={t("Remove Product Key")}
            variant="danger"
          />
        </Card>

        {/* Performance */}
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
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
                  <title>Performance</title>
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
              }
            >
              Performance
            </GroupTitle>
            <button
              onClick={() => runBatch("Performance", [
                { label: "Set High Performance", cmd: "powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c" },
                { label: "Power Diagnostics", cmd: "powercfg /energy /output C:\\PowerReport.html; Start-Process C:\\PowerReport.html" },
                { label: "Disable Visual Effects", cmd: "reg add 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects' /v VisualFXSetting /t REG_DWORD /d 2 /f" },
                { label: "Adjust for Performance", cmd: "Start-Process SystemPropertiesPerformance.exe" },
                { label: "Clear Standby Memory", cmd: "Start-Process RamMap.exe -ArgumentList '-Ew'" },
                { label: "Resource Monitor", cmd: "Start-Process resmon" },
              ])}
              style={{
                fontSize: 10,
                padding: "3px 9px",
                borderRadius: 4,
                background: ss.bgActive,
                border: `1px solid ${ss.border}`,
                color: ss.textMuted,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                whiteSpace: "nowrap",
              }}
              title="Run all 6 items as a single script"
            >
              ▶▶ Run All (6)
            </button>
          </div>
          <FixBtn
            cmd="powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"
            info="Activates the High Performance power plan, disabling CPU throttling and core parking. Increases responsiveness. Reduces battery life on laptops."
            label="Set High Performance"
            onRun={runTool}
            status={t("Set High Performance")}
            variant="success"
          />
          <FixBtn
            cmd="powercfg /energy /output C:\\PowerReport.html; Start-Process C:\\PowerReport.html"
            info="Runs a 60-second power trace and generates an HTML report at C:\PowerReport.html. Identifies battery drain, sleep failure, and efficiency issues."
            label="Power Diagnostics"
            onRun={runTool}
            status={t("Power Diagnostics")}
            variant="success"
          />
          <FixBtn
            cmd="reg add 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects' /v VisualFXSetting /t REG_DWORD /d 2 /f"
            info="Sets Windows visual effects to 'Adjust for best performance', disabling animations and shadows. Improves responsiveness on low-spec hardware."
            label="Disable Visual Effects"
            onRun={runTool}
            status={t("Disable Visual Effects")}
            variant="success"
          />
          <FixBtn
            cmd="Start-Process SystemPropertiesPerformance.exe"
            info="Opens the Performance Options dialog where you can manually choose which visual effects to enable or disable. Non-destructive UI tool."
            label="Adjust for Performance"
            onRun={runTool}
            status={t("Adjust for Performance")}
            variant="success"
          />
          <FixBtn
            cmd="Start-Process RamMap.exe -ArgumentList '-Ew'"
            info="Runs Sysinternals RAMMap to empty the standby memory list, reclaiming RAM held by the kernel for recently unused files. Requires RAMMap.exe on PATH."
            label="Clear Standby Memory"
            onRun={runTool}
            status={t("Clear Standby Memory")}
            variant="success"
          />
          <FixBtn
            cmd="Start-Process resmon"
            info="Opens Resource Monitor showing real-time CPU, memory, disk, and network usage per process. Useful for identifying what is consuming resources."
            label="Resource Monitor"
            onRun={runTool}
            status={t("Resource Monitor")}
            variant="success"
          />
        </Card>

        {/* Environment Variables */}
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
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
                  <title>Environment Variables</title>
                  <polyline points="4 17 10 11 4 5" />
                  <line x1="12" x2="20" y1="19" y2="19" />
                </svg>
              }
            >
              Environment Variables
            </GroupTitle>
            <button
              onClick={() => runBatch("Environment Variables", [
                { label: "List All Env Vars", cmd: "Get-ChildItem Env: | Sort-Object Name | Format-Table Name,Value -AutoSize" },
                { label: "View PATH Variable", cmd: "$env:PATH -split ';' | Format-List" },
                { label: "Refresh Env Vars", cmd: "$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')" },
                { label: "Open Env Vars Editor", cmd: "Start-Process rundll32.exe -ArgumentList 'sysdm.cpl,EditEnvironmentVariables'" },
              ])}
              style={{
                fontSize: 10,
                padding: "3px 9px",
                borderRadius: 4,
                background: ss.bgActive,
                border: `1px solid ${ss.border}`,
                color: ss.textMuted,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                whiteSpace: "nowrap",
              }}
              title="Run all 4 items as a single script"
            >
              ▶▶ Run All (4)
            </button>
          </div>
          <FixBtn
            cmd="Get-ChildItem Env: | Sort-Object Name | Format-Table Name,Value -AutoSize"
            info="Outputs all current environment variables (system + user + process) sorted alphabetically. Results appear in the activity log. Read-only."
            label="List All Env Vars"
            onRun={runTool}
            status={t("List All Env Vars")}
            variant="success"
          />
          <FixBtn
            cmd="$env:PATH -split ';' | Format-List"
            info="Splits the PATH environment variable and lists each entry on its own line for easy reading. Useful for diagnosing missing tool paths."
            label="View PATH Variable"
            onRun={runTool}
            status={t("View PATH Variable")}
            variant="success"
          />
          <FixBtn
            cmd="$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')"
            info="Rebuilds the session PATH by merging the Machine and User PATH registry values. Picks up changes made by installers without requiring a logoff."
            label="Refresh Env Vars"
            onRun={runTool}
            status={t("Refresh Env Vars")}
            variant="warning"
          />
          <FixBtn
            cmd="Start-Process rundll32.exe -ArgumentList 'sysdm.cpl,EditEnvironmentVariables'"
            info="Opens the System Properties Environment Variables editor dialog. Use to permanently add, edit, or remove user and system environment variables."
            label="Open Env Vars Editor"
            onRun={runTool}
            status={t("Open Env Vars Editor")}
            variant="success"
          />
        </Card>

        {/* Windows Features */}
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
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
                  <title>Windows Features</title>
                  <rect height="7" rx="1" width="7" x="3" y="3" />
                  <rect height="7" rx="1" width="7" x="14" y="3" />
                  <rect height="7" rx="1" width="7" x="3" y="14" />
                  <path d="M17.5 14.5l3 3-3 3M14 17.5h3" />
                </svg>
              }
            >
              Windows Features
            </GroupTitle>
            <button
              onClick={() => runBatch("Windows Features", [
                { label: "List Optional Features", cmd: "Get-WindowsOptionalFeature -Online | Where State -eq 'Enabled' | Select FeatureName | Sort FeatureName" },
                { label: "Enable .NET 3.5", cmd: "Enable-WindowsOptionalFeature -Online -FeatureName 'NetFx3' -All" },
                { label: "Enable Telnet Client", cmd: "Enable-WindowsOptionalFeature -Online -FeatureName 'TelnetClient'" },
                { label: "Enable Hyper-V", cmd: "Enable-WindowsOptionalFeature -Online -FeatureName 'Microsoft-Hyper-V-All' -All" },
                { label: "Enable WSL", cmd: "Start-Process wsl -ArgumentList '--install' -Verb RunAs" },
                { label: "Open Features Wizard", cmd: "Start-Process optionalfeatures.exe" },
              ])}
              style={{
                fontSize: 10,
                padding: "3px 9px",
                borderRadius: 4,
                background: ss.bgActive,
                border: `1px solid ${ss.border}`,
                color: ss.textMuted,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                whiteSpace: "nowrap",
              }}
              title="Run all 6 items as a single script"
            >
              ▶▶ Run All (6)
            </button>
          </div>
          <FixBtn
            cmd="Get-WindowsOptionalFeature -Online | Where State -eq 'Enabled' | Select FeatureName | Sort FeatureName"
            info="Lists all currently enabled Windows Optional Features. Read-only. Use to audit what is installed before enabling or disabling features."
            label="List Optional Features"
            onRun={runTool}
            status={t("List Optional Features")}
            variant="success"
          />
          <FixBtn
            cmd="Enable-WindowsOptionalFeature -Online -FeatureName 'NetFx3' -All"
            info="Installs the .NET Framework 3.5 (includes 2.0 and 3.0). Required by some legacy applications. May prompt for Windows installation media. Takes 1-5 minutes."
            label="Enable .NET 3.5"
            onRun={runTool}
            status={t("Enable .NET 3.5")}
            variant="warning"
          />
          <FixBtn
            cmd="Enable-WindowsOptionalFeature -Online -FeatureName 'TelnetClient'"
            info="Installs the Telnet client for testing raw TCP port connectivity (e.g. telnet host 25). Lightweight, instant install. Telnet is unencrypted — use only for diagnostics."
            label="Enable Telnet Client"
            onRun={runTool}
            status={t("Enable Telnet Client")}
            variant="success"
          />
          <FixBtn
            cmd="Enable-WindowsOptionalFeature -Online -FeatureName 'Microsoft-Hyper-V-All' -All"
            info="Enables Hyper-V hypervisor and management tools. Requires a reboot. Incompatible with some third-party virtualization software. Only for Pro/Enterprise editions."
            label="Enable Hyper-V"
            onRun={runTool}
            status={t("Enable Hyper-V")}
            variant="warning"
          />
          <FixBtn
            cmd="Start-Process wsl -ArgumentList '--install' -Verb RunAs"
            info="Installs Windows Subsystem for Linux with the default Ubuntu distribution. Requires a reboot and internet access. Takes 3-10 minutes."
            label="Enable WSL"
            onRun={runTool}
            status={t("Enable WSL")}
            variant="warning"
          />
          <FixBtn
            cmd="Start-Process optionalfeatures.exe"
            info="Opens the Turn Windows Features On or Off wizard. Use to enable or disable any optional Windows component via a checkbox UI."
            label="Open Features Wizard"
            onRun={runTool}
            status={t("Open Features Wizard")}
            variant="success"
          />
        </Card>

        {/* System Tools */}
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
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
                  <title>System Tools</title>
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" x2="12" y1="8" y2="12" />
                  <line x1="12" x2="12.01" y1="16" y2="16" />
                </svg>
              }
            >
              System Tools
            </GroupTitle>
            <button
              onClick={() => runBatch("System Tools", [
                { label: "System Configuration", cmd: "Start-Process msconfig.exe" },
                { label: "Computer Management", cmd: "Start-Process compmgmt.msc" },
                { label: "Device Manager", cmd: "Start-Process devmgmt.msc" },
                { label: "Disk Management", cmd: "Start-Process diskmgmt.msc" },
                { label: "Services Console", cmd: "Start-Process services.msc" },
                { label: "Reliability Monitor", cmd: "Start-Process perfmon -ArgumentList '/rel'" },
              ])}
              style={{
                fontSize: 10,
                padding: "3px 9px",
                borderRadius: 4,
                background: ss.bgActive,
                border: `1px solid ${ss.border}`,
                color: ss.textMuted,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                whiteSpace: "nowrap",
              }}
              title="Run all 6 items as a single script"
            >
              ▶▶ Run All (6)
            </button>
          </div>
          <FixBtn
            cmd="Start-Process msconfig.exe"
            info="Opens System Configuration (MSConfig) for managing startup programs, boot options, services, and safe mode settings. Changes take effect after reboot."
            label="System Configuration"
            onRun={runTool}
            status={t("System Configuration")}
            variant="success"
          />
          <FixBtn
            cmd="Start-Process compmgmt.msc"
            info="Opens Computer Management — a unified console for Device Manager, Disk Management, Event Viewer, Shared Folders, Local Users and Groups, and Services."
            label="Computer Management"
            onRun={runTool}
            status={t("Computer Management")}
            variant="success"
          />
          <FixBtn
            cmd="Start-Process devmgmt.msc"
            info="Opens Device Manager to view hardware, update or roll back drivers, disable devices, and check for hardware conflicts and error codes."
            label="Device Manager"
            onRun={runTool}
            status={t("Device Manager")}
            variant="success"
          />
          <FixBtn
            cmd="Start-Process diskmgmt.msc"
            info="Opens Disk Management for viewing partitions, initializing new disks, assigning drive letters, formatting volumes, and creating/deleting partitions."
            label="Disk Management"
            onRun={runTool}
            status={t("Disk Management")}
            variant="success"
          />
          <FixBtn
            cmd="Start-Process services.msc"
            info="Opens the Services console to start, stop, restart, and configure Windows services and their startup type (Automatic, Manual, Disabled)."
            label="Services Console"
            onRun={runTool}
            status={t("Services Console")}
            variant="success"
          />
          <FixBtn
            cmd="Start-Process perfmon -ArgumentList '/rel'"
            info="Opens the Reliability Monitor — a timeline of system events, application crashes, and Windows failures. Use to trace when issues started occurring."
            label="Reliability Monitor"
            onRun={runTool}
            status={t("Reliability Monitor")}
            variant="success"
          />
        </Card>

        {/* Disk Tools */}
        <Card>
          <GroupTitle
            color={ss.ledGreen}
            icon={
              <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
                <title>Disk Tools</title>
                <ellipse cx="12" cy="5" rx="9" ry="3" />
                <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
                <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
              </svg>
            }
          >
            Disk Tools
          </GroupTitle>
          <FixBtn cmd="cleanmgr /d C: /sageset:65535; cleanmgr /d C: /sagerun:65535" info="Runs Disk Cleanup to remove temporary files, Windows Update cache, Recycle Bin, and other system junk." label="Disk Cleanup (C:)" onRun={runTool} status={t("Disk Cleanup (C:)")} variant="success" />
          <FixBtn cmd="Repair-Volume -DriveLetter C -OfflineScanAndFix" info="Takes C: drive offline, scans for filesystem errors and repairs them. Schedules on next reboot for system drives." label="Repair C: (Offline Scan+Fix)" onRun={runTool} status={t("Repair C: (Offline Scan+Fix)")} variant="warning" />
          <FixBtn cmd="Optimize-Volume -DriveLetter C -Verbose" info="Defragments HDD or trims SSD on drive C:. May take 5-30 minutes." label="Optimize / Defrag C:" onRun={runTool} status={t("Optimize / Defrag C:")} variant="success" />
          <FixBtn cmd="Get-PhysicalDisk | Select FriendlyName,MediaType,Size,HealthStatus" info="Lists all physical disks with model, media type, size, and health status." label="Physical Disk Info" onRun={runTool} status={t("Physical Disk Info")} variant="success" />
          <FixBtn cmd="vssadmin list shadows 2>&1; exit 0" info="Lists all Volume Shadow Copy (VSS) snapshots. Requires admin." label="Shadow Copy (VSS) List" onRun={runTool} status={t("Shadow Copy (VSS) List")} variant="success" />
          <FixBtn cmd="Dism.exe /online /Cleanup-Image /StartComponentCleanup /ResetBase" info="Removes superseded WinSxS component store entries. Frees disk space permanently. Irreversible." label="Clear WinSxS Cache" onRun={runTool} status={t("Clear WinSxS Cache")} variant="warning" />
        </Card>

        {/* Ping & Connectivity */}
        <Card>
          <GroupTitle
            color={ss.accentBlue}
            icon={
              <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
                <title>Ping</title>
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            }
          >
            Ping & Connectivity
          </GroupTitle>
          <FixBtn cmd='cmd /c "ping -n 4 8.8.8.8 & exit 0"' info="Pings Google DNS (8.8.8.8) to verify internet reachability. Safe read-only test." label="Ping 8.8.8.8" onRun={runTool} status={t("Ping 8.8.8.8")} variant="success" />
          <FixBtn cmd="Test-NetConnection google.com -TraceRoute" info="Traces the network path to google.com, showing each hop. Useful for identifying where latency or packet loss occurs." label="Traceroute" onRun={runTool} status={t("Traceroute")} variant="success" />
          <FixBtn cmd="netstat -ano | Select-Object -First 20" info="Shows active TCP connections and listening ports with owning process IDs. Read-only diagnostic." label="Netstat" onRun={runTool} status={t("Netstat")} variant="success" />
          <FixBtn cmd="Get-NetTCPConnection | Where State -eq Listen | Select LocalPort,OwningProcess | Sort LocalPort -Unique | Format-Table" info="Lists all local listening ports with owning process IDs." label="Listening Ports" onRun={runTool} status={t("Listening Ports")} variant="success" />
        </Card>

        {/* DNS Tools */}
        <Card>
          <GroupTitle
            color={ss.badgePurple}
            icon={
              <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
                <title>DNS</title>
                <circle cx="11" cy="11" r="8" />
                <line x1="21" x2="16.65" y1="21" y2="16.65" />
              </svg>
            }
          >
            DNS Tools
          </GroupTitle>
          <FixBtn cmd="Resolve-DnsName google.com" info="Resolves google.com to an IP address via DNS. Read-only. Use to verify DNS resolution." label="DNS Lookup" onRun={runTool} status={t("DNS Lookup")} variant="success" />
          <FixBtn cmd="Clear-DnsClientCache; ipconfig /flushdns" info="Clears the local DNS resolver cache. Forces Windows to re-query DNS servers. Safe, instant." label="Flush DNS" onRun={runTool} status={t("Flush DNS")} variant="success" />
        </Card>

        {/* Network Repair */}
        <Card>
          <GroupTitle
            color={ss.ledYellow}
            icon={
              <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
                <title>Repair</title>
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            }
          >
            Network Repair
          </GroupTitle>
          <FixBtn cmd='cmd /c "netsh int ip reset & exit 0"' info="Resets TCP/IP stack to factory defaults. Fixes deep network corruption. Requires admin rights." label="Reset TCP/IP" onRun={runTool} status={t("Reset TCP/IP")} variant="warning" />
          <FixBtn cmd='cmd /c "netsh winsock reset catalog & exit 0"' info="Resets Windows Sockets catalog. Requires admin rights. Reboot recommended." label="Reset Winsock" onRun={runTool} status={t("Reset Winsock")} variant="warning" />
          <FixBtn cmd="ipconfig /release" info="Releases the current DHCP lease, dropping the IP address. Causes temporary connectivity loss." label="Release IP" onRun={runTool} status={t("Release IP")} variant="success" />
          <FixBtn cmd="ipconfig /renew" info="Requests a fresh IP lease from the DHCP server. Restores connectivity after Release IP." label="Renew IP" onRun={runTool} status={t("Renew IP")} variant="success" />
          <FixBtn cmd="Get-NetAdapter | Where Status -eq 'Up' | Restart-NetAdapter -Confirm:$false" info="Restarts all active network adapters. 2-5 sec connectivity drop. Resolves driver-level NIC hangs." label="Restart NIC" onRun={runTool} status={t("Restart NIC")} variant="warning" />
        </Card>

        {/* Windows Update Tools */}
        <Card>
          <GroupTitle
            color={ss.accentBlue}
            icon={
              <svg fill="none" height="12" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="12">
                <title>Update Tools</title>
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
              </svg>
            }
          >
            Update Tools
          </GroupTitle>
          <FixBtn cmd="UsoClient StartScan" info="Triggers Windows Update to scan for available updates. Safe read-only first step." label="Scan for Updates" onRun={runTool} status={t("Scan for Updates")} variant="success" />
          <FixBtn cmd="if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') { Write-Output 'REBOOT REQUIRED' } else { Write-Output 'No reboot pending' }" info="Checks the registry for the RebootRequired flag. Tells you whether a restart is needed to complete pending updates." label="Check Reboot Status" onRun={runTool} status={t("Check Reboot Status")} variant="success" />
          <FixBtn cmd="UsoClient StartDownload" info="Downloads all pending updates to the local cache. Does NOT install them. Safe — no restart risk." label="Download Updates" onRun={runTool} status={t("Download Updates")} variant="success" />
          <FixBtn cmd="UsoClient StartInstall" info="Installs all previously downloaded updates. May trigger a reboot. Save your work first. Only run after Download Updates completes." label="Install Downloaded" onRun={runTool} status={t("Install Downloaded")} variant="warning" />
          <FixBtn cmd="UsoClient ScanInstallWait" info="Full pipeline: scan, download, AND install pending updates in one command. Will block until complete. May reboot automatically. Save all work first." label="Scan + Install (All-in-One)" onRun={runTool} status={t("Scan + Install (All-in-One)")} variant="warning" />
          <FixBtn cmd="$session = New-Object -ComObject Microsoft.Update.Session; $searcher = $session.CreateUpdateSearcher(); $updates = $searcher.Search('IsInstalled=0 and Type=''Software'''); $updates.Updates | Select-Object Title,@{n='KB';e={$_.KBArticleIDs -join ','}},MsrcSeverity,IsDownloaded | Format-Table -AutoSize" info="Queries Microsoft Update via COM to list all pending updates with KB numbers and severity. Read-only — no changes made." label="List Available Updates" onRun={runTool} status={t("List Available Updates")} variant="success" />
          <FixBtn cmd="Get-HotFix | Sort InstalledOn -Desc | Select-Object HotFixID,Description,InstalledOn -First 30 | Format-Table -AutoSize" info="Lists the 30 most recently installed updates (KB hotfixes) with dates." label="List Installed KBs" onRun={runTool} status={t("List Installed KBs")} variant="success" />
          <FixBtn cmd="Stop-Service wuauserv,bits -Force; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -EA 0; Start-Service wuauserv,bits" info="Stops WU services, deletes the SoftwareDistribution cache folder, and restarts services. Forces Windows Update to re-download everything." label="Clear WU Cache" onRun={runTool} status={t("Clear WU Cache")} variant="warning" />
          <FixBtn cmd="net stop wuauserv; net stop cryptsvc; net stop bits; net stop msiserver; net start wuauserv; net start cryptsvc; net start bits" info="Restarts all core Windows Update components (wuauserv, cryptsvc, bits, msiserver). Fixes stuck or broken Windows Update." label="Reset WU Components" onRun={runTool} status={t("Reset WU Components")} variant="warning" />
        </Card>
      </div>
    </div>
  );
}
