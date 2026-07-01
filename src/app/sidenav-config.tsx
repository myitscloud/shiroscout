// src/app/sidenav-config.tsx
//
// Declarative navigation config for ShiroSidenav.
// v2 — Restructured with CONNECTED HOST, AI ASSISTANT, DOMAIN & FLEET,
// LOCAL SYSTEM, and CONFIGURATION sections.
//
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
  IntegrationsIcon,
  KpiIcon,
  NetworkIcon,
  NetMonIcon,
  PerformanceIcon,
  PlaybackIcon,
  PlaybookIcon,
  PsConsoleIcon,
  QuickFixesIcon,
  RemoteToolsIcon,
  SccmActionsIcon,
  SccmUpdatesIcon,
  ScheduledTasksIcon,
  SettingsIcon,
  SoftwareCenterIcon,
  TelemetryNoiseFilterIcon,
  TicketsIcon,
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
  /** Items in this section */
  items: NavItemDef[];
  /** Section heading text */
  title: string;
  /**
   * If true, this section only becomes active when a hostname is connected.
   * When pcName is empty the whole section is dimmed with a
   * "Connect to a host first" tooltip.
   */
  hostRequired?: boolean;
  /**
   * If true, items in this section always run on the local machine.
   * When a remote host IS connected, a subtle lock icon is shown to
   * indicate "this runs locally regardless."
   */
  hostLocked?: boolean;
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

// ─── Nav config — v2 restructured ─────────────────────────────
export const NAV_SECTIONS: NavSectionDef[] = [
  {
    title: "CONNECTED HOST",
    hostRequired: true,
    items: [
      item("Dashboard", "/dashboard", DashboardIcon),
      item("Desktop Health", "/fix/desktop-health", QuickFixesIcon),
      item("Disk", "/fix/disk", DiskIcon),
      item("Network", "/fix/network", NetworkIcon),
      item("System Monitor", "/tools/system-monitor", PerformanceIcon, {
        text: "New",
        variant: "new",
      }),
      item("Windows Update", "/logs/windows-update", ScheduledTasksIcon),
      item("Log Viewer", "/logs/log-viewer", EventViewerIcon, {
        text: "New",
        variant: "new",
      }),
      item("Device Manager", "/tools/device-manager", QuickFixesIcon),
      item("Registry", "/tools/registry-browser", FileExplorerIcon),
      item("Performance Monitor", "/tools/perf-monitor", PerformanceIcon),
      item("File Explorer", "/tools/file-explorer", FileExplorerIcon, {
        text: "New",
        variant: "new",
      }),
      item("Scheduled Tasks", "/tools/scheduled-tasks", ScheduledTasksIcon),
      item("Remote Tools", "/tools/remote", RemoteToolsIcon),
      item("PS Console", "/tools/terminal-console", PsConsoleIcon),
      item("Fix Library", "/fix/quick-fixes", QuickFixesIcon),
      item("Playbook Engine", "/tools/playbooks", PlaybookIcon),
    ],
  },
  {
    title: "AI ASSISTANT",
    items: [
      item("AI Diagnostics", "/ai/diagnostics", AiDiagnosticsIcon, {
        text: "LLM",
        variant: "ai",
      }),
      item("Fix History", "/ai/fix-history", FixHistoryIcon),
      item("Triage Board", "/tools/escalation", EscalationIcon, {
        text: "New",
        variant: "new",
      }),
    ],
  },
  {
    title: "DOMAIN & FLEET",
    items: [
      item("Fleet View", "/tools/fleet", FleetIcon, {
        text: "Active",
        variant: "new",
      }),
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
      item("SCCM Actions", "/sccm/actions", SccmActionsIcon),
      item("Software Center", "/sccm/software-center", SoftwareCenterIcon),
    ],
  },
  {
    title: "LOCAL SYSTEM",
    hostLocked: true,
    items: [
      item("KPI Dashboard", "/tools/kpi", KpiIcon, {
        text: "New",
        variant: "new",
      }),
      item("Batch Ops", "/tools/batchops", BatchOpsIcon, {
        text: "New",
        variant: "new",
      }),
      item("Agent Orchestrator", "/tools/agents", AgentIcon, {
        text: "New",
        variant: "new",
      }),
      item("Telemetry Filter", "/tools/telemetry-noise-filter", TelemetryNoiseFilterIcon, {
        text: "New",
        variant: "new",
      }),
      item("ETW Monitor", "/tools/etw-monitor", NetMonIcon, {
        text: "New",
        variant: "new",
      }),
      item("Session Playback", "/tools/session-playback", PlaybackIcon, {
        text: "New",
        variant: "new",
      }),
      item("Network Monitor", "/tools/network-monitor", NetMonIcon, {
        text: "New",
        variant: "new",
      }),
    ],
  },
  {
    title: "CONFIGURATION",
    items: [
      item("Integrations", "/integrations", IntegrationsIcon),
      item("Custom Webhooks", "/integrations/custom-webhooks", WebhooksIcon),
      item("Tickets", "/integrations/tickets", TicketsIcon),
      item("Settings", "/settings", SettingsIcon),
    ],
  },
];