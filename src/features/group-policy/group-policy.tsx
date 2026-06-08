import { useCallback, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";

type ToolStatus = "idle" | "running" | "done" | "error";

function LockedOverlay({ reason }: { reason: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px",
        gap: 14,
        textAlign: "center",
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: "50%",
          background: ss.badgeErrBg,
          border: "1px solid rgba(248,81,73,.3)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg
          fill="none"
          height="24"
          stroke={ss.badgeErr}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="24"
        >
          <rect height="11" rx="2" width="18" x="3" y="11" />
          <path d="M7 11V7a5 5 0 0110 0v4" />
        </svg>
      </div>
      <div>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: ss.badgeErr,
            marginBottom: 6,
          }}
        >
          Domain-Joined Environment Required
        </div>
        <div
          style={{
            fontSize: 12,
            color: ss.textMuted,
            maxWidth: 340,
            lineHeight: 1.6,
          }}
        >
          {reason}
        </div>
      </div>
      <div
        style={{
          padding: "8px 14px",
          background: ss.badgeErrBg,
          border: "1px solid rgba(248,81,73,.2)",
          borderRadius: 6,
          fontSize: 11,
          fontFamily: ss.fontMono,
          color: ss.badgeErr,
        }}
      >
        LED: DOMAIN = RED — re-check after joining a domain
      </div>
    </div>
  );
}

function ToolBtn({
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

export default function GroupPolicy() {
  const { env, addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});

  /**
   * DEVELOPMENT OVERRIDE — bypass domain lock during development.
   * TODO: Remove this flag and restore lock behaviour before production release.
   * Tracked by: https://github.com/myitscloud-org/shiroscout/issues/119
   */
  const DEV_UNLOCK = true;
  const isDomainLocked = !DEV_UNLOCK && (env.envType === "workgroup" || env.envType === "checking");

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      setTools((p) => ({ ...p, [label]: "running" }));
      addLog("log-info", `[GP] ${label}: ${cmd.substring(0, 55)}…`);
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
            <circle cx="12" cy="12" r="10" />
            <line x1="2" x2="22" y1="12" y2="12" />
            <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
          </svg>
          Group Policy
          <span
            style={{
              fontSize: 10,
              padding: "2px 7px",
              borderRadius: 10,
              background: ss.accentBlueBg,
              color: ss.accentBlue,
              fontFamily: ss.fontMono,
              fontWeight: 600,
            }}
          >
            AD
          </span>
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          GPUpdate, GPResult, domain trust, and policy analysis tools
        </div>
      </div>

      {isDomainLocked ? (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
          }}
        >
          <LockedOverlay reason="Group Policy tools require this machine to be joined to an Active Directory or Azure AD domain. The DOMAIN LED is currently showing red or checking. Re-check after joining a domain." />
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: 12,
          }}
        >
          {/* GPUpdate */}
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.accentBlue,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
              </svg>
              Group Policy Update
            </div>
            <ToolBtn
              cmd="gpupdate /force"
              label="Force GPUpdate"
              onRun={runTool}
              status={t("Force GPUpdate")}
              variant="success"
            />
            <ToolBtn
              cmd="gpupdate /target:computer /force"
              label="GPUpdate /target:Computer"
              onRun={runTool}
              status={t("GPUpdate /target:Computer")}
            />
            <ToolBtn
              cmd="gpupdate /target:user /force"
              label="GPUpdate /target:User"
              onRun={runTool}
              status={t("GPUpdate /target:User")}
            />
            <ToolBtn
              cmd="gpupdate /force /boot"
              label="GPUpdate /boot"
              onRun={runTool}
              status={t("GPUpdate /boot")}
              variant="warning"
            />
          </div>

          {/* GPResult */}
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.badgePurple,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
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
              GPResult / RSOP
            </div>
            <ToolBtn
              cmd="gpresult /r"
              label="GPResult /r (Summary)"
              onRun={runTool}
              status={t("GPResult /r (Summary)")}
              variant="success"
            />
            <ToolBtn
              cmd="gpresult /h C:\\GPReport.html /f; Start-Process C:\\GPReport.html"
              label="GPResult HTML Report"
              onRun={runTool}
              status={t("GPResult HTML Report")}
            />
            <ToolBtn
              cmd="gpresult /scope computer /v"
              label="GPResult /scope Computer"
              onRun={runTool}
              status={t("GPResult /scope Computer")}
            />
            <ToolBtn
              cmd="gpresult /scope user /v"
              label="GPResult /scope User"
              onRun={runTool}
              status={t("GPResult /scope User")}
            />
            <ToolBtn
              cmd="rsop.msc"
              label="RSOP (Resultant Set)"
              onRun={runTool}
              status={t("RSOP (Resultant Set)")}
            />
          </div>

          {/* Domain Trust */}
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.ledGreen,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              Domain Trust & Diagnostics
            </div>
            <ToolBtn
              cmd="Test-ComputerSecureChannel -Verbose"
              label="Test Domain Trust"
              onRun={runTool}
              status={t("Test Domain Trust")}
              variant="success"
            />
            <ToolBtn
              cmd="Test-ComputerSecureChannel -Repair -Credential (Get-Credential)"
              label="Repair Domain Trust"
              onRun={runTool}
              status={t("Repair Domain Trust")}
              variant="warning"
            />
            <ToolBtn
              cmd="dcdiag /test:netlogons /s:dc01.corp.local"
              label="DCDiag"
              onRun={runTool}
              status={t("DCDiag")}
            />
            <ToolBtn
              cmd="nltest /dclist:corp.local"
              label="NLTest DC List"
              onRun={runTool}
              status={t("NLTest DC List")}
            />
            <ToolBtn
              cmd="w32tm /resync /force"
              label="Sync DC Time"
              onRun={runTool}
              status={t("Sync DC Time")}
            />
            <ToolBtn
              cmd="klist"
              label="Klist (Kerberos Tickets)"
              onRun={runTool}
              status={t("Klist (Kerberos Tickets)")}
            />
          </div>

          {/* Domain Info */}
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.badgeInfo,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
              }}
            >
              Domain Info
            </div>
            {[
              { label: "Domain", value: env.domainName || "CORP.LOCAL" },
              {
                label: "Domain Type",
                value:
                  env.envType === "azure" ? "Azure AD / Entra" : "On-Prem AD",
              },
              {
                label: "Joined",
                value: env.envType === "workgroup" ? "NO" : "YES",
              },
            ].map(({ label, value }) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "4px 0",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                <span style={{ fontSize: 11, color: ss.textSecondary }}>
                  {label}
                </span>
                <span
                  style={{
                    fontFamily: ss.fontMono,
                    fontSize: 11,
                    color: ss.textPrimary,
                  }}
                >
                  {value}
                </span>
              </div>
            ))}
            <div style={{ marginTop: 10 }}>
              <ToolBtn
                cmd="dsregcmd /status"
                label="dsregcmd /status"
                onRun={runTool}
                status={t("dsregcmd /status")}
              />
              <ToolBtn
                cmd="whoami /groups /fo list"
                label="whoami /groups"
                onRun={runTool}
                status={t("whoami /groups")}
              />
              <ToolBtn
                cmd="net config workstation"
                label="net config workstation"
                onRun={runTool}
                status={t("net config workstation")}
              />
            </div>
          </div>

          {/* GPO Analysis */}
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.badgeWarn,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
              }}
            >
              GPO Analysis
            </div>
            <ToolBtn
              cmd="gpresult /r | Select-String 'Applied Group Policy'"
              label="List Applied GPOs"
              onRun={runTool}
              status={t("List Applied GPOs")}
            />
            <ToolBtn
              cmd="gpmc.msc"
              label="GPMC (Open Console)"
              onRun={runTool}
              status={t("GPMC (Open Console)")}
            />
            <ToolBtn
              cmd="gpedit.msc"
              label="Local Group Policy Editor"
              onRun={runTool}
              status={t("Local Group Policy Editor")}
            />
            <ToolBtn
              cmd="Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -MaxEvents 20 | Where-Object LevelDisplayName -eq 'Error'"
              label="GPO Error Check"
              onRun={runTool}
              status={t("GPO Error Check")}
            />
          </div>

          {/* Logon Scripts */}
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.textSecondary,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
              }}
            >
              Logon & Scripts
            </div>
            <ToolBtn
              cmd="Get-ItemProperty -Path 'HKCU:\\Environment'"
              label="List Logon Scripts"
              onRun={runTool}
              status={t("List Logon Scripts")}
            />
            <ToolBtn
              cmd="Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'"
              label="View Startup Scripts"
              onRun={runTool}
              status={t("View Startup Scripts")}
            />
            <ToolBtn
              cmd="Test-Path \\\\corp.local\\NETLOGON"
              label="NETLOGON Share Check"
              onRun={runTool}
              status={t("NETLOGON Share Check")}
            />
            <ToolBtn
              cmd="Test-Path \\\\corp.local\\SYSVOL"
              label="SYSVOL Share Check"
              onRun={runTool}
              status={t("SYSVOL Share Check")}
            />
          </div>
        </div>
      )}
    </div>
  );
}
