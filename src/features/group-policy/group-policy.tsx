import { useCallback, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  gpRunUpdate,
  gpGetResult,
  gpGetHtmlReport,
  gpTestSecureChannel,
  gpRunDcdiag,
  gpListDomainControllers,
  gpSyncTime,
  gpListKerberosTickets,
  gpDsregcmdStatus,
  gpWhoamiGroups,
  gpNetConfigWorkstation,
  gpCheckGpoErrors,
  gpListLogonScripts,
  gpCheckDomainShares,
  type GpResultSummary,
  type DomainTrustStatus,
} from "@/lib/tauri-commands";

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
  status,
  onRun,
  variant = "default",
}: {
  label: string;
  status: ToolStatus;
  onRun: () => void;
  variant?: "default" | "success" | "warning" | "danger";
}) {
  const [hov, setHov] = useState(false);
  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";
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
  const resolvedBg = isRunning
    ? ss.bgActive
    : isDone
      ? ss.badgeOkBg
      : isError
        ? ss.badgeErrBg
        : hov
          ? hc.bg
          : ss.bgRaised;
  const resolvedBorder = isRunning
    ? ss.accentBlueBorder
    : isDone
      ? "rgba(63,185,80,.35)"
      : isError
        ? "rgba(248,81,73,.35)"
        : hov
          ? hc.border
          : ss.border;
  const resolvedColor = isRunning
    ? ss.accentBlue
    : isDone
      ? ss.badgeOk
      : isError
        ? ss.badgeErr
        : hov
          ? hc.color
          : ss.textSecondary;
  return (
    <button
      disabled={isRunning}
      onClick={() => !isRunning && onRun()}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        width: "100%",
        padding: "7px 9px",
        marginBottom: 5,
        background: resolvedBg,
        border: `1px solid ${resolvedBorder}`,
        borderRadius: 6,
        fontSize: 11,
        cursor: isRunning ? "wait" : "pointer",
        color: resolvedColor,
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
      ) : isError ? (
        <svg
          fill="none"
          height="11"
          stroke={ss.badgeErr}
          strokeWidth="2.5"
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="11"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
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

function OutputPanel({ output }: { output: string | null }) {
  if (!output) return null;
  return (
    <div
      style={{
        marginTop: 8,
        padding: "8px 10px",
        background: ss.bgActive,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        fontSize: 10,
        fontFamily: ss.fontMono,
        color: ss.textSecondary,
        whiteSpace: "pre-wrap",
        wordBreak: "break-all",
        maxHeight: 200,
        overflow: "auto",
        lineHeight: 1.5,
      }}
    >
      {output}
    </div>
  );
}

export default function GroupPolicy() {
  const { env, addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const [outputs, setOutputs] = useState<Record<string, string>>({});

  const isDomainLocked =
    env.envType === "workgroup" || env.envType === "checking";

  const runTool = useCallback(
    async (label: string, fn: () => Promise<string>) => {
      setTools((p) => ({ ...p, [label]: "running" }));
      setOutputs((p) => ({ ...p, [label]: "" }));
      addLog("log-info", `[GP] ${label}…`);
      try {
        const result = await fn();
        setTools((p) => ({ ...p, [label]: "done" }));
        setOutputs((p) => ({ ...p, [label]: result }));
        addLog("log-ok", `[OK] ${label} completed`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setTools((p) => ({ ...p, [label]: "error" }));
        setOutputs((p) => ({ ...p, [label]: `Error: ${msg}` }));
        addLog("log-err", `[ERR] ${label}: ${msg}`);
      }
      setTimeout(() => setTools((p) => ({ ...p, [label]: "idle" })), 6000);
    },
    [addLog]
  );

  const t = (name: string): ToolStatus => tools[name] ?? "idle";
  const o = (name: string): string | null => outputs[name] ?? null;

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
              label="Force GPUpdate"
              status={t("Force GPUpdate")}
              onRun={() =>
                runTool("Force GPUpdate", () => gpRunUpdate(undefined, false))
              }
              variant="success"
            />
            <OutputPanel output={o("Force GPUpdate")} />
            <ToolBtn
              label="GPUpdate /target:Computer"
              status={t("GPUpdate /target:Computer")}
              onRun={() =>
                runTool("GPUpdate /target:Computer", () =>
                  gpRunUpdate("computer", false)
                )
              }
            />
            <OutputPanel output={o("GPUpdate /target:Computer")} />
            <ToolBtn
              label="GPUpdate /target:User"
              status={t("GPUpdate /target:User")}
              onRun={() =>
                runTool("GPUpdate /target:User", () =>
                  gpRunUpdate("user", false)
                )
              }
            />
            <OutputPanel output={o("GPUpdate /target:User")} />
            <ToolBtn
              label="GPUpdate /boot"
              status={t("GPUpdate /boot")}
              onRun={() =>
                runTool("GPUpdate /boot", () => gpRunUpdate(undefined, true))
              }
              variant="warning"
            />
            <OutputPanel output={o("GPUpdate /boot")} />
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
              label="GPResult /r (Summary)"
              status={t("GPResult /r (Summary)")}
              onRun={() =>
                runTool("GPResult /r (Summary)", async () => {
                  const summary: GpResultSummary = await gpGetResult();
                  const lines = [
                    `Computer: ${summary.computer_name}`,
                    `Domain: ${summary.domain}`,
                    `Site: ${summary.site}`,
                    `Last GP Update: ${summary.last_gp_update}`,
                    "",
                    `Applied GPOs (${summary.applied_gpos.length}):`,
                    ...summary.applied_gpos.map(
                      (g) => `  ✓ ${g.name} — ${g.details}`
                    ),
                    "",
                    `Denied GPOs (${summary.denied_gpos.length}):`,
                    ...summary.denied_gpos.map(
                      (g) => `  ✗ ${g.name} — ${g.details}`
                    ),
                  ];
                  return lines.join("\n");
                })
              }
              variant="success"
            />
            <OutputPanel output={o("GPResult /r (Summary)")} />
            <ToolBtn
              label="GPResult HTML Report"
              status={t("GPResult HTML Report")}
              onRun={() =>
                runTool("GPResult HTML Report", async () => {
                  const path = await gpGetHtmlReport();
                  return `HTML report generated at:\n${path}`;
                })
              }
            />
            <OutputPanel output={o("GPResult HTML Report")} />
            <ToolBtn
              label="GPResult /scope Computer"
              status={t("GPResult /scope Computer")}
              onRun={() =>
                runTool("GPResult /scope Computer", async () => {
                  const summary: GpResultSummary = await gpGetResult();
                  const lines = [
                    `Computer: ${summary.computer_name}`,
                    `Domain: ${summary.domain}`,
                    `Site: ${summary.site}`,
                    "",
                    `Applied Computer GPOs (${summary.applied_gpos.length}):`,
                    ...summary.applied_gpos.map(
                      (g) => `  ✓ ${g.name} — ${g.details}`
                    ),
                    "",
                    `Denied Computer GPOs (${summary.denied_gpos.length}):`,
                    ...summary.denied_gpos.map(
                      (g) => `  ✗ ${g.name} — ${g.details}`
                    ),
                  ];
                  return lines.join("\n");
                })
              }
            />
            <OutputPanel output={o("GPResult /scope Computer")} />
            <ToolBtn
              label="GPResult /scope User"
              status={t("GPResult /scope User")}
              onRun={() =>
                runTool("GPResult /scope User", async () => {
                  const summary: GpResultSummary = await gpGetResult();
                  const lines = [
                    `Computer: ${summary.computer_name}`,
                    `Domain: ${summary.domain}`,
                    `Site: ${summary.site}`,
                    "",
                    `Applied User GPOs (${summary.applied_gpos.length}):`,
                    ...summary.applied_gpos.map(
                      (g) => `  ✓ ${g.name} — ${g.details}`
                    ),
                    "",
                    `Denied User GPOs (${summary.denied_gpos.length}):`,
                    ...summary.denied_gpos.map(
                      (g) => `  ✗ ${g.name} — ${g.details}`
                    ),
                  ];
                  return lines.join("\n");
                })
              }
            />
            <OutputPanel output={o("GPResult /scope User")} />
            <ToolBtn
              label="RSOP (Resultant Set)"
              status={t("RSOP (Resultant Set)")}
              onRun={() =>
                runTool("RSOP (Resultant Set)", async () => {
                  const summary: GpResultSummary = await gpGetResult();
                  const lines = [
                    `Computer: ${summary.computer_name}`,
                    `Domain: ${summary.domain}`,
                    `Site: ${summary.site}`,
                    `Last GP Update: ${summary.last_gp_update}`,
                    "",
                    "Applied GPOs:",
                    ...summary.applied_gpos.map(
                      (g) => `  ✓ ${g.name}`
                    ),
                    "",
                    "Denied GPOs:",
                    ...summary.denied_gpos.map(
                      (g) => `  ✗ ${g.name}`
                    ),
                  ];
                  return lines.join("\n");
                })
              }
            />
            <OutputPanel output={o("RSOP (Resultant Set)")} />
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
              label="Test Domain Trust"
              status={t("Test Domain Trust")}
              onRun={() =>
                runTool("Test Domain Trust", async () => {
                  const status: DomainTrustStatus =
                    await gpTestSecureChannel();
                  const lines = [
                    `Secure Channel: ${
                      status.secure_channel_ok ? "✓ OK" : "✗ FAILED"
                    }`,
                    `Domain: ${status.domain_name}`,
                    `DC: ${status.dc_name}`,
                    `Trust Type: ${status.trust_type}`,
                  ];
                  return lines.join("\n");
                })
              }
              variant="success"
            />
            <OutputPanel output={o("Test Domain Trust")} />
            <ToolBtn
              label="Repair Domain Trust"
              status={t("Repair Domain Trust")}
              onRun={() =>
                runTool("Repair Domain Trust", async () => {
                  const status: DomainTrustStatus =
                    await gpTestSecureChannel();
                  if (!status.secure_channel_ok) {
                    return (
                      `Secure channel is broken for ${status.domain_name}.\n` +
                      `To repair, run the following in an elevated PowerShell:\n` +
                      `Test-ComputerSecureChannel -Repair -Credential (Get-Credential)`
                    );
                  }
                  return "Secure channel is healthy — no repair needed.";
                })
              }
              variant="warning"
            />
            <OutputPanel output={o("Repair Domain Trust")} />
            <ToolBtn
              label="DCDiag"
              status={t("DCDiag")}
              onRun={() =>
                runTool("DCDiag", () => gpRunDcdiag(undefined))
              }
            />
            <OutputPanel output={o("DCDiag")} />
            <ToolBtn
              label="NLTest DC List"
              status={t("NLTest DC List")}
              onRun={() =>
                runTool("NLTest DC List", () =>
                  gpListDomainControllers(undefined)
                )
              }
            />
            <OutputPanel output={o("NLTest DC List")} />
            <ToolBtn
              label="Sync DC Time"
              status={t("Sync DC Time")}
              onRun={() => runTool("Sync DC Time", () => gpSyncTime())}
            />
            <OutputPanel output={o("Sync DC Time")} />
            <ToolBtn
              label="Klist (Kerberos Tickets)"
              status={t("Klist (Kerberos Tickets)")}
              onRun={() =>
                runTool("Klist (Kerberos Tickets)", () =>
                  gpListKerberosTickets()
                )
              }
            />
            <OutputPanel output={o("Klist (Kerberos Tickets)")} />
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
                label="dsregcmd /status"
                status={t("dsregcmd /status")}
                onRun={() =>
                  runTool("dsregcmd /status", () => gpDsregcmdStatus())
                }
              />
              <OutputPanel output={o("dsregcmd /status")} />
              <ToolBtn
                label="whoami /groups"
                status={t("whoami /groups")}
                onRun={() =>
                  runTool("whoami /groups", () => gpWhoamiGroups())
                }
              />
              <OutputPanel output={o("whoami /groups")} />
              <ToolBtn
                label="net config workstation"
                status={t("net config workstation")}
                onRun={() =>
                  runTool("net config workstation", () =>
                    gpNetConfigWorkstation()
                  )
                }
              />
              <OutputPanel output={o("net config workstation")} />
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
              label="List Applied GPOs"
              status={t("List Applied GPOs")}
              onRun={() =>
                runTool("List Applied GPOs", async () => {
                  const summary: GpResultSummary = await gpGetResult();
                  const lines = [
                    `Applied GPOs (${summary.applied_gpos.length}):`,
                    ...summary.applied_gpos.map(
                      (g) => `  ✓ ${g.name}`
                    ),
                    "",
                    `Denied GPOs (${summary.denied_gpos.length}):`,
                    ...summary.denied_gpos.map(
                      (g) => `  ✗ ${g.name}`
                    ),
                  ];
                  return lines.join("\n");
                })
              }
            />
            <OutputPanel output={o("List Applied GPOs")} />
            <ToolBtn
              label="GPMC (Open Console)"
              status={t("GPMC (Open Console)")}
              onRun={() =>
                runTool("GPMC (Open Console)", async () => {
                  // Launch gpmc.msc directly
                  const { runPs } = await import("@/lib/tauri-commands");
                  const result = await runPs(
                    "Start-Process gpmc.msc",
                    undefined,
                    5
                  );
                  return result.success
                    ? "GPMC console launched."
                    : `Failed: ${result.stderr}`;
                })
              }
            />
            <OutputPanel output={o("GPMC (Open Console)")} />
            <ToolBtn
              label="Local Group Policy Editor"
              status={t("Local Group Policy Editor")}
              onRun={() =>
                runTool("Local Group Policy Editor", async () => {
                  const { runPs } = await import("@/lib/tauri-commands");
                  const result = await runPs(
                    "Start-Process gpedit.msc",
                    undefined,
                    5
                  );
                  return result.success
                    ? "Local Group Policy Editor launched."
                    : `Failed: ${result.stderr}`;
                })
              }
            />
            <OutputPanel output={o("Local Group Policy Editor")} />
            <ToolBtn
              label="GPO Error Check"
              status={t("GPO Error Check")}
              onRun={() =>
                runTool("GPO Error Check", () => gpCheckGpoErrors(20))
              }
            />
            <OutputPanel output={o("GPO Error Check")} />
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
              label="List Logon Scripts"
              status={t("List Logon Scripts")}
              onRun={() =>
                runTool("List Logon Scripts", () => gpListLogonScripts())
              }
            />
            <OutputPanel output={o("List Logon Scripts")} />
            <ToolBtn
              label="View Startup Scripts"
              status={t("View Startup Scripts")}
              onRun={() =>
                runTool("View Startup Scripts", async () => {
                  const { runPs } = await import("@/lib/tauri-commands");
                  const result = await runPs(
                    "Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' | Format-Table -AutoSize -Wrap | Out-String -Width 4096",
                    undefined,
                    10
                  );
                  return result.success
                    ? result.stdout.trim() || "No startup scripts found."
                    : `Failed: ${result.stderr}`;
                })
              }
            />
            <OutputPanel output={o("View Startup Scripts")} />
            <ToolBtn
              label="NETLOGON Share Check"
              status={t("NETLOGON Share Check")}
              onRun={() =>
                runTool("NETLOGON Share Check", () =>
                  gpCheckDomainShares()
                )
              }
            />
            <OutputPanel output={o("NETLOGON Share Check")} />
            <ToolBtn
              label="SYSVOL Share Check"
              status={t("SYSVOL Share Check")}
              onRun={() =>
                runTool("SYSVOL Share Check", () =>
                  gpCheckDomainShares()
                )
              }
            />
            <OutputPanel output={o("SYSVOL Share Check")} />
          </div>
        </div>
      )}
    </div>
  );
}
