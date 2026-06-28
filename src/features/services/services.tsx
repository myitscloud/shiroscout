import { useCallback, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { useSortable } from "@/hooks/useSortable";
import { useFeatureError } from "@/hooks/useFeatureError";
import { useToast } from "@/components/notifications/useToast";
import { exportToCsv } from "@/lib/export-utils";
import {
  getServices,
  restartService as restartSvc,
  startService as startSvc,
  stopService as stopSvc,
} from "@/lib/tauri-commands";

// ─── Types ─────────────────────────────────────────────────
type ServiceStatus = "Running" | "Stopped" | "Paused" | "Starting" | "Stopping";
type StartupType = "Automatic" | "Manual" | "Disabled" | "Automatic (Delayed)";
type ActionStatus = "idle" | "running" | "done" | "error";
type FilterType = "All" | "Running" | "Stopped" | "Automatic";

interface ServiceDef {
  critical?: boolean; // Warn before stopping
  description: string;
  display: string; // Display name
  name: string; // Short service name (e.g. Spooler)
  pid?: number;
  sccmOnly?: boolean; // Only relevant when SCCM active
  startup: StartupType;
  status: ServiceStatus;
}

type ActionMap = Record<
  string,
  { start: ActionStatus; stop: ActionStatus; restart: ActionStatus }
>;

// â”€â”€â”€ Service catalog â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const SERVICES: ServiceDef[] = [
  // â”€â”€ Core Windows â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    name: "Spooler",
    display: "Print Spooler",
    status: "Stopped",
    startup: "Automatic",
    description: "Manages print jobs and printer connections",
    critical: false,
  },
  {
    name: "wuauserv",
    display: "Windows Update",
    status: "Running",
    startup: "Automatic",
    description: "Detects, downloads and installs Windows updates",
    critical: false,
  },
  {
    name: "WinDefend",
    display: "Windows Defender Antivirus",
    status: "Running",
    startup: "Automatic",
    description: "Real-time protection against malware and threats",
    critical: true,
  },
  {
    name: "BITS",
    display: "Background Intelligent Transfer",
    status: "Paused",
    startup: "Manual",
    description: "Transfers files in the background using idle bandwidth",
    critical: false,
  },
  {
    name: "RpcSs",
    display: "Remote Procedure Call (RPC)",
    status: "Running",
    startup: "Automatic",
    description: "Core Windows service â€” stopping may crash the system",
    critical: true,
    pid: 1044,
  },
  {
    name: "Dnscache",
    display: "DNS Client",
    status: "Running",
    startup: "Automatic",
    description: "Caches DNS names and registers computer name",
    critical: false,
    pid: 1388,
  },
  {
    name: "winmgmt",
    display: "Windows Management Instrumentation",
    status: "Running",
    startup: "Automatic",
    description: "Provides management information and control via WMI",
    critical: false,
    pid: 1204,
  },
  {
    name: "EventLog",
    display: "Windows Event Log",
    status: "Running",
    startup: "Automatic",
    description: "Manages events and event logs for apps and system",
    critical: true,
    pid: 988,
  },
  {
    name: "Schedule",
    display: "Task Scheduler",
    status: "Running",
    startup: "Automatic",
    description: "Enables tasks to be scheduled and run automatically",
    critical: false,
    pid: 1156,
  },
  {
    name: "LanmanServer",
    display: "Server (File Sharing)",
    status: "Running",
    startup: "Automatic",
    description: "Supports file, print, and named-pipe sharing over network",
    critical: false,
  },
  {
    name: "Netlogon",
    display: "Netlogon",
    status: "Running",
    startup: "Automatic",
    description: "Maintains a secure channel between domain controllers",
    critical: false,
    pid: 2204,
  },
  {
    name: "W32Time",
    display: "Windows Time",
    status: "Running",
    startup: "Automatic",
    description: "Maintains time synchronization across the network",
    critical: false,
  },
  {
    name: "RemoteRegistry",
    display: "Remote Registry",
    status: "Stopped",
    startup: "Disabled",
    description: "Allows remote users to modify registry settings",
    critical: false,
  },
  {
    name: "TermService",
    display: "Remote Desktop Services",
    status: "Running",
    startup: "Manual",
    description: "Allows users to connect interactively via RDP",
    critical: false,
    pid: 1720,
  },
  {
    name: "MpsSvc",
    display: "Windows Firewall",
    status: "Running",
    startup: "Automatic",
    description: "Helps protect the computer from network threats",
    critical: true,
    pid: 1480,
  },
  {
    name: "wuauserv2",
    display: "Windows Update Medic",
    status: "Running",
    startup: "Automatic (Delayed)",
    description: "Repairs Windows Update components if damaged",
    critical: false,
  },
  // â”€â”€ SCCM / ConfigMgr â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    name: "CcmExec",
    display: "SMS Agent Host (SCCM)",
    status: "Stopped",
    startup: "Automatic",
    description:
      "ConfigMgr client â€” manages software deployments and updates",
    sccmOnly: true,
  },
  {
    name: "ccmsetup",
    display: "ConfigMgr Client Setup",
    status: "Stopped",
    startup: "Manual",
    description: "Installs and updates the ConfigMgr client",
    sccmOnly: true,
  },
  // â”€â”€ Network â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    name: "Dhcp",
    display: "DHCP Client",
    status: "Running",
    startup: "Automatic",
    description: "Registers and updates IP addresses for this computer",
    critical: false,
    pid: 1044,
  },
  {
    name: "NlaSvc",
    display: "Network Location Awareness",
    status: "Running",
    startup: "Automatic",
    description: "Collects and stores network configuration information",
    critical: false,
  },
  {
    name: "iphlpsvc",
    display: "IP Helper",
    status: "Running",
    startup: "Automatic",
    description: "Provides IPv6 connectivity using IPv4 tunneling",
    critical: false,
  },
];

// â”€â”€â”€ Shared micro-components â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function StatusBadge({ status }: { status: ServiceStatus }) {
  const map: Record<
    ServiceStatus,
    { bg: string; color: string; label: string }
  > = {
    Running: { bg: ss.badgeOkBg, color: ss.badgeOk, label: "Running" },
    Stopped: { bg: ss.badgeErrBg, color: ss.badgeErr, label: "Stopped" },
    Paused: { bg: ss.badgeWarnBg, color: ss.badgeWarn, label: "Paused" },
    Starting: { bg: ss.badgeInfoBg, color: ss.badgeInfo, label: "Startingâ€¦" },
    Stopping: { bg: ss.badgeWarnBg, color: ss.badgeWarn, label: "Stoppingâ€¦" },
  };
  const { bg, color, label } = map[status];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      <div
        style={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          background: color,
          flexShrink: 0,
        }}
      />
      {label}
    </span>
  );
}

function StartupBadge({ type }: { type: StartupType }) {
  const color =
    type === "Disabled"
      ? ss.textMuted
      : type === "Manual"
        ? ss.textSecondary
        : type.startsWith("Automatic")
          ? ss.badgeInfo
          : ss.textSecondary;
  return (
    <span
      style={{
        fontSize: 10,
        color,
        fontFamily: ss.fontMono,
      }}
    >
      {type}
    </span>
  );
}

// â”€â”€â”€ Action button â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
interface SvcBtnProps {
  disabled?: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  status: ActionStatus;
  variant?: "default" | "success" | "danger";
}

function SvcBtn({
  label,
  icon,
  onClick,
  status,
  disabled,
  variant = "default",
}: SvcBtnProps) {
  const [hov, setHov] = useState(false);

  const isRunning = status === "running";
  const isDone = status === "done";
  const isError = status === "error";

  const hoverBg: Record<string, string> = {
    default: ss.bgActive,
    success: ss.badgeOkBg,
    danger: ss.badgeErrBg,
  };
  const hoverColor: Record<string, string> = {
    default: ss.textPrimary,
    success: ss.badgeOk,
    danger: ss.badgeErr,
  };
  const hoverBorder: Record<string, string> = {
    default: "#444c56",
    success: "rgba(63,185,80,.35)",
    danger: "rgba(248,81,73,.35)",
  };

  const bg = disabled
    ? "transparent"
    : isRunning
      ? ss.bgActive
      : isDone
        ? ss.badgeOkBg
        : isError
          ? ss.badgeErrBg
          : hov
            ? hoverBg[variant]
            : ss.bgRaised;

  const color = disabled
    ? ss.textMuted
    : isRunning
      ? ss.accentBlue
      : isDone
        ? ss.badgeOk
        : isError
          ? ss.badgeErr
          : hov
            ? hoverColor[variant]
            : ss.textSecondary;

  const border = disabled
    ? ss.border
    : isRunning
      ? ss.accentBlueBorder
      : isDone
        ? "rgba(63,185,80,.35)"
        : isError
          ? "rgba(248,81,73,.35)"
          : hov
            ? hoverBorder[variant]
            : ss.border;

  return (
    <button
      disabled={disabled || isRunning}
      onClick={onClick}
      onMouseEnter={() => !disabled && setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: "3px 9px",
        height: 24,
        background: bg,
        border: `1px solid ${border}`,
        borderRadius: 5,
        fontSize: 10,
        cursor: disabled || isRunning ? "not-allowed" : "pointer",
        color,
        transition: "all .12s",
        fontFamily: ss.fontUI,
        flexShrink: 0,
        opacity: disabled ? 0.4 : 1,
      }}
      title={label}
    >
      {isRunning ? (
        <svg
          fill="none"
          height="10"
          stroke={ss.accentBlue}
          strokeWidth="2.5"
          style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="10"
        >
          <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
          <polyline points="21 3 21 9 15 9" />
        </svg>
      ) : isDone ? (
        <svg
          fill="none"
          height="10"
          stroke={ss.badgeOk}
          strokeWidth="2.5"
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="10"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : isError ? (
        <svg
          fill="none"
          height="10"
          stroke={ss.badgeErr}
          strokeWidth="2.5"
          style={{ flexShrink: 0 }}
          viewBox="0 0 24 24"
          width="10"
        >
          <line x1="18" x2="6" y1="6" y2="18" />
          <line x1="6" x2="18" y1="6" y2="18" />
        </svg>
      ) : (
        <span style={{ flexShrink: 0 }}>{icon}</span>
      )}
      {label}
    </button>
  );
}

// â”€â”€â”€ Service row â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
interface ServiceRowProps {
  actions: { start: ActionStatus; stop: ActionStatus; restart: ActionStatus };
  onRestart: () => void;
  onStart: () => void;
  onStop: () => void;
  sccmLocked: boolean;
  svc: ServiceDef;
}

function ServiceRow({
  svc,
  actions,
  onStart,
  onStop,
  onRestart,
  sccmLocked,
}: ServiceRowProps) {
  const [expanded, setExpanded] = useState(false);
  const isRunning = svc.status === "Running";
  const isStopped = svc.status === "Stopped";
  const isDisabled = svc.startup === "Disabled";
  const locked = svc.sccmOnly && sccmLocked;

  return (
    <>
      <tr
        onClick={() => setExpanded((p) => !p)}
        style={{ cursor: "pointer", opacity: locked ? 0.5 : 1 }}
      >
        {/* Expand arrow */}
        <td style={{ width: 28, paddingRight: 0 }}>
          <svg
            fill="none"
            height="10"
            stroke={ss.textMuted}
            strokeWidth="2"
            style={{
              transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform .15s",
            }}
            viewBox="0 0 24 24"
            width="10"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </td>

        {/* Service name */}
        <td>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span
              style={{
                fontFamily: ss.fontMono,
                fontSize: 11,
                color: ss.textPrimary,
              }}
            >
              {svc.name}
            </span>
            {svc.critical && (
              <span
                style={{
                  fontSize: 9,
                  padding: "1px 5px",
                  borderRadius: 8,
                  background: ss.badgeErrBg,
                  color: ss.badgeErr,
                  fontFamily: ss.fontMono,
                  fontWeight: 600,
                }}
                title="Critical system service â€” stop with caution"
              >
                CRITICAL
              </span>
            )}
            {locked && (
              <span
                style={{
                  fontSize: 9,
                  padding: "1px 5px",
                  borderRadius: 8,
                  background: ss.badgeErrBg,
                  color: ss.badgeErr,
                  fontFamily: ss.fontMono,
                  fontWeight: 600,
                }}
              >
                SCCM LOCKED
              </span>
            )}
          </div>
          <div style={{ fontSize: 10, color: ss.textMuted, marginTop: 1 }}>
            {svc.display}
          </div>
        </td>

        {/* Status */}
        <td>
          <StatusBadge status={svc.status} />
        </td>

        {/* Startup */}
        <td>
          <StartupBadge type={svc.startup} />
        </td>

        {/* PID */}
        <td>
          <span
            style={{
              fontFamily: ss.fontMono,
              fontSize: 10,
              color: ss.textMuted,
            }}
          >
            {svc.pid ?? "â€”"}
          </span>
        </td>

        {/* Actions */}
        <td onClick={(e) => e.stopPropagation()}>
          <div style={{ display: "flex", gap: 5 }}>
            <SvcBtn
              disabled={locked || isRunning || isDisabled}
              icon={
                <svg
                  fill="none"
                  height="9"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  viewBox="0 0 24 24"
                  width="9"
                >
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              }
              label="Start"
              onClick={onStart}
              status={actions.start}
              variant="success"
            />
            <SvcBtn
              disabled={locked || isStopped || isDisabled || svc.critical}
              icon={
                <svg
                  fill="none"
                  height="9"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  viewBox="0 0 24 24"
                  width="9"
                >
                  <rect height="12" width="12" x="6" y="6" />
                </svg>
              }
              label="Stop"
              onClick={onStop}
              status={actions.stop}
              variant="danger"
            />
            <SvcBtn
              disabled={locked || isDisabled}
              icon={
                <svg
                  fill="none"
                  height="9"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  viewBox="0 0 24 24"
                  width="9"
                >
                  <polyline points="23 4 23 10 17 10" />
                  <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
                </svg>
              }
              label="Restart"
              onClick={onRestart}
              status={actions.restart}
              variant="default"
            />
          </div>
        </td>
      </tr>

      {/* Expanded description row */}
      {expanded && (
        <tr>
          <td />
          <td colSpan={5} style={{ paddingTop: 0, paddingBottom: 8 }}>
            <div
              style={{
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 5,
                padding: "7px 10px",
                fontSize: 11,
                color: ss.textSecondary,
                display: "flex",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <span>{svc.description}</span>
              <span
                style={{
                  fontFamily: ss.fontMono,
                  fontSize: 10,
                  color: ss.textMuted,
                }}
              >
                Service: {svc.name} ({svc.display}) â€” {svc.description}
              </span>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// â”€â”€â”€ Main Services page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export default function Services() {
  const { addLog } = useEnvironment();
  const toast = useToast();
  const onError = useFeatureError({ prefix: "Service operation" });

  const [filter, setFilter] = useState<FilterType>("All");
  const [search, setSearch] = useState("");
  const [actionMap, setActionMap] = useState<ActionMap>({});
  const [services, setServices] = useState<ServiceDef[]>(SERVICES);
  const [remoteTarget, setRemoteTarget] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    async function loadServices() {
      try {
        const target = remoteTarget || undefined;
        const svcList = await getServices(target);
        const statusMap: Record<string, ServiceStatus> = {
          Running: "Running",
          Stopped: "Stopped",
          Paused: "Paused",
          StartPending: "Starting",
          StopPending: "Stopping",
          ContinuePending: "Running",
          PausePending: "Paused",
        };
        const startMap: Record<string, StartupType> = {
          Automatic: "Automatic",
          Manual: "Manual",
          Disabled: "Disabled",
          AutomaticDelayedStart: "Automatic (Delayed)",
          Boot: "Automatic",
          System: "Automatic",
        };
        const loaded: ServiceDef[] = svcList.map((s) => {
          const existing = SERVICES.find((svc) => svc.name === s.name);
          return {
            name: s.name,
            display: s.display,
            status: statusMap[s.status] ?? "Stopped",
            startup: startMap[s.startup] ?? "Manual",
            description: existing?.description ?? "",
            pid: existing?.pid,
            critical: existing?.critical,
            sccmOnly: existing?.sccmOnly,
          };
        });
        setServices(loaded);
        addLog(
          "log-info",
          `[SVC] Loaded ${loaded.length} services${target ? ` from ${target}` : " (local)"}`
        );
      } catch (e) {
        onError(e);
      }
    }
    loadServices();
  }, [remoteTarget, refreshKey, addLog, onError]);

  // â”€â”€ Filter + search â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const filtered = useMemo(() => {
    return services.filter((svc) => {
      const matchFilter =
        filter === "All"
          ? true
          : filter === "Running"
            ? svc.status === "Running"
            : filter === "Stopped"
              ? svc.status === "Stopped"
              : svc.startup.startsWith("Automatic");

      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        svc.name.toLowerCase().includes(q) ||
        svc.display.toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q);

      return matchFilter && matchSearch;
    });
  }, [services, filter, search]);

  // â”€â”€ Sorting â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const {
    sorted,
    sortBy,
    sortDir: _sortDir,
    toggleSort,
    indicator,
  } = useSortable(filtered, "name", "asc");

  // â”€â”€ Stats â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const runningCount = services.filter((s) => s.status === "Running").length;
  const stoppedCount = services.filter((s) => s.status === "Stopped").length;
  const pausedCount = services.filter((s) => s.status === "Paused").length;

  // â”€â”€ Action runner â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const runAction = useCallback(
    async (svc: ServiceDef, action: "start" | "stop" | "restart") => {
      const target = remoteTarget || undefined;

      // Set action running
      setActionMap((prev) => ({
        ...prev,
        [svc.name]: {
          ...(prev[svc.name] ?? {
            start: "idle",
            stop: "idle",
            restart: "idle",
          }),
          [action]: "running",
        },
      }));

      addLog(
        "log-info",
        `[SVC] ${action.toUpperCase()} ${svc.name}${target ? ` on ${target}` : ""}`
      );

      try {
        if (action === "start") {
          await startSvc(svc.name, target);
        } else if (action === "stop") {
          await stopSvc(svc.name, target);
        } else {
          await restartSvc(svc.name, target);
        }

        const newStatus: ServiceStatus =
          action === "start"
            ? "Running"
            : action === "stop"
              ? "Stopped"
              : "Running";

        setServices((prev) =>
          prev.map((s) =>
            s.name === svc.name ? { ...s, status: newStatus } : s
          )
        );

        setActionMap((prev) => ({
          ...prev,
          [svc.name]: {
            ...(prev[svc.name] ?? {
              start: "idle",
              stop: "idle",
              restart: "idle",
            }),
            [action]: "done",
          },
        }));

        toast.success(
          `${svc.name} ${action} completed â€” status: ${newStatus}`
        );

        addLog(
          "log-ok",
          `[OK] ${svc.name} ${action} completed â€” status: ${newStatus}`
        );

        // Reset to idle after 3 seconds
        setTimeout(() => {
          setActionMap((prev) => ({
            ...prev,
            [svc.name]: {
              ...(prev[svc.name] ?? {
                start: "idle",
                stop: "idle",
                restart: "idle",
              }),
              [action]: "idle",
            },
          }));
        }, 3000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setActionMap((prev) => ({
          ...prev,
          [svc.name]: {
            ...(prev[svc.name] ?? {
              start: "idle",
              stop: "idle",
              restart: "idle",
            }),
            [action]: "error",
          },
        }));
        toast.error(`${svc.name} ${action} failed: ${msg}`);
        addLog("log-err", `[ERR] ${svc.name} ${action} failed: ${msg}`);
        setTimeout(() => {
          setActionMap((prev) => ({
            ...prev,
            [svc.name]: {
              ...(prev[svc.name] ?? {
                start: "idle",
                stop: "idle",
                restart: "idle",
              }),
              [action]: "idle",
            },
          }));
        }, 5000);
      }
    },
    [addLog, remoteTarget]
  );

  function getActions(name: string) {
    return actionMap[name] ?? { start: "idle", stop: "idle", restart: "idle" };
  }

  // â”€â”€ Filter tabs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function FilterTab({ label, value }: { label: string; value: FilterType }) {
    const active = filter === value;
    return (
      <button
        onClick={() => setFilter(value)}
        style={{
          padding: "5px 12px",
          borderRadius: 6,
          fontSize: 11,
          cursor: "pointer",
          fontFamily: ss.fontUI,
          background: active ? ss.bgActive : "none",
          border: `1px solid ${active ? ss.border : "transparent"}`,
          color: active ? ss.textPrimary : ss.textSecondary,
          transition: "all .12s",
        }}
      >
        {label}
      </button>
    );
  }

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      {/* Page header */}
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
              <rect height="8" rx="2" width="20" x="2" y="2" />
              <rect height="8" rx="2" width="20" x="2" y="14" />
              <line x1="6" x2="6.01" y1="6" y2="6" />
              <line x1="6" x2="6.01" y1="18" y2="18" />
            </svg>
            Windows Services
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Start, stop, and restart services â€” click a row to expand details
          </div>
        </div>

        {/* Refresh all */}
        <button
          onClick={() => {
            addLog(
              "log-info",
              `[SVC] Refreshing service list${remoteTarget ? ` from ${remoteTarget}` : ""}â€¦`
            );
            setRefreshKey((k) => k + 1);
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "6px 12px",
            borderRadius: 6,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            color: ss.textSecondary,
            fontSize: 11,
            cursor: "pointer",
            fontFamily: ss.fontUI,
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
          Refresh
        </button>
      </div>

      {/* Stat strip */}
      <div
        style={{
          display: "flex",
          gap: 10,
          marginBottom: 14,
        }}
      >
        {[
          {
            label: "Running",
            count: runningCount,
            color: ss.badgeOk,
            bg: ss.badgeOkBg,
          },
          {
            label: "Stopped",
            count: stoppedCount,
            color: ss.badgeErr,
            bg: ss.badgeErrBg,
          },
          {
            label: "Paused",
            count: pausedCount,
            color: ss.badgeWarn,
            bg: ss.badgeWarnBg,
          },
          {
            label: "Total",
            count: services.length,
            color: ss.badgeInfo,
            bg: ss.badgeInfoBg,
          },
        ].map(({ label, count, color, bg }) => (
          <div
            key={label}
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 7,
              padding: "8px 14px",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: color,
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: 11, color: ss.textSecondary }}>
              {label}
            </span>
            <span
              style={{
                fontFamily: ss.fontMono,
                fontSize: 13,
                fontWeight: 600,
                color,
                background: bg,
                padding: "0 7px",
                borderRadius: 10,
              }}
            >
              {count}
            </span>
          </div>
        ))}
      </div>

      {/* Toolbar â€” filter tabs + search */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: "6px 10px",
        }}
      >
        <FilterTab label="All" value="All" />
        <FilterTab label="Running" value="Running" />
        <FilterTab label="Stopped" value="Stopped" />
        <FilterTab label="Automatic" value="Automatic" />

        {/* Remote target */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "0 8px",
            height: 28,
          }}
          title="Enter hostname or IP for remote PC (leave empty for local)"
        >
          <svg
            fill="none"
            height="10"
            stroke={remoteTarget ? ss.accentBlue : ss.textMuted}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="10"
          >
            <rect height="14" rx="2" width="14" x="5" y="5" />
            <line x1="12" x2="12.01" y1="17" y2="17" />
          </svg>
          <input
            onChange={(e) => setRemoteTarget(e.target.value)}
            placeholder="Remote PCâ€¦"
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontMono,
              fontSize: 10,
              color: ss.textPrimary,
              width: 110,
            }}
            value={remoteTarget}
          />
          {remoteTarget && (
            <button
              onClick={() => setRemoteTarget("")}
              style={{
                background: "none",
                border: "none",
                color: ss.textMuted,
                cursor: "pointer",
                fontSize: 13,
                lineHeight: 1,
                padding: 0,
              }}
            >
              Ã—
            </button>
          )}
        </div>

        <div style={{ flex: 1 }} />

        {/* Search */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "0 10px",
            height: 28,
          }}
        >
          <svg
            fill="none"
            height="11"
            stroke={ss.textMuted}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="11"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <input
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search servicesâ€¦"
            style={{
              background: "none",
              border: "none",
              outline: "none",
              fontFamily: ss.fontUI,
              fontSize: 11,
              color: ss.textPrimary,
              width: 160,
            }}
            value={search}
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              style={{
                background: "none",
                border: "none",
                color: ss.textMuted,
                cursor: "pointer",
                fontSize: 14,
                lineHeight: 1,
                padding: 0,
              }}
            >
              Ã—
            </button>
          )}
        </div>

        <span
          style={{
            fontSize: 10,
            color: ss.textMuted,
            fontFamily: ss.fontMono,
            flexShrink: 0,
          }}
        >
          {filtered.length} / {services.length}
        </span>
        <button
          onClick={() =>
            exportToCsv(
              filtered.map((s) => ({
                Name: s.name,
                Display: s.display,
                Status: s.status,
                Startup: s.startup,
                PID: s.pid ?? "",
                Description: s.description,
              })),
              "services.csv"
            )
          }
          style={{
            padding: "5px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
          }}
          title="Export as CSV"
        >
          Export CSV
        </button>
      </div>

      {/* SCCM degraded notice */}
      {/* Services table */}
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: ss.bgRaised }}>
                <th style={{ width: 28, padding: "7px 6px 7px 10px" }} />
                <th
                  onClick={() => toggleSort("name")}
                  style={{
                    padding: "7px 10px",
                    textAlign: "left",
                    fontSize: 10,
                    fontWeight: 600,
                    color: sortBy === "name" ? ss.accentBlue : ss.textMuted,
                    textTransform: "uppercase",
                    letterSpacing: ".06em",
                    borderBottom: `1px solid ${ss.border}`,
                    cursor: "pointer",
                    userSelect: "none",
                  }}
                >
                  Service{indicator("name")}
                </th>
                <th
                  onClick={() => toggleSort("status")}
                  style={{
                    padding: "7px 10px",
                    textAlign: "left",
                    fontSize: 10,
                    fontWeight: 600,
                    color: sortBy === "status" ? ss.accentBlue : ss.textMuted,
                    textTransform: "uppercase",
                    letterSpacing: ".06em",
                    borderBottom: `1px solid ${ss.border}`,
                    cursor: "pointer",
                    userSelect: "none",
                  }}
                >
                  Status{indicator("status")}
                </th>
                <th
                  onClick={() => toggleSort("startup")}
                  style={{
                    padding: "7px 10px",
                    textAlign: "left",
                    fontSize: 10,
                    fontWeight: 600,
                    color: sortBy === "startup" ? ss.accentBlue : ss.textMuted,
                    textTransform: "uppercase",
                    letterSpacing: ".06em",
                    borderBottom: `1px solid ${ss.border}`,
                    cursor: "pointer",
                    userSelect: "none",
                  }}
                >
                  Startup{indicator("startup")}
                </th>
                <th
                  onClick={() => toggleSort("pid")}
                  style={{
                    padding: "7px 10px",
                    textAlign: "left",
                    fontSize: 10,
                    fontWeight: 600,
                    color: sortBy === "pid" ? ss.accentBlue : ss.textMuted,
                    textTransform: "uppercase",
                    letterSpacing: ".06em",
                    borderBottom: `1px solid ${ss.border}`,
                    cursor: "pointer",
                    userSelect: "none",
                  }}
                >
                  PID{indicator("pid")}
                </th>
                <th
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
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      padding: "24px",
                      textAlign: "center",
                      color: ss.textMuted,
                      fontSize: 12,
                    }}
                  >
                    No services match your filter or search.
                  </td>
                </tr>
              ) : (
                sorted.map((svc) => (
                  <ServiceRow
                    actions={getActions(svc.name)}
                    key={svc.name}
                    onRestart={() => runAction(svc, "restart")}
                    onStart={() => runAction(svc, "start")}
                    onStop={() => runAction(svc, "stop")}
                    sccmLocked={false}
                    svc={svc}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
