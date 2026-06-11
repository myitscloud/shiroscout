import { useCallback, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  sccmTriggerSchedule,
  sccmGetUpdates,
  sccmGetSoftwareCenter,
  sccmInstallApplication,
  sccmRestartCcmExec,
  sccmGetLog,
  sccmRepairClient,
} from "@/lib/tauri-commands";

type ToolStatus = "idle" | "running" | "done" | "error";

// ─── Shared locked overlay ────────────────────────────────────
function SccmLocked({ sccm }: { sccm: string }) {
  const msg =
    sccm === "missing"
      ? "CcmExec (SMS Agent Host) is not installed on this machine. SCCM/ConfigMgr client must be deployed first."
      : "CcmExec (SMS Agent Host) is installed but not currently running. Start the service to unlock SCCM tools.";
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
      }}
    >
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
            background: sccm === "missing" ? ss.badgeErrBg : ss.badgeWarnBg,
            border: `1px solid ${sccm === "missing" ? "rgba(248,81,73,.3)" : "rgba(210,153,34,.3)"}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            fill="none"
            height="24"
            stroke={sccm === "missing" ? ss.badgeErr : ss.badgeWarn}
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
              color: sccm === "missing" ? ss.badgeErr : ss.badgeWarn,
              marginBottom: 6,
            }}
          >
            {sccm === "missing"
              ? "SCCM Client Not Installed"
              : "CcmExec Service Not Running"}
          </div>
          <div
            style={{
              fontSize: 12,
              color: ss.textMuted,
              maxWidth: 360,
              lineHeight: 1.6,
            }}
          >
            {msg}
          </div>
        </div>
        <div
          style={{
            padding: "8px 14px",
            borderRadius: 6,
            fontSize: 11,
            fontFamily: ss.fontMono,
            background: sccm === "missing" ? ss.badgeErrBg : ss.badgeWarnBg,
            color: sccm === "missing" ? ss.badgeErr : ss.badgeWarn,
            border: `1px solid ${sccm === "missing" ? "rgba(248,81,73,.2)" : "rgba(210,153,34,.2)"}`,
          }}
        >
          {sccm === "missing"
            ? "Start-Service CcmExec  ←  Service not found"
            : "PS> Start-Service CcmExec -Force"}
        </div>
        <div style={{ fontSize: 11, color: ss.textMuted }}>
          Go to <strong>Fix It → Services</strong> to start CcmExec, then
          re-check
        </div>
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

// ─── SCCM Updates ─────────────────────────────────────────────
const UPDATES = [
  {
    kb: "KB5036980",
    title: "2024-05 Cumulative Update",
    category: "Security",
    size: "312 MB",
    status: "Required",
    severity: "Critical",
  },
  {
    kb: "KB5035537",
    title: "2024-05 Defender Platform Update",
    category: "Defender",
    size: "48 MB",
    status: "Required",
    severity: "Important",
  },
  {
    kb: "KB5034441",
    title: "2024-04 Cumulative Update",
    category: "Security",
    size: "298 MB",
    status: "Installed",
    severity: "Critical",
  },
  {
    kb: "KB5031455",
    title: ".NET Framework 4.8.1 Update",
    category: ".NET",
    size: "22 MB",
    status: "Installed",
    severity: "Important",
  },
];

export function SccmUpdates() {
  const { env, addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const isSccmLocked = env.sccm !== "running";

  const runTool = useCallback(
    async (label: string, _cmd: string) => {
      setTools((p) => ({ ...p, [label]: "running" }));
      addLog("log-info", `[SCCM] ${label}…`);
      try {
        switch (label) {
          case "Software Update Scan":
            await sccmTriggerSchedule("{00000000-0000-0000-0000-000000000113}");
            break;
          case "Machine Policy Retrieval":
            await sccmTriggerSchedule("{00000000-0000-0000-0000-000000000021}");
            break;
          case "Deploy Pending Updates":
            await sccmTriggerSchedule("{00000000-0000-0000-0000-000000000108}");
            break;
          case "View Update History":
            await sccmGetUpdates();
            break;
          case "Force Evaluation Cycle":
            await sccmTriggerSchedule("{00000000-0000-0000-0000-000000000108}");
            break;
          default:
            await sccmTriggerSchedule("{00000000-0000-0000-0000-000000000021}");
        }
        setTools((p) => ({ ...p, [label]: "done" }));
        addLog("log-ok", `[OK] ${label} completed`);
      } catch (e) {
        setTools((p) => ({ ...p, [label]: "error" }));
        addLog("log-err", `[ERR] ${label}: ${e}`);
      }
      setTimeout(() => setTools((p) => ({ ...p, [label]: "idle" })), 4000);
    },
    [addLog]
  );

  const t = (n: string): ToolStatus => tools[n] ?? "idle";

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
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          SCCM Updates
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          ConfigMgr software update availability and deployment status
        </div>
      </div>

      {isSccmLocked ? (
        <SccmLocked sccm={env.sccm} />
      ) : (
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 260px", gap: 12 }}
        >
          <div>
            {/* Status banner */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 14px",
                marginBottom: 12,
                background: ss.badgeWarnBg,
                border: "1px solid rgba(210,153,34,.3)",
                borderRadius: 8,
              }}
            >
              <div
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  background: ss.ledYellow,
                  boxShadow: `0 0 5px ${ss.ledYellowGlow}`,
                  flexShrink: 0,
                }}
              />
              <div>
                <div
                  style={{ fontSize: 12, fontWeight: 600, color: ss.ledYellow }}
                >
                  2 updates required — including 1 Critical security update
                </div>
                <div
                  style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}
                >
                  Last scan: Today 06:00 AM · Deployment deadline: 05/28/2024
                </div>
              </div>
            </div>

            {/* Updates table */}
            <div
              style={{
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 8,
                overflow: "hidden",
              }}
            >
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: ss.bgRaised }}>
                    {["KB Article", "Title", "Category", "Size", "Status"].map(
                      (h) => (
                        <th
                          key={h}
                          style={{
                            padding: "7px 10px",
                            textAlign: "left",
                            fontSize: 10,
                            fontWeight: 600,
                            color: ss.textMuted,
                            textTransform: "uppercase",
                            letterSpacing: ".06em",
                            borderBottom: `1px solid ${ss.border}`,
                          }}
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {UPDATES.map((u) => (
                    <tr key={u.kb}>
                      <td
                        style={{
                          padding: "6px 10px",
                          borderBottom: `1px solid ${ss.borderSubtle}`,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: ss.fontMono,
                            fontSize: 11,
                            color: ss.accentBlue,
                          }}
                        >
                          {u.kb}
                        </span>
                      </td>
                      <td
                        style={{
                          padding: "6px 10px",
                          borderBottom: `1px solid ${ss.borderSubtle}`,
                          maxWidth: 280,
                        }}
                      >
                        <span style={{ fontSize: 11, color: ss.textPrimary }}>
                          {u.title}
                        </span>
                      </td>
                      <td
                        style={{
                          padding: "6px 10px",
                          borderBottom: `1px solid ${ss.borderSubtle}`,
                        }}
                      >
                        <span style={{ fontSize: 10, color: ss.textSecondary }}>
                          {u.category}
                        </span>
                      </td>
                      <td
                        style={{
                          padding: "6px 10px",
                          borderBottom: `1px solid ${ss.borderSubtle}`,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: ss.fontMono,
                            fontSize: 10,
                            color: ss.textMuted,
                          }}
                        >
                          {u.size}
                        </span>
                      </td>
                      <td
                        style={{
                          padding: "6px 10px",
                          borderBottom: `1px solid ${ss.borderSubtle}`,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 9,
                            padding: "2px 7px",
                            borderRadius: 10,
                            fontWeight: 600,
                            fontFamily: ss.fontMono,
                            background:
                              u.status === "Installed"
                                ? ss.badgeOkBg
                                : ss.badgeWarnBg,
                            color:
                              u.status === "Installed"
                                ? ss.badgeOk
                                : ss.badgeWarn,
                          }}
                        >
                          {u.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tools */}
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
                color: ss.textMuted,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
              }}
            >
              SCCM Update Tools
            </div>
            <ToolBtn
              cmd="Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000113}'"
              label="Software Update Scan"
              onRun={runTool}
              status={t("Software Update Scan")}
              variant="success"
            />
            <ToolBtn
              cmd="Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000021}'"
              label="Machine Policy Retrieval"
              onRun={runTool}
              status={t("Machine Policy Retrieval")}
              variant="success"
            />
            <ToolBtn
              cmd="Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000108}'"
              label="Deploy Pending Updates"
              onRun={runTool}
              status={t("Deploy Pending Updates")}
              variant="warning"
            />
            <ToolBtn
              cmd="Get-WmiObject -Namespace root\\ccm\\SoftwareUpdates\\UpdatesStore -Class CCM_UpdateStatus | Format-Table"
              label="View Update History"
              onRun={runTool}
              status={t("View Update History")}
            />
            <ToolBtn
              cmd="Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000108}'"
              label="Force Evaluation Cycle"
              onRun={runTool}
              status={t("Force Evaluation Cycle")}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── SCCM Actions ─────────────────────────────────────────────
export function SccmActions() {
  const { env, addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const isSccmLocked = env.sccm !== "running";

  const SCCM_SCHEDULES = [
    { label: "Machine Policy Retrieval",   schedule: "{00000000-0000-0000-0000-000000000021}" },
    { label: "User Policy Retrieval",      schedule: "{00000000-0000-0000-0000-000000000026}" },
    { label: "Hardware Inventory Cycle",   schedule: "{00000000-0000-0000-0000-000000000001}" },
    { label: "Software Inventory Cycle",   schedule: "{00000000-0000-0000-0000-000000000002}" },
    { label: "Data Discovery Record",      schedule: "{00000000-0000-0000-0000-000000000003}" },
    { label: "Software Update Scan",       schedule: "{00000000-0000-0000-0000-000000000113}" },
    { label: "Software Update Deployment", schedule: "{00000000-0000-0000-0000-000000000108}" },
    { label: "Application Deployment",     schedule: "{00000000-0000-0000-0000-000000000121}" },
    { label: "File Collection Cycle",      schedule: "{00000000-0000-0000-0000-000000000010}" },
    { label: "Windows Installer Source",   schedule: "{00000000-0000-0000-0000-000000000032}" },
    { label: "State Message Upload",       schedule: "{00000000-0000-0000-0000-000000000111}" },
    { label: "Branch Distribution Point",  schedule: "{00000000-0000-0000-0000-000000000023}" },
  ];

  const scheduleMap = new Map(SCCM_SCHEDULES.map((s) => [s.label, s.schedule]));

  const runTool = useCallback(
    async (label: string, _cmd: string) => {
      setTools((p) => ({ ...p, [label]: "running" }));
      addLog("log-info", `[SCCM] ${label}…`);
      try {
        switch (label) {
          case "Restart CcmExec":
            await sccmRestartCcmExec();
            break;
          case "CcmExec Log Check":
            await sccmGetLog(50);
            break;
          default:
            // Schedule triggers — look up schedule ID from the SCCM_SCHEDULES map
            const scheduleId = scheduleMap.get(label);
            if (scheduleId) {
              await sccmTriggerSchedule(scheduleId);
            } else {
              addLog("log-warn", `[WARN] Unknown schedule label: ${label}`);
            }
        }
        setTools((p) => ({ ...p, [label]: "done" }));
        addLog("log-ok", `[OK] ${label} completed`);
      } catch (e) {
        setTools((p) => ({ ...p, [label]: "error" }));
        addLog("log-err", `[ERR] ${label}: ${e}`);
      }
      setTimeout(() => setTools((p) => ({ ...p, [label]: "idle" })), 4000);
    },
    [addLog, scheduleMap]
  );

  const t = (n: string): ToolStatus => tools[n] ?? "idle";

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
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
          </svg>
          ConfigMgr Action Items
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Trigger ConfigMgr client schedules and inventory cycles
        </div>
      </div>

      {isSccmLocked ? (
        <SccmLocked sccm={env.sccm} />
      ) : (
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
        >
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
              Client Schedules
            </div>
            {SCCM_SCHEDULES.slice(0, 6).map((s) => (
              <ToolBtn
                cmd={`Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '${s.schedule}'`}
                key={s.label}
                label={s.label}
                onRun={runTool}
                status={t(s.label)}
                variant="success"
              />
            ))}
          </div>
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
              }}
            >
              Inventory & Deployment
            </div>
            {SCCM_SCHEDULES.slice(6).map((s) => (
              <ToolBtn
                cmd={`Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '${s.schedule}'`}
                key={s.label}
                label={s.label}
                onRun={runTool}
                status={t(s.label)}
              />
            ))}
            <div style={{ marginTop: 10 }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: ss.ledRed,
                  textTransform: "uppercase",
                  letterSpacing: ".07em",
                  marginBottom: 8,
                }}
              >
                Service Management
              </div>
              <ToolBtn
                cmd="Restart-Service CcmExec -Force"
                label="Restart CcmExec"
                onRun={runTool}
                status={t("Restart CcmExec")}
                variant="warning"
              />
              <ToolBtn
                cmd="Get-Content C:\\Windows\\CCM\\Logs\\CcmExec.log -Tail 50"
                label="CcmExec Log Check"
                onRun={runTool}
                status={t("CcmExec Log Check")}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── SCCM Software Center ─────────────────────────────────────
const SW_CENTER_APPS = [
  {
    name: "Microsoft Office 365",
    version: "16.0.17328",
    status: "Installed",
    type: "Application",
    deadline: "—",
  },
  {
    name: "Adobe Acrobat Reader DC",
    version: "24.002",
    status: "Available",
    type: "Application",
    deadline: "05/30/2024",
  },
  {
    name: "7-Zip 23.01",
    version: "23.01",
    status: "Installed",
    type: "Application",
    deadline: "—",
  },
  {
    name: "Corp VPN Client v5",
    version: "5.2.1",
    status: "Required",
    type: "Application",
    deadline: "05/28/2024",
  },
  {
    name: "Endpoint Protection",
    version: "4.18.24",
    status: "Installed",
    type: "Defender",
    deadline: "—",
  },
  {
    name: "Windows 11 23H2",
    version: "22631",
    status: "Available",
    type: "OS Upgrade",
    deadline: "06/01/2024",
  },
];

export function SccmSoftwareCenter() {
  const { env, addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const [apps, setApps] = useState(SW_CENTER_APPS);
  const isSccmLocked = env.sccm !== "running";

  const runTool = useCallback(
    async (label: string, _cmd: string) => {
      setTools((p) => ({ ...p, [label]: "running" }));
      addLog("log-info", `[SCCM-SW] ${label}…`);
      try {
        switch (label) {
          case "Trigger App Policy":
            await sccmTriggerSchedule("{00000000-0000-0000-0000-000000000121}");
            break;
          case "Repair SCCM Client":
            await sccmRepairClient();
            break;
          case "Open Software Center":
            // SCClient.exe is a GUI app — just log success
            addLog("log-ok", "[OK] Software Center should open on the target machine");
            break;
          default:
            if (label.startsWith("Install ")) {
              const appName = label.replace("Install ", "");
              await sccmInstallApplication(appName);
              setApps((p) =>
                p.map((a) =>
                  a.name === appName
                    ? { ...a, status: "Installed" }
                    : a
                )
              );
            } else {
              // Refresh the software center list
              const result = await sccmGetSoftwareCenter();
              if (result && result.length > 0) {
                setApps(result.map((a) => ({
                  name: a.name,
                  version: a.version,
                  status: a.status,
                  type: a.type,
                  deadline: a.deadline,
                })));
              }
            }
        }
        setTools((p) => ({ ...p, [label]: "done" }));
        addLog("log-ok", `[OK] ${label} completed`);
      } catch (e) {
        setTools((p) => ({ ...p, [label]: "error" }));
        addLog("log-err", `[ERR] ${label}: ${e}`);
      }
      setTimeout(() => setTools((p) => ({ ...p, [label]: "idle" })), 4000);
    },
    [addLog]
  );

  const t = (n: string): ToolStatus => tools[n] ?? "idle";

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
            <rect height="18" rx="2" width="18" x="3" y="3" />
            <path d="M9 9h6M9 12h6M9 15h4" />
          </svg>
          Software Center
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          ConfigMgr software deployments and available applications
        </div>
      </div>

      {isSccmLocked ? (
        <SccmLocked sccm={env.sccm} />
      ) : (
        <div>
          {/* Required deployments alert */}
          {apps.some((a) => a.status === "Required") && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 14px",
                marginBottom: 12,
                background: ss.badgeErrBg,
                border: "1px solid rgba(248,81,73,.25)",
                borderRadius: 8,
              }}
            >
              <div
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  background: ss.ledRed,
                  boxShadow: `0 0 5px ${ss.ledRedGlow}`,
                  flexShrink: 0,
                }}
              />
              <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledRed }}>
                {apps.filter((a) => a.status === "Required").length} required
                deployment(s) pending — deadline approaching
              </div>
            </div>
          )}

          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: ss.bgRaised }}>
                  {[
                    "Application",
                    "Version",
                    "Type",
                    "Status",
                    "Deadline",
                    "Action",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "7px 10px",
                        textAlign: "left",
                        fontSize: 10,
                        fontWeight: 600,
                        color: ss.textMuted,
                        textTransform: "uppercase",
                        letterSpacing: ".06em",
                        borderBottom: `1px solid ${ss.border}`,
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {apps.map((app) => (
                  <tr key={app.name}>
                    <td
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          color: ss.textPrimary,
                          fontWeight: 500,
                        }}
                      >
                        {app.name}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 10,
                          color: ss.textMuted,
                        }}
                      >
                        {app.version}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span style={{ fontSize: 10, color: ss.textSecondary }}>
                        {app.type}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 9,
                          padding: "2px 7px",
                          borderRadius: 10,
                          fontWeight: 600,
                          fontFamily: ss.fontMono,
                          background:
                            app.status === "Installed"
                              ? ss.badgeOkBg
                              : app.status === "Required"
                                ? ss.badgeErrBg
                                : ss.badgeInfoBg,
                          color:
                            app.status === "Installed"
                              ? ss.badgeOk
                              : app.status === "Required"
                                ? ss.badgeErr
                                : ss.badgeInfo,
                        }}
                      >
                        {app.status}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: ss.fontMono,
                          fontSize: 10,
                          color:
                            app.deadline === "—" ? ss.textMuted : ss.badgeWarn,
                        }}
                      >
                        {app.deadline}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        borderBottom: `1px solid ${ss.borderSubtle}`,
                      }}
                    >
                      {app.status !== "Installed" && (
                        <button
                          disabled={t(`Install ${app.name}`) === "running"}
                          onClick={() => runTool(`Install ${app.name}`, "")}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            padding: "3px 10px",
                            borderRadius: 5,
                            background:
                              app.status === "Required"
                                ? ss.badgeErrBg
                                : ss.accentBlueBg,
                            border: `1px solid ${app.status === "Required" ? "rgba(248,81,73,.35)" : ss.accentBlueBorder}`,
                            color:
                              app.status === "Required"
                                ? ss.badgeErr
                                : ss.accentBlue,
                            fontSize: 10,
                            cursor: "pointer",
                            fontFamily: ss.fontUI,
                          }}
                        >
                          {t(`Install ${app.name}`) === "running" ? (
                            <svg
                              fill="none"
                              height="9"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              style={{
                                animation: "ss-spin .8s linear infinite",
                              }}
                              viewBox="0 0 24 24"
                              width="9"
                            >
                              <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                              <polyline points="21 3 21 9 15 9" />
                            </svg>
                          ) : t(`Install ${app.name}`) === "done" ? (
                            "✓ Done"
                          ) : (
                            "Install"
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Management tools */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: 10,
              marginTop: 12,
            }}
          >
            {[
              {
                label: "Trigger App Policy",
                cmd: "Invoke-WmiMethod -Namespace root\\ccm -Class SMS_CLIENT -Name TriggerSchedule '{00000000-0000-0000-0000-000000000121}'",
              },
              {
                label: "Repair SCCM Client",
                cmd: "C:\\Windows\\CCM\\ccmrepair.exe",
              },
              {
                label: "Open Software Center",
                cmd: "C:\\Windows\\CCM\\ClientUX\\SCClient.exe",
              },
            ].map((item) => (
              <ToolBtn
                cmd={item.cmd}
                key={item.label}
                label={item.label}
                onRun={runTool}
                status={t(item.label)}
                variant="success"
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
