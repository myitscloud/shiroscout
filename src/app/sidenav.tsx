import { useLocation, useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { useAiDiagnostics } from "@/features/ai-diagnostics/ai-diagnostics-context";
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
      { label: "Quick Fixes", path: "/fix/quick-fixes", icon: <QuickFixesIcon /> },
      { label: "Advanced", path: "/fix/advanced", icon: <AdvancedIcon /> },
      { label: "Windows Update", path: "/logs/windows-update", icon: <WindowsUpdateIcon /> },
      { label: "Software", path: "/tools/software", icon: <SoftwareIcon /> },
      { label: "Startup", path: "/tools/startup", icon: <StartupIcon /> },
      { label: "Processes", path: "/tools/processes", icon: <ProcessesIcon /> },
      { label: "Services", path: "/fix/services", icon: <ServicesIcon /> },
    ],
  },
  {
    title: "AI Assistant",
    items: [
      { label: "AI Diagnostics", path: "/ai/diagnostics", icon: <AiDiagnosticsIcon /> },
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
      { label: "Group Policy", path: "/tools/gp", icon: <GroupPolicyIcon />, lockReason: "domain" },
      { label: "AD Users", path: "/tools/ad-users", icon: <AdUsersIcon />, lockReason: "domain" },
      { label: "SCCM Updates", path: "/sccm/updates", icon: <SccmUpdatesIcon />, lockReason: "sccm" },
      { label: "Action Items", path: "/sccm/actions", icon: <ActionItemsIcon />, lockReason: "sccm" },
      { label: "Software Center", path: "/sccm/software-center", icon: <SoftwareCenterIcon />, lockReason: "sccm" },
    ],
  },
  {
    title: "Logs",
    items: [
      { label: "Event Viewer", path: "/logs/event-logs", icon: <EventViewerIcon /> },
      { label: "Security", path: "/logs/security", icon: <SecurityIcon /> },
      { label: "Application", path: "/logs/application", icon: <ApplicationIcon /> },
      { label: "Network Logs", path: "/logs/network", icon: <NetworkLogsIcon /> },
      { label: "Export Logs", path: "/logs/export", icon: <ExportLogsIcon /> },
    ],
  },
  {
    title: "Integrations",
    items: [
      { label: "Integrations", path: "/integrations", icon: <IntegrationsIcon /> },
      { label: "Tickets", path: "/integrations/tickets", icon: <TicketsIcon /> },
    ],
  },
  {
    title: "Settings",
    items: [
      { label: "Settings", path: "/settings", icon: <SettingsIcon /> },
    ],
  },
];

// ─── Main Sidenav ─────────────────────────────────────────────

/**
 * DEVELOPMENT OVERRIDE — bypass domain/SCCM locks on menu items.
 * TODO: Remove this flag and restore lock behaviour before production release.
 * Tracked by: https://github.com/myitscloud-org/shiroscout/issues/119
 */
const DEV_UNLOCK = true;

export function ShiroSidenav() {
  const { env } = useEnvironment();
  const navigate = useNavigate();
  const location = useLocation();
  const ai = useAiDiagnostics();

  const isDomainLocked =
    env.envType === "workgroup" || env.envType === "checking";
  const isSccmLocked = env.sccm !== "running";

  function isLocked(item: NavItemDef) {
    if (DEV_UNLOCK) return false;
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

      {/* AI Session Indicator — visible when analysis is active */}
      {ai.analyzed && (
        <div
          style={{
            marginTop: "auto",
            padding: "10px 12px",
            background: "rgba(139,92,246,.06)",
            borderTop: `1px solid rgba(139,92,246,.2)`,
            borderBottom: `1px solid rgba(139,92,246,.2)`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              marginBottom: 6,
            }}
          >
            <span style={{ fontSize: 13 }}>🤖</span>
            <div>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: ss.badgePurple,
                  letterSpacing: ".04em",
                }}
              >
                AI Session Active
              </div>
              <div
                style={{
                  fontSize: 9,
                  color: ss.textMuted,
                  fontFamily: ss.fontMono,
                  marginTop: 1,
                }}
              >
                {ai.findings.length} finding{ai.findings.length !== 1 ? "s" : ""}
                {" · "}
                {ai.findings.filter(f => f.approveState === "done").length} fixed
              </div>
            </div>
          </div>
          <button
            onClick={() => navigate("/ai/diagnostics")}
            style={{
              width: "100%",
              padding: "5px 0",
              borderRadius: 5,
              background: ss.badgePurpleBg,
              border: "1px solid rgba(139,92,246,.3)",
              color: ss.badgePurple,
              fontSize: 10,
              cursor: "pointer",
              fontFamily: ss.fontUI,
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
            }}
          >
            <svg fill="none" height="10" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="10">
              <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
            </svg>
            Return to AI
          </button>
        </div>
      )}

      <div
        style={{
          marginTop: ai.analyzed ? 0 : "auto",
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