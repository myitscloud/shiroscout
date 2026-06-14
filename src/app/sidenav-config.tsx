// src/app/sidenav-config.tsx
//
// Declarative navigation config for ShiroSidenav.
// Icons are imported from sidenav-icons.tsx — no inline SVG boilerplate here.

import React from "react";
import {
  DashboardIcon, DiskIcon, NetworkIcon, QuickFixesIcon, AdvancedIcon,
  UsersIcon, ServicesIcon, AiDiagnosticsIcon, FixHistoryIcon,
  SystemInfoIcon, RemoteToolsIcon, RdmIcon, ScheduledTasksIcon,
  InstalledSoftwareIcon, NetworkConfigIcon, PerformanceIcon,
  RegistryBrowserIcon, FileExplorerIcon, PsConsoleIcon, StartupIcon,
  GroupPolicyIcon, AdUsersIcon, SccmUpdatesIcon, SccmActionsIcon,
  SoftwareCenterIcon, EventViewerIcon, SecurityLogsIcon,
  IntegrationsIcon, WebhooksIcon, TicketsIcon, SettingsIcon,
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
function item(label: string, path: string, Icon: React.FC, badge?: NavItemDef["badge"]): NavItemDef {
  return { label, path, icon: <Icon />, ...(badge ? { badge } : {}) };
}

// ─── Nav config ───────────────────────────────────────────────
export const NAV_SECTIONS: NavSectionDef[] = [
  {
    title: "Overview",
    items: [item("Dashboard", "/dashboard", DashboardIcon)],
  },
  {
    title: "Fix It",
    items: [
      item("Desktop Health", "/fix/desktop-health", QuickFixesIcon),
      item("Disk", "/fix/disk", DiskIcon),
      item("Network", "/fix/network", NetworkIcon),
      item("Quick Fixes", "/fix/quick-fixes", QuickFixesIcon, { text: "3", variant: "err" }),
      item("Advanced", "/fix/advanced", AdvancedIcon),
      item("Users", "/fix/users", UsersIcon),
      item("Services", "/fix/services", ServicesIcon, { text: "1", variant: "err" }),
    ],
  },
  {
    title: "AI Assistant",
    items: [
      item("AI Diagnostics", "/ai/diagnostics", AiDiagnosticsIcon, { text: "LLM", variant: "ai" }),
      item("Fix History", "/ai/fix-history", FixHistoryIcon),
    ],
  },
  {
    title: "Tools",
    items: [
      item("System Info", "/tools/system-info", SystemInfoIcon),
      item("Remote Tools", "/tools/remote", RemoteToolsIcon),
      item("Remote Services", "/tools/remote-services", ServicesIcon, { text: "New", variant: "new" }),
      item("Remote Registry", "/tools/remote-registry", RegistryBrowserIcon, { text: "New", variant: "new" }),
      item("RDM", "/tools/rdm", RdmIcon, { text: "New", variant: "new" }),
      item("Scheduled Tasks", "/tools/scheduled-tasks", ScheduledTasksIcon, { text: "New", variant: "new" }),
      item("Device Manager", "/tools/device-manager", RdmIcon, { text: "New", variant: "new" }),
      item("Installed Software", "/tools/installed-software", InstalledSoftwareIcon, { text: "New", variant: "new" }),
      item("Network Config", "/tools/network-config", NetworkConfigIcon, { text: "New", variant: "new" }),
      item("Performance", "/tools/perf-monitor", PerformanceIcon, { text: "New", variant: "new" }),
      item("Registry Browser", "/tools/registry-browser", RegistryBrowserIcon, { text: "New", variant: "new" }),
      item("File Explorer", "/tools/file-explorer", FileExplorerIcon, { text: "New", variant: "new" }),
      item("PS Console", "/tools/terminal-console", PsConsoleIcon, { text: "New", variant: "new" }),
      item("Software", "/tools/software", InstalledSoftwareIcon),
      item("Startup", "/tools/startup", StartupIcon),
      item("Processes", "/tools/processes", PerformanceIcon),
    ],
  },
  {
    title: "DOMAIN TOOLS",
    items: [
      item("Group Policy", "/tools/gp", GroupPolicyIcon, { text: "AD", variant: "ad" }),
      item("AD Users", "/tools/ad-users", AdUsersIcon, { text: "AD", variant: "ad" }),
      item("SCCM Updates", "/sccm/updates", SccmUpdatesIcon, { text: "!", variant: "warn" }),
      item("Action Items", "/sccm/actions", SccmActionsIcon),
      item("Software Center", "/sccm/software-center", SoftwareCenterIcon),
    ],
  },
  {
    title: "Logs",
    items: [
      item("Event Viewer", "/logs/event-logs", EventViewerIcon),
      item("Security", "/logs/security", SecurityLogsIcon, { text: "2", variant: "err" }),
      item("Windows Update", "/logs/windows-update", ScheduledTasksIcon),
      item("Application", "/logs/application-logs", InstalledSoftwareIcon),
      item("Network Logs", "/logs/network-logs", NetworkIcon),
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
    items: [
      item("Settings", "/settings", SettingsIcon),
    ],
  },
];