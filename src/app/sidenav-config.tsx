// src/app/sidenav-config.tsx
//
// Declarative navigation config for ShiroSidenav.
// Icons are imported from sidenav-icons.tsx — no inline SVG boilerplate here.

import React from "react";
import {
  DashboardIcon, DiskIcon, NetworkIcon, QuickFixesIcon,
  UsersIcon, ServicesIcon, AiDiagnosticsIcon, FixHistoryIcon,
  RemoteToolsIcon, RdmIcon, ScheduledTasksIcon,
  InstalledSoftwareIcon, PerformanceIcon,
  FileExplorerIcon, PsConsoleIcon, StartupIcon,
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
    items: [
      item("Dashboard", "/dashboard", DashboardIcon),
      item("Desktop Health", "/fix/desktop-health", QuickFixesIcon),
      item("🧪 Health Test", "/test-health", QuickFixesIcon, { text: "TEST", variant: "warn" }),
      item("⚡ Health Opt", "/test-health-optimized", QuickFixesIcon, { text: "OPT", variant: "info" }),
    ],
  },
  {
    title: "Run",
    items: [
      item("Fix Library", "/fix/quick-fixes", QuickFixesIcon),
      item("Disk", "/fix/disk", DiskIcon),
      item("Network", "/fix/network", NetworkIcon),
      item("PS Console", "/tools/terminal-console", PsConsoleIcon, { text: "New", variant: "new" }),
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
      item("Remote Tools", "/tools/remote", RemoteToolsIcon),
      item("RDM", "/tools/rdm", RdmIcon, { text: "New", variant: "new" }),
      item("File Explorer", "/tools/file-explorer", FileExplorerIcon, { text: "New", variant: "new" }),
    ],
  },
  {
    title: "System",
    items: [
      item("Users", "/fix/users", UsersIcon),
      item("Services", "/fix/services", ServicesIcon, { text: "1", variant: "err" }),
      item("Processes", "/tools/processes", PerformanceIcon),
      item("Software", "/tools/software", InstalledSoftwareIcon),
      item("Startup", "/tools/startup", StartupIcon),
      item("Windows Update", "/logs/windows-update", ScheduledTasksIcon),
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
    items: [
      item("Settings", "/settings", SettingsIcon),
    ],
  },
];