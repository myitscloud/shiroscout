import { useLocation, useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { NavItem } from "@/app/nav-item";
import {
  DashboardIcon, DiskIcon, NetworkIcon, QuickFixesIcon, AdvancedIcon,
  WindowsUpdateIcon, SoftwareIcon, StartupIcon, ProcessesIcon, ServicesIcon,
  AiDiagnosticsIcon, FixHistoryIcon, SystemInfoIcon, RemoteToolsIcon,
  UsersIcon, GroupPolicyIcon, AdUsersIcon, SccmUpdatesIcon,
  ActionItemsIcon, SoftwareCenterIcon, EventViewerIcon, SecurityIcon,
  ApplicationIcon, NetworkLogsIcon, ExportLogsIcon,
  IntegrationsIcon, TicketsIcon, SettingsIcon,
} from "@/app/nav-icons";

// ─── Types ────────────────────────────────────────────────────

export interface NavItemDef {
  badge?: {
    text: string;
    variant: "err" | "warn" | "info" | "ai" | "new" | "ad";
  };
  icon: React.ReactNode;
  label: string;
  lockReason?: "domain" | "sccm";
  path: string;
}

interface NavSectionDef {
  items: NavItemDef[];
  title: string;
}

// ─── Nav item config ──────────────────────────────────────────

const NAV_SECTIONS: NavSectionDef[] = [
  {
    title: "Overview",
    items: [
      { label: "Dashboard", path: "/dashboard", icon: <DashboardIcon /> },
    ],
  },
  {
    title: "Fix It",
    items: [
      { label: "Disk", path: "/fix/disk", icon: <DiskIcon /> },
      { label: "Network", path: "/fix/network", icon: <NetworkIcon /> },
      { label: "Quick Fixes", path: "/fix/quick-fixes", icon: <QuickFixesIcon />, badge: { text: "3", variant: "err" } },
      { label: "Advanced", path: "/fix/advanced", icon: <AdvancedIcon /> },
      { label: "Windows Update", path: "/logs/windows-update", icon: <WindowsUpdateIcon />, badge: { text: "1", variant: "warn" } },
      { label: "Software", path: "/tools/software", icon: <SoftwareIcon /> },
      { label: "Startup", path: "/tools/startup", icon: <StartupIcon /> },
      { label: "Processes", path: "/tools/processes", icon: <ProcessesIcon /> },
      { label: "Services", path: "/fix/services", icon: <ServicesIcon />, badge: { text: "1", variant: "err" } },
    ],
  },
  {
    title: "AI Assistant",
    items: [
      { label: "AI Diagnostics", path: "/ai/diagnostics", icon: <AiDiagnosticsIcon />, badge: { text: "LLM", variant: "ai" } },
      { label: "Fix History", path: "/ai/fix-history", icon: <FixHistoryIcon /> },
    ],
  },
  {
    title: "Tools",
    items: [
      { label: "System Info", path: "/tools/system-info", icon: <SystemInfoIcon /> },
      { label: "Remote Tools", path: "/tools/remote", icon: <RemoteToolsIcon /> },
      { label: "Users", path: "/fix/users", icon: <UsersIcon /> },
    ],
  },
  {
    title: "DOMAIN TOOLS",
    items: [
      { label: "Group Policy", path: "/tools/gp", icon: <GroupPolicyIcon />, badge: { text: "AD", variant: "ad" }, lockReason: "domain" },
      { label: "AD Users", path: "/tools/ad-users", icon: <AdUsersIcon />, badge: { text: "AD", variant: "ad" }, lockReason: "domain" },
      { label: "SCCM Updates", path: "/sccm/updates", icon: <SccmUpdatesIcon />, badge: { text: "!", variant: "warn" }, lockReason: "sccm" },
      { label: "Action Items", path: "/sccm/actions", icon: <ActionItemsIcon />, lockReason: "sccm" },
      { label: "Software Center", path: "/sccm/software-center", icon: <SoftwareCenterIcon />, lockReason: "sccm" },
    ],
  },
  {
    title: "Logs",
    items: [
      { label: "Event Viewer", path: "/logs/event-logs", icon: <EventViewerIcon /> },
      { label: "Security", path: "/logs/security", icon: <SecurityIcon />, badge: { text: "2", variant: "err" } },
      { label: "Application", path: "/logs/application", icon: <ApplicationIcon /> },
      { label: "Network Logs", path: "/logs/network", icon: <NetworkLogsIcon /> },
      { label: "Export Logs", path: "/logs/export", icon: <ExportLogsIcon /> },
    ],
  },
  {
    title: "Integrations",
    items: [
      { label: "Integrations", path: "/integrations", icon: <IntegrationsIcon />, badge: { text: "New", variant: "new" } },
      { label: "Tickets", path: "/integrations/tickets", icon: <TicketsIcon /> },
    ],
  },
  {
    title: "",
    items: [
      { label: "Settings", path: "/settings", icon: <SettingsIcon /> },
    ],
  },
];

// ─── Main Sidenav ─────────────────────────────────────────────

export function ShiroSidenav() {
  const { env } = useEnvironment();
  const navigate = useNavigate();
  const location = useLocation();

  const isDomainLocked =
    env.envType === "workgroup" || env.envType === "checking";
  const isSccmLocked = env.sccm !== "running";

  function isLocked(item: NavItemDef) {
    if (item.lockReason === "domain") return isDomainLocked;
    if (item.lockReason === "sccm") return isSccmLocked;
    return false;
  }

  function lockTooltip(item: NavItemDef) {
    if (item.lockReason === "domain") {
      return `Domain-joined environment required\nDetected: ${env.envType === "workgroup" ? "WORKGROUP" : "checking…"}`;
    }
    if (item.lockReason === "sccm") {
      return env.sccm === "missing"
        ? "SCCM/ConfigMgr client not installed"
        : "CcmExec service not running — start it to unlock";
    }
    return "";
  }

  const sccmFooterColor = {
    checking: ss.textMuted,
    missing: ss.ledRed,
    stopped: ss.ledYellow,
    running: ss.ledGreen,
  }[env.sccm];

  const sccmFooterLedColor = {
    checking: ss.ledGrey,
    missing: ss.ledRed,
    stopped: ss.ledYellow,
    running: ss.ledGreen,
  }[env.sccm];

  const sccmFooterText = {
    checking: "CcmExec: checking…",
    missing: "CcmExec: NOT FOUND",
    stopped: "CcmExec: STOPPED",
    running: "CcmExec: RUNNING",
  }[env.sccm];

  return (
    <nav
      style={{
        width: ss.navWidth,
        background: ss.bgSurface,
        borderRight: `1px solid ${ss.border}`,
        display: "flex",
        flexDirection: "column",
        overflowY: "auto",
        flexShrink: 0,
        fontFamily: ss.fontUI,
      }}
    >
      {NAV_SECTIONS.map((section, si) => (
        <div key={si}>
          {section.title && (
            <div
              style={{
                padding: "14px 14px 4px",
                fontSize: 10,
                fontWeight: 600,
                color: ss.textMuted,
                letterSpacing: ".09em",
                textTransform: "uppercase",
              }}
            >
              {section.title}
            </div>
          )}

          {section.items.map((item) => {
            const locked = isLocked(item);
            const active =
              location.pathname === item.path ||
              (item.path === "/dashboard" && location.pathname === "/");
            const tooltip = locked ? lockTooltip(item) : "";

            return (
              <NavItem
                active={active}
                item={item}
                key={item.path}
                locked={locked}
                onClick={() => !locked && navigate(item.path)}
                tooltip={tooltip}
              />
            );
          })}

          {si < NAV_SECTIONS.length - 1 && (
            <div style={{ height: 1, background: ss.border, margin: "6px 14px" }} />
          )}
        </div>
      ))}

      <div
        style={{
          marginTop: "auto",
          padding: "10px 14px",
          borderTop: `1px solid ${ss.border}`,
        }}
      >
        <div
          style={{
            fontSize: 10,
            color: sccmFooterColor,
            fontFamily: ss.fontMono,
            display: "flex",
            alignItems: "center",
            gap: 5,
          }}
        >
          <div
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: sccmFooterLedColor,
              flexShrink: 0,
            }}
          />
          {sccmFooterText}
        </div>
      </div>
    </nav>
  );
}