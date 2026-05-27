import { useState, useCallback } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

type ToolStatus = "idle" | "running" | "done" | "error";

function LockedOverlay({ reason }: { reason: string }) {
  return (
    <div style={{
      display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center", padding: "40px 20px", gap: 14, textAlign: "center",
    }}>
      <div style={{
        width: 56, height: 56, borderRadius: "50%",
        background: ss.badgeErrBg,
        border: `1px solid rgba(248,81,73,.3)`,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={ss.badgeErr} strokeWidth="2">
          <rect x="3" y="11" width="18" height="11" rx="2"/>
          <path d="M7 11V7a5 5 0 0110 0v4"/>
        </svg>
      </div>
      <div>
        <div style={{ fontSize: 14, fontWeight: 600, color: ss.badgeErr, marginBottom: 6 }}>
          Domain-Joined Environment Required
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, maxWidth: 340, lineHeight: 1.6 }}>
          {reason}
        </div>
      </div>
      <div style={{
        padding: "8px 14px", background: ss.badgeErrBg,
        border: `1px solid rgba(248,81,73,.2)`, borderRadius: 6,
        fontSize: 11, fontFamily: ss.fontMono, color: ss.badgeErr,
      }}>
        LED: DOMAIN = RED — re-check after joining a domain
      </div>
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

export default function GroupPolicy() {
  const { env, addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});

  const isDomainLocked = env.envType === "workgroup" || env.envType === "checking";

  const runTool = useCallback(async (label: string, cmd: string) => {
    setTools((p) => ({ ...p, [label]: "running" }));
    addLog("log-info", `[GP] ${label}: ${cmd.substring(0, 55)}…`);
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
            <circle cx="12" cy="12" r="10"/>
            <line x1="2" y1="12" x2="22" y2="12"/>
            <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/>
          </svg>
          Group Policy
          <span style={{ fontSize: 10, padding: "2px 7px", borderRadius: 10, background: ss.accentBlueBg, color: ss.accentBlue, fontFamily: ss.fontMono, fontWeight: 600 }}>AD</span>
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          GPUpdate, GPResult, domain trust, and policy analysis tools
        </div>
      </div>

      {isDomainLocked ? (
        <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8 }}>
          <LockedOverlay reason="Group Policy tools require this machine to be joined to an Active Directory or Azure AD domain. The DOMAIN LED is currently showing red or checking. Re-check after joining a domain." />
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>

          {/* GPUpdate */}
          <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: ss.accentBlue, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>
              Group Policy Update
            </div>
            <ToolBtn label="Force GPUpdate"        cmd="gpupdate /force"                                         status={t("Force GPUpdate")}        onRun={runTool} variant="success" />
            <ToolBtn label="GPUpdate /target:Computer" cmd="gpupdate /target:computer /force"                   status={t("GPUpdate /target:Computer")} onRun={runTool} />
            <ToolBtn label="GPUpdate /target:User" cmd="gpupdate /target:user /force"                           status={t("GPUpdate /target:User")}  onRun={runTool} />
            <ToolBtn label="GPUpdate /boot"        cmd="gpupdate /force /boot"                                   status={t("GPUpdate /boot")}         onRun={runTool} variant="warning" />
          </div>

          {/* GPResult */}
          <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: ss.badgePurple, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              GPResult / RSOP
            </div>
            <ToolBtn label="GPResult /r (Summary)"  cmd="gpresult /r"                                           status={t("GPResult /r (Summary)")}  onRun={runTool} variant="success" />
            <ToolBtn label="GPResult HTML Report"   cmd="gpresult /h C:\\GPReport.html /f; Start-Process C:\\GPReport.html" status={t("GPResult HTML Report")} onRun={runTool} />
            <ToolBtn label="GPResult /scope Computer" cmd="gpresult /scope computer /v"                         status={t("GPResult /scope Computer")} onRun={runTool} />
            <ToolBtn label="GPResult /scope User"   cmd="gpresult /scope user /v"                               status={t("GPResult /scope User")}   onRun={runTool} />
            <ToolBtn label="RSOP (Resultant Set)"   cmd="rsop.msc"                                              status={t("RSOP (Resultant Set)")}   onRun={runTool} />
          </div>

          {/* Domain Trust */}
          <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: ss.ledGreen, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              Domain Trust & Diagnostics
            </div>
            <ToolBtn label="Test Domain Trust"      cmd="Test-ComputerSecureChannel -Verbose"                   status={t("Test Domain Trust")}      onRun={runTool} variant="success" />
            <ToolBtn label="Repair Domain Trust"    cmd="Test-ComputerSecureChannel -Repair -Credential (Get-Credential)" status={t("Repair Domain Trust")} onRun={runTool} variant="warning" />
            <ToolBtn label="DCDiag"                 cmd="dcdiag /test:netlogons /s:dc01.corp.local"             status={t("DCDiag")}                 onRun={runTool} />
            <ToolBtn label="NLTest DC List"         cmd="nltest /dclist:corp.local"                             status={t("NLTest DC List")}         onRun={runTool} />
            <ToolBtn label="Sync DC Time"           cmd="w32tm /resync /force"                                  status={t("Sync DC Time")}           onRun={runTool} />
            <ToolBtn label="Klist (Kerberos Tickets)" cmd="klist"                                               status={t("Klist (Kerberos Tickets)")} onRun={runTool} />
          </div>

          {/* Domain Info */}
          <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: ss.badgeInfo, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 8 }}>
              Domain Info
            </div>
            {[
              { label: "Domain",       value: env.domainName || "CORP.LOCAL" },
              { label: "Domain Type",  value: env.envType === "azure" ? "Azure AD / Entra" : "On-Prem AD" },
              { label: "Joined",       value: env.envType !== "workgroup" ? "YES" : "NO" },
            ].map(({ label, value }) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                <span style={{ fontSize: 11, color: ss.textSecondary }}>{label}</span>
                <span style={{ fontFamily: ss.fontMono, fontSize: 11, color: ss.textPrimary }}>{value}</span>
              </div>
            ))}
            <div style={{ marginTop: 10 }}>
              <ToolBtn label="dsregcmd /status"     cmd="dsregcmd /status"                                      status={t("dsregcmd /status")}       onRun={runTool} />
              <ToolBtn label="whoami /groups"       cmd="whoami /groups /fo list"                               status={t("whoami /groups")}         onRun={runTool} />
              <ToolBtn label="net config workstation" cmd="net config workstation"                               status={t("net config workstation")} onRun={runTool} />
            </div>
          </div>

          {/* GPO Analysis */}
          <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: ss.badgeWarn, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 8 }}>
              GPO Analysis
            </div>
            <ToolBtn label="List Applied GPOs"      cmd="gpresult /r | Select-String 'Applied Group Policy'"   status={t("List Applied GPOs")}      onRun={runTool} />
            <ToolBtn label="GPMC (Open Console)"    cmd="gpmc.msc"                                              status={t("GPMC (Open Console)")}    onRun={runTool} />
            <ToolBtn label="Local Group Policy Editor" cmd="gpedit.msc"                                         status={t("Local Group Policy Editor")} onRun={runTool} />
            <ToolBtn label="GPO Error Check"        cmd="Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -MaxEvents 20 | Where-Object LevelDisplayName -eq 'Error'" status={t("GPO Error Check")} onRun={runTool} />
          </div>

          {/* Logon Scripts */}
          <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: ss.textSecondary, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 8 }}>
              Logon & Scripts
            </div>
            <ToolBtn label="List Logon Scripts"     cmd="Get-ItemProperty -Path 'HKCU:\\Environment'"          status={t("List Logon Scripts")}     onRun={runTool} />
            <ToolBtn label="View Startup Scripts"   cmd="Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'"  status={t("View Startup Scripts")} onRun={runTool} />
            <ToolBtn label="NETLOGON Share Check"   cmd="Test-Path \\\\corp.local\\NETLOGON"                   status={t("NETLOGON Share Check")}   onRun={runTool} />
            <ToolBtn label="SYSVOL Share Check"     cmd="Test-Path \\\\corp.local\\SYSVOL"                     status={t("SYSVOL Share Check")}     onRun={runTool} />
          </div>
        </div>
      )}
    </div>
  );
}
