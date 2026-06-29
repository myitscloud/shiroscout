// src/app/sidenav-icons.tsx
//
// SVG icon components for the sidebar navigation.
// Extracted from sidenav-config.tsx to reduce the config file to declarative data.

import type React from "react";

// Base SVG wrapper — every icon uses these props except for specific tweaks
function SvgIcon({
  children,
  title,
}: {
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <svg
      fill="none"
      height="15"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="15"
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

export const DashboardIcon = () => (
  <SvgIcon>
    <rect height="7" width="7" x="3" y="3" />
    <rect height="7" width="7" x="14" y="3" />
    <rect height="7" width="7" x="14" y="14" />
    <rect height="7" width="7" x="3" y="14" />
  </SvgIcon>
);

export const DiskIcon = () => (
  <SvgIcon>
    <ellipse cx="12" cy="5" rx="9" ry="3" />
    <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
    <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
  </SvgIcon>
);

export const NetworkIcon = () => (
  <SvgIcon>
    <circle cx="12" cy="5" r="3" />
    <circle cx="5" cy="19" r="3" />
    <circle cx="19" cy="19" r="3" />
    <line x1="12" x2="12" y1="8" y2="14" />
    <line x1="12" x2="5" y1="14" y2="16" />
    <line x1="12" x2="19" y1="14" y2="16" />
  </SvgIcon>
);

export const QuickFixesIcon = () => (
  <SvgIcon>
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </SvgIcon>
);

export const AdvancedIcon = () => (
  <SvgIcon>
    <line x1="4" x2="4" y1="21" y2="14" />
    <line x1="4" x2="4" y1="10" y2="3" />
    <line x1="12" x2="12" y1="21" y2="12" />
    <line x1="12" x2="12" y1="8" y2="3" />
    <line x1="20" x2="20" y1="21" y2="16" />
    <line x1="20" x2="20" y1="12" y2="3" />
    <line x1="1" x2="7" y1="14" y2="14" />
    <line x1="9" x2="15" y1="8" y2="8" />
    <line x1="17" x2="23" y1="16" y2="16" />
  </SvgIcon>
);

export const UsersIcon = () => (
  <SvgIcon>
    <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
    <circle cx="12" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
  </SvgIcon>
);

export const ServicesIcon = () => (
  <SvgIcon>
    <rect height="8" rx="2" width="20" x="2" y="2" />
    <rect height="8" rx="2" width="20" x="2" y="14" />
    <line x1="6" x2="6.01" y1="6" y2="6" />
    <line x1="6" x2="6.01" y1="18" y2="18" />
  </SvgIcon>
);

export const AiDiagnosticsIcon = () => (
  <SvgIcon>
    <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
  </SvgIcon>
);

export const FixHistoryIcon = () => (
  <SvgIcon>
    <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
    <polyline points="9 22 9 12 15 12 15 22" />
  </SvgIcon>
);

export const SystemInfoIcon = () => (
  <SvgIcon>
    <rect height="16" rx="2" width="16" x="4" y="4" />
    <rect height="6" width="6" x="9" y="9" />
    <line x1="9" x2="9" y1="1" y2="4" />
    <line x1="15" x2="15" y1="1" y2="4" />
    <line x1="9" x2="9" y1="20" y2="23" />
    <line x1="15" x2="15" y1="20" y2="23" />
    <line x1="20" x2="23" y1="9" y2="9" />
    <line x1="20" x2="23" y1="14" y2="14" />
    <line x1="1" x2="4" y1="9" y2="9" />
    <line x1="1" x2="4" y1="14" y2="14" />
  </SvgIcon>
);

export const RemoteToolsIcon = () => (
  <SvgIcon>
    <path d="M5 12.55a11 11 0 0114.08 0" />
    <path d="M1.42 9a16 16 0 0121.16 0" />
    <path d="M8.53 16.11a6 6 0 016.95 0" />
    <line x1="12" x2="12.01" y1="20" y2="20" />
  </SvgIcon>
);

export const RdmIcon = () => (
  <SvgIcon>
    <rect height="14" rx="2" width="20" x="2" y="5" />
    <line x1="2" x2="22" y1="10" y2="10" />
    <line x1="8" x2="16" y1="2" y2="2" />
    <line x1="12" x2="12" y1="2" y2="5" />
  </SvgIcon>
);

export const ScheduledTasksIcon = () => (
  <SvgIcon>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </SvgIcon>
);

export const InstalledSoftwareIcon = () => (
  <SvgIcon>
    <rect height="7" rx="1" width="7" x="3" y="3" />
    <rect height="7" rx="1" width="7" x="14" y="3" />
    <rect height="7" rx="1" width="7" x="3" y="14" />
    <path d="M17.5 14.5l3 3-3 3M14 17.5h3" />
  </SvgIcon>
);

export const NetworkConfigIcon = () => (
  <SvgIcon>
    <line x1="1" x2="23" y1="1" y2="23" />
    <line x1="23" x2="1" y1="1" y2="23" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="12" cy="12" r="10" />
  </SvgIcon>
);

export const PerformanceIcon = () => (
  <SvgIcon>
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </SvgIcon>
);

export const RegistryBrowserIcon = () => (
  <SvgIcon>
    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
    <circle cx="12" cy="12" r="2" />
  </SvgIcon>
);

export const FileExplorerIcon = () => (
  <SvgIcon>
    <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
    <line x1="12" x2="12" y1="11" y2="17" />
    <line x1="9" x2="15" y1="14" y2="14" />
  </SvgIcon>
);

export const PsConsoleIcon = () => (
  <SvgIcon>
    <polyline points="4 17 10 11 4 5" />
    <line x1="12" x2="20" y1="19" y2="19" />
  </SvgIcon>
);

export const StartupIcon = () => (
  <SvgIcon>
    <polygon points="5 3 19 12 5 21 5 3" />
  </SvgIcon>
);

export const GroupPolicyIcon = () => (
  <SvgIcon>
    <circle cx="12" cy="12" r="10" />
    <line x1="2" x2="22" y1="12" y2="12" />
    <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
  </SvgIcon>
);

export const AdUsersIcon = () => (
  <SvgIcon>
    <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </SvgIcon>
);

export const SccmUpdatesIcon = () => (
  <SvgIcon>
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
  </SvgIcon>
);

export const SccmActionsIcon = () => (
  <SvgIcon>
    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
  </SvgIcon>
);

export const SoftwareCenterIcon = () => (
  <SvgIcon>
    <rect height="18" rx="2" width="18" x="3" y="3" />
    <path d="M9 9h6M9 12h6M9 15h4" />
  </SvgIcon>
);

export const EventViewerIcon = () => (
  <SvgIcon>
    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" x2="8" y1="13" y2="13" />
    <line x1="16" x2="8" y1="17" y2="17" />
  </SvgIcon>
);

export const SecurityLogsIcon = () => (
  <SvgIcon>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </SvgIcon>
);

export const IntegrationsIcon = () => (
  <SvgIcon>
    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
  </SvgIcon>
);

export const WebhooksIcon = () => (
  <SvgIcon>
    <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
  </SvgIcon>
);

export const TicketsIcon = () => (
  <SvgIcon>
    <path d="M20 12V8H6a2 2 0 01-2-2c0-1.1.9-2 2-2h12v4" />
    <path d="M4 6v12c0 1.1.9 2 2 2h14v-4" />
    <path d="M18 12a2 2 0 000 4h4v-4z" />
  </SvgIcon>
);

export const PlaybookIcon = () => (
  <SvgIcon>
    <polygon fill="currentColor" points="5 3 19 12 5 21 5 3" stroke="none" />
  </SvgIcon>
);

export const EntraIntuneIcon = () => (
  <SvgIcon>
    <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
  </SvgIcon>
);

export const FleetIcon = () => (
  <SvgIcon>
    <rect height="5" rx="1" width="6" x="2" y="2" />
    <path d="M3 10h4M5 7v3" />
    <rect height="5" rx="1" width="6" x="16" y="2" />
    <path d="M17 10h4M19 7v3" />
    <rect height="5" rx="1" width="6" x="2" y="14" />
    <path d="M3 22h4M5 19v3" />
    <rect height="5" rx="1" width="6" x="16" y="14" />
    <path d="M17 22h4M19 19v3" />
  </SvgIcon>
);

export const PlaybackIcon = () => (
  <SvgIcon>
    <circle cx="12" cy="12" r="10" />
    <polygon points="10 8 16 12 10 16 10 8" />
  </SvgIcon>
);

export const BatchOpsIcon = () => (
  <SvgIcon>
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <path d="M8 21h8" />
    <path d="M12 17v4" />
    <path d="M7 10l3 3-3 3" />
    <path d="M14 13h3" />
  </SvgIcon>
);

export const NetMonIcon = () => (
  <SvgIcon>
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </SvgIcon>
);

export const EscalationIcon = () => (
  <SvgIcon>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="M12 8v4" />
    <path d="M12 16h.01" />
  </SvgIcon>
);

export const KpiIcon = () => (
  <SvgIcon>
    <path d="M3 3v18h18" />
    <path d="M7 16l4-8 4 4 4-6" />
  </SvgIcon>
);

export const AgentIcon = () => (
  <SvgIcon>
    <circle cx="12" cy="5" r="2.5" />
    <circle cx="5" cy="19" r="2.5" />
    <circle cx="19" cy="19" r="2.5" />
    <line x1="10" y1="7" x2="7" y2="17" />
    <line x1="14" y1="7" x2="17" y2="17" />
    <line x1="7.5" y1="17" x2="16.5" y2="17" />
  </SvgIcon>
);

export const TelemetryNoiseFilterIcon = () => (
  <SvgIcon>
    <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
    <line x1="2" y1="3" x2="22" y2="3" />
  </SvgIcon>
);

export const SettingsIcon = () => (
  <SvgIcon>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
  </SvgIcon>
);
