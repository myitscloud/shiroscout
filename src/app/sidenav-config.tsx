// src/app/sidenav-config.tsx
//
// Declarative navigation config for ShiroSidenav.
// Icons are imported from sidenav-icons.tsx — no inline SVG boilerplate here.

import type React from "react";
import {
  AdUsersIcon,
  AgentIcon,
  AiDiagnosticsIcon,
  BatchOpsIcon,
  DashboardIcon,
  DiskIcon,
  EntraIntuneIcon,
  EscalationIcon,
  EventViewerIcon,
  FileExplorerIcon,
  FixHistoryIcon,
  FleetIcon,
  GroupPolicyIcon,
  InstalledSoftwareIcon,
  IntegrationsIcon,
  KpiIcon,
  NetworkIcon,
  NetMonIcon,
  PerformanceIcon,
  PlaybackIcon,
  PlaybookIcon,
  PsConsoleIcon,
  QuickFixesIcon,
  RdmIcon,
  RemoteToolsIcon,
  SccmActionsIcon,
  SccmUpdatesIcon,
  ScheduledTasksIcon,
  SecurityLogsIcon,
  ServicesIcon,
  SettingsIcon,
  SoftwareCenterIcon,
  StartupIcon,
  TelemetryNoiseFilterIcon,
  TicketsIcon,
  UsersIcon,
  WebhooksIcon,
} from "./sidenav-icons";

// ─── Types ────────────────────────────────────────────────────
export interface NavItemDef {
  badge?: {
    text: string;
    variant: "err" | "warn" | "info" | "ai" | "new" | "ad";
  };
  icon: React.ReactNode;
  label: string;
  path: string;
}

export interface NavSectionDef {
  items: NavItemDef[];
  title: string;
}

// ─── Helper — build a nav item with an icon component ─────────
function item(
  label: string,
  path: string,
  Icon: React.FC,
  badge?: NavItemDef["badge"]
): NavItemDef {
  return { label, path, icon: <Icon />, ...(badge ? { badge } : {}) };
}

// ─── Nav config ───────────────────────────────────────────────
export const NAV_SECTIONS: NavSectionDef[] = [
  {
    title: "Overview",
    items: [
      item("Dashboard", "/dashboard", DashboardIcon),
      item("Fleet View", "/tools/fleet", FleetIcon, {
        text: "New",
        variant: "new",
      }),
      item("Desktop Health", "/fix/desktop-health", QuickFixesIcon),
    ],
  },
  {
    title: "Run",
    items: [
      item("Fix Library", "/fix/quick-fixes", QuickFixesIcon),
      item("Disk", "/fix/disk", DiskIcon),
      item("Network", "/fix/network", NetworkIcon),
      item("PS Console", "/tools/terminal-console", PsConsoleIcon, {
        text: "New",
        variant: "new",
      }),
    ],
  },
  {
    title: "AI Assistant",
    items: [
      item("AI Diagnostics", "/ai/diagnostics", AiDiagnosticsIcon, {
        text: "LLM",
        variant: "ai",
      }),
      item("Fix History", "/ai/fix-history", FixHistoryIcon),
    ],
  },
  {
    title: "Tools",
    items: [
      item("Playbooks", "/tools/playbooks", PlaybookIcon),
      item("Session Playback", "/tools/session-playback", PlaybackIcon, {
        text: "New",
        variant: "new",
      }),
      item("Remote Tools", "/tools/remote", RemoteToolsIcon),
      item("RDM", "/tools/rdm", RdmIcon, { text: "New", variant: "new" }),
      item("File Explorer", "/tools/file-explorer", FileExplorerIcon, {
        text: "New",
        variant: "new",
      }),
      item("Batch Ops", "/tools/batchops", BatchOpsIcon, {
        text: "New",
        variant: "new",
      }),
      item("Network Monitor", "/tools/network-monitor", NetMonIcon, {
        text: "New",
        variant: "new",
      }),
      item("Agent Orchestrator", "/tools/agents", AgentIcon, {
        text: "New",
        variant: "new",
      }),
      item("Triage Board", "/tools/escalation", EscalationIcon, {
        text: "New",
        variant: "new",
      }),
      item("Telemetry Noise Filter", "/tools/telemetry-noise-filter", TelemetryNoiseFilterIcon, {
        text: "New",
        variant: "new",
      }),
    ],
  },
  {
    title: "System",
    items: [
      item("KPI Dashboard", "/tools/kpi", KpiIcon, {
        text: "New",
        variant: "new",
      }),
      item("Users", "/fix/users", UsersIcon),
      item("Services", "/fix/services", ServicesIcon, {
        text: "1",
        variant: "err",
      }),
      item("Processes", "/tools/processes", PerformanceIcon),
      item("Software", "/tools/software", InstalledSoftwareIcon),
      item("Startup", "/tools/startup", StartupIcon),
      item("Windows Update", "/logs/windows-update", ScheduledTasksIcon),
    ],
  },
  {
    title: "DOMAIN TOOLS",
    items: [
      item("Group Policy", "/tools/gp", GroupPolicyIcon, {
        text: "AD",
        variant: "ad",
      }),
      item("AD Users", "/tools/ad-users", AdUsersIcon, {
        text: "AD",
        variant: "ad",
      }),
      item("Entra & Intune", "/tools/entra-intune", EntraIntuneIcon, {
        text: "Cloud",
        variant: "info",
      }),
      item("SCCM Updates", "/sccm/updates", SccmUpdatesIcon, {
        text: "!",
        variant: "warn",
      }),
      item("Action Items", "/sccm/actions", SccmActionsIcon),
      item("Software Center", "/sccm/software-center", SoftwareCenterIcon),
    ],
  },
  {
    title: "Logs",
    items: [
      item("Event Viewer", "/logs/event-logs", EventViewerIcon),
      item("Security", "/logs/security", SecurityLogsIcon, {
        text: "2",
        variant: "err",
      }),
      item("Application", "/logs/application", InstalledSoftwareIcon),
      item("Network Logs", "/logs/network", NetworkIcon),
    ],
  },
  {
    title: "Integrations",
    items: [
      item("Integrations", "/integrations", IntegrationsIcon),
      item("Custom Webhooks", "/integrations/custom-webhooks", WebhooksIcon),
      item("Tickets", "/integrations/tickets", TicketsIcon),
    ],
  },
  {
    title: "Settings",
    items: [item("Settings", "/settings", SettingsIcon)],
  },
];
