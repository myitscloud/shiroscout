// Nav icons extracted from sidenav.tsx — reusable SVG components
// Props match React.ComponentPropsWithoutRef<"svg"> pattern

interface IconProps {
  height?: number;
  width?: number;
}

export function DashboardIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <rect height="7" width="7" x="3" y="3" />
      <rect height="7" width="7" x="14" y="3" />
      <rect height="7" width="7" x="14" y="14" />
      <rect height="7" width="7" x="3" y="14" />
    </svg>
  );
}

export function DiskIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
    </svg>
  );
}

export function NetworkIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <circle cx="12" cy="5" r="3" />
      <circle cx="5" cy="19" r="3" />
      <circle cx="19" cy="19" r="3" />
      <line x1="12" x2="12" y1="8" y2="14" />
      <line x1="12" x2="5" y1="14" y2="16" />
      <line x1="12" x2="19" y1="14" y2="16" />
    </svg>
  );
}

export function QuickFixesIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

export function AdvancedIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <line x1="4" x2="4" y1="21" y2="14" />
      <line x1="4" x2="4" y1="10" y2="3" />
      <line x1="12" x2="12" y1="21" y2="12" />
      <line x1="12" x2="12" y1="8" y2="3" />
      <line x1="20" x2="20" y1="21" y2="16" />
      <line x1="20" x2="20" y1="12" y2="3" />
      <line x1="1" x2="7" y1="14" y2="14" />
      <line x1="9" x2="15" y1="8" y2="8" />
      <line x1="17" x2="23" y1="16" y2="16" />
    </svg>
  );
}

export function WindowsUpdateIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
    </svg>
  );
}

export function SoftwareIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <rect height="7" rx="1" width="7" x="3" y="3" />
      <rect height="7" rx="1" width="7" x="14" y="3" />
      <rect height="7" rx="1" width="7" x="3" y="14" />
      <path d="M17.5 14.5l3 3-3 3M14 17.5h3" />
    </svg>
  );
}

export function StartupIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}

export function ProcessesIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}

export function ServicesIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <rect height="8" rx="2" width="20" x="2" y="2" />
      <rect height="8" rx="2" width="20" x="2" y="14" />
      <line x1="6" x2="6.01" y1="6" y2="6" />
      <line x1="6" x2="6.01" y1="18" y2="18" />
    </svg>
  );
}

export function AiDiagnosticsIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
    </svg>
  );
}

export function FixHistoryIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

export function SystemInfoIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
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
    </svg>
  );
}

export function RemoteToolsIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M5 12.55a11 11 0 0114.08 0" />
      <path d="M1.42 9a16 16 0 0121.16 0" />
      <path d="M8.53 16.11a6 6 0 016.95 0" />
      <line x1="12" x2="12.01" y1="20" y2="20" />
    </svg>
  );
}

export function UsersIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
    </svg>
  );
}

export function GroupPolicyIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <circle cx="12" cy="12" r="10" />
      <line x1="2" x2="22" y1="12" y2="12" />
      <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
    </svg>
  );
}

export function AdUsersIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export function SccmUpdatesIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
    </svg>
  );
}

export function ActionItemsIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
    </svg>
  );
}

export function SoftwareCenterIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <rect height="18" rx="2" width="18" x="3" y="3" />
      <path d="M9 9h6M9 12h6M9 15h4" />
    </svg>
  );
}

export function EventViewerIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" x2="8" y1="13" y2="13" />
      <line x1="16" x2="8" y1="17" y2="17" />
    </svg>
  );
}

export function SecurityIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

export function ApplicationIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

export function NetworkLogsIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <circle cx="12" cy="5" r="3" />
      <circle cx="5" cy="19" r="3" />
      <circle cx="19" cy="19" r="3" />
      <line x1="12" x2="12" y1="8" y2="14" />
    </svg>
  );
}

export function ExportLogsIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" x2="12" y1="15" y2="3" />
    </svg>
  );
}

export function IntegrationsIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <circle cx="18" cy="18" r="3" />
      <circle cx="6" cy="6" r="3" />
      <path d="M13 6h3a2 2 0 012 2v7" />
      <line x1="6" x2="6" y1="9" y2="21" />
    </svg>
  );
}

export function TicketsIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <path d="M2 9a3 3 0 010-6h20a3 3 0 010 6" />
      <path d="M2 9v11a2 2 0 002 2h16a2 2 0 002-2V9" />
    </svg>
  );
}

export function SettingsIcon({ height = 15, width = 15 }: IconProps) {
  return (
    <svg fill="none" height={height} stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width={width}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
  );
}