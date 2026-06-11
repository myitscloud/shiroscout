import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { useThemeMode } from "@/features/shell/theme-mode";

// ─── Types ────────────────────────────────────────────────────
interface NavItemDef {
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
      {
        label: "Dashboard",
        path: "/dashboard",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <rect height="7" width="7" x="3" y="3" />
            <rect height="7" width="7" x="14" y="3" />
            <rect height="7" width="7" x="14" y="14" />
            <rect height="7" width="7" x="3" y="14" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Fix It",
    items: [
      {
        label: "Disk",
        path: "/fix/disk",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <ellipse cx="12" cy="5" rx="9" ry="3" />
            <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
            <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
          </svg>
        ),
      },
      {
        label: "Network",
        path: "/fix/network",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <circle cx="12" cy="5" r="3" />
            <circle cx="5" cy="19" r="3" />
            <circle cx="19" cy="19" r="3" />
            <line x1="12" x2="12" y1="8" y2="14" />
            <line x1="12" x2="5" y1="14" y2="16" />
            <line x1="12" x2="19" y1="14" y2="16" />
          </svg>
        ),
      },
      {
        label: "Quick Fixes",
        path: "/fix/quick-fixes",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
          </svg>
        ),
        badge: { text: "3", variant: "err" },
      },
      {
        label: "Advanced",
        path: "/fix/advanced",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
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
        ),
      },
      {
        label: "Windows Update",
        path: "/logs/windows-update",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
        ),
        badge: { text: "1", variant: "warn" },
      },
      {
        label: "Software",
        path: "/tools/software",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <rect height="7" rx="1" width="7" x="3" y="3" />
            <rect height="7" rx="1" width="7" x="14" y="3" />
            <rect height="7" rx="1" width="7" x="3" y="14" />
            <path d="M17.5 14.5l3 3-3 3M14 17.5h3" />
          </svg>
        ),
      },
      {
        label: "Startup",
        path: "/tools/startup",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
        ),
      },
      {
        label: "Processes",
        path: "/tools/processes",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
          </svg>
        ),
      },
      {
        label: "Services",
        path: "/fix/services",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <rect height="8" rx="2" width="20" x="2" y="2" />
            <rect height="8" rx="2" width="20" x="2" y="14" />
            <line x1="6" x2="6.01" y1="6" y2="6" />
            <line x1="6" x2="6.01" y1="18" y2="18" />
          </svg>
        ),
        badge: { text: "1", variant: "err" },
      },
    ],
  },
  {
    title: "AI Assistant",
    items: [
      {
        label: "AI Diagnostics",
        path: "/ai/diagnostics",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
          </svg>
        ),
        badge: { text: "LLM", variant: "ai" },
      },
      {
        label: "Fix History",
        path: "/ai/fix-history",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Tools",
    items: [
      {
        label: "System Info",
        path: "/tools/system-info",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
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
        ),
      },
      {
        label: "Remote Tools",
        path: "/tools/remote",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M5 12.55a11 11 0 0114.08 0" />
            <path d="M1.42 9a16 16 0 0121.16 0" />
            <path d="M8.53 16.11a6 6 0 016.95 0" />
            <line x1="12" x2="12.01" y1="20" y2="20" />
          </svg>
        ),
      },
      {
        label: "Remote Services",
        path: "/tools/remote-services",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <rect height="8" rx="2" width="20" x="2" y="2" />
            <rect height="8" rx="2" width="20" x="2" y="14" />
            <line x1="6" x2="6.01" y1="6" y2="6" />
            <line x1="6" x2="6.01" y1="18" y2="18" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "Remote Registry",
        path: "/tools/remote-registry",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
            <circle cx="12" cy="12" r="2" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "Users",
        path: "/fix/users",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
          </svg>
        ),
      },
      {
        label: "RDM",
        path: "/tools/rdm",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <rect height="14" rx="2" width="20" x="2" y="5" />
            <line x1="2" x2="22" y1="10" y2="10" />
            <line x1="8" x2="16" y1="2" y2="2" />
            <line x1="12" x2="12" y1="2" y2="5" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "Scheduled Tasks",
        path: "/tools/scheduled-tasks",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "Device Manager",
        path: "/tools/device-manager",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <rect height="14" rx="2" width="20" x="2" y="5" />
            <line x1="2" x2="22" y1="10" y2="10" />
            <line x1="8" x2="16" y1="2" y2="2" />
            <line x1="12" x2="12" y1="2" y2="5" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "Installed Software",
        path: "/tools/installed-software",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <rect height="7" rx="1" width="7" x="3" y="3" />
            <rect height="7" rx="1" width="7" x="14" y="3" />
            <rect height="7" rx="1" width="7" x="3" y="14" />
            <path d="M17.5 14.5l3 3-3 3M14 17.5h3" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "Network Config",
        path: "/tools/network-config",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <line x1="1" x2="23" y1="1" y2="23" />
            <line x1="23" x2="1" y1="1" y2="23" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="12" cy="12" r="10" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "Performance",
        path: "/tools/perf-monitor",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "Registry Browser",
        path: "/tools/registry-browser",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
            <circle cx="12" cy="12" r="2" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "File Explorer",
        path: "/tools/file-explorer",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
            <line x1="12" x2="12" y1="11" y2="17" />
            <line x1="9" x2="15" y1="14" y2="14" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "PS Console",
        path: "/tools/terminal-console",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <polyline points="4 17 10 11 4 5" />
            <line x1="12" x2="20" y1="19" y2="19" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
    ],
  },

  {
    title: "DOMAIN TOOLS",
    items: [
      {
        label: "Group Policy",
        path: "/tools/gp",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="2" x2="22" y1="12" y2="12" />
            <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
          </svg>
        ),
        badge: { text: "AD", variant: "ad" },
        lockReason: "domain",
      },
      {
        label: "AD Users",
        path: "/tools/ad-users",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        ),
        badge: { text: "AD", variant: "ad" },
        lockReason: "domain",
      },
      {
        label: "SCCM Updates",
        path: "/sccm/updates",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
        ),
        badge: { text: "!", variant: "warn" },
        lockReason: "sccm",
      },
      {
        label: "Action Items",
        path: "/sccm/actions",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
          </svg>
        ),
        lockReason: "sccm",
      },
      {
        label: "Software Center",
        path: "/sccm/software-center",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <rect height="18" rx="2" width="18" x="3" y="3" />
            <path d="M9 9h6M9 12h6M9 15h4" />
          </svg>
        ),
        lockReason: "sccm",
      },
    ],
  },
  {
    title: "Logs",
    items: [
      {
        label: "Event Viewer",
        path: "/logs/event-logs",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" x2="8" y1="13" y2="13" />
            <line x1="16" x2="8" y1="17" y2="17" />
          </svg>
        ),
      },
      {
        label: "Security",
        path: "/logs/security",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        ),
        badge: { text: "2", variant: "err" },
      },
      {
        label: "Application",
        path: "/logs/application",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
        ),
      },
      {
        label: "Network Logs",
        path: "/logs/network",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <circle cx="12" cy="5" r="3" />
            <circle cx="5" cy="19" r="3" />
            <circle cx="19" cy="19" r="3" />
            <line x1="12" x2="12" y1="8" y2="14" />
          </svg>
        ),
      },
      {
        label: "Export Logs",
        path: "/logs/export",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" x2="12" y1="15" y2="3" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Integrations",
    items: [
      {
        label: "Integrations",
        path: "/integrations",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <circle cx="18" cy="18" r="3" />
            <circle cx="6" cy="6" r="3" />
            <path d="M13 6h3a2 2 0 012 2v7" />
            <line x1="6" x2="6" y1="9" y2="21" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
      {
        label: "Tickets",
        path: "/integrations/tickets",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M2 9a3 3 0 010-6h20a3 3 0 010 6" />
            <path d="M2 9v11a2 2 0 002 2h16a2 2 0 002-2V9" />
          </svg>
        ),
      },
      {
        label: "Custom Webhooks",
        path: "/integrations/custom-webhooks",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
          </svg>
        ),
        badge: { text: "New", variant: "new" },
      },
    ],
  },
  {
    title: "",
    items: [
      {
        label: "Settings",
        path: "/settings",
        icon: (
          <svg
            fill="none"
            height="15"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="15"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
          </svg>
        ),
      },
    ],
  },
];

// ─── Badge component ──────────────────────────────────────────
function NavBadge({ text, variant }: { text: string; variant: string }) {
  const styles: Record<string, React.CSSProperties> = {
    err: { background: ss.badgeErrBg, color: ss.badgeErr },
    warn: { background: ss.badgeWarnBg, color: ss.badgeWarn },
    info: { background: ss.badgeInfoBg, color: ss.badgeInfo },
    ai: { background: ss.badgePurpleBg, color: ss.badgePurple },
    new: { background: ss.accentBlueBg, color: ss.accentBlue },
    ad: { background: ss.accentBlueBg, color: ss.accentBlue },
  };

  return (
    <span
      style={{
        fontSize: 9,
        padding: "1px 6px",
        borderRadius: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        ...(styles[variant] ?? styles.info),
      }}
    >
      {text}
    </span>
  );
}

// ─── Lock icon ────────────────────────────────────────────────
function LockIcon() {
  return (
    <svg
      fill="none"
      height="11"
      stroke="currentColor"
      strokeWidth="2"
      style={{ flexShrink: 0, color: ss.textMuted }}
      viewBox="0 0 24 24"
      width="11"
    >
      <rect height="11" rx="2" width="18" x="3" y="11" />
      <path d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
  );
}

// ─── Main Sidenav ─────────────────────────────────────────────
export function ShiroSidenav() {
  const { env } = useEnvironment();
  const navigate = useNavigate();
  const location = useLocation();
  const { mode, toggleMode } = useThemeMode();

  const isDomainLocked =
    env.envType === "workgroup" || env.envType === "checking";
  const isSccmLocked = env.sccm !== "running";

  function isLocked(item: NavItemDef) {
    if (item.lockReason === "domain") {
      return isDomainLocked;
    }
    if (item.lockReason === "sccm") {
      return isSccmLocked;
    }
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

  // SCCM footer status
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
          {/* Section header */}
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

          {/* Items */}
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

          {/* Section separator */}
          {si < NAV_SECTIONS.length - 1 && (
            <div
              style={{ height: 1, background: ss.border, margin: "6px 14px" }}
            />
          )}
        </div>
      ))}

      {/* Footer */}
      <div
        style={{
          marginTop: "auto",
          padding: "10px 14px",
          borderTop: `1px solid ${ss.border}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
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

          {/* Dark mode toggle */}
          <button
            onClick={toggleMode}
            title={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 26,
              height: 26,
              borderRadius: 6,
              background: "transparent",
              border: `1px solid ${ss.border}`,
              color: ss.textSecondary,
              cursor: "pointer",
              flexShrink: 0,
              transition: "all .12s",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = ss.bgHover;
              (e.currentTarget as HTMLElement).style.color = ss.textPrimary;
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = "transparent";
              (e.currentTarget as HTMLElement).style.color = ss.textSecondary;
            }}
          >
            {mode === "dark" ? (
              <svg fill="none" height="13" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="13">
                <title>Light mode</title>
                <circle cx="12" cy="12" r="5" />
                <line x1="12" x2="12" y1="1" y2="3" />
                <line x1="12" x2="12" y1="21" y2="23" />
                <line x1="4.22" x2="5.64" y1="4.22" y2="5.64" />
                <line x1="18.36" x2="19.78" y1="18.36" y2="19.78" />
                <line x1="1" x2="3" y1="12" y2="12" />
                <line x1="21" x2="23" y1="12" y2="12" />
                <line x1="4.22" x2="5.64" y1="19.78" y2="18.36" />
                <line x1="18.36" x2="19.78" y1="5.64" y2="4.22" />
              </svg>
            ) : (
              <svg fill="none" height="13" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="13">
                <title>Dark mode</title>
                <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </nav>
  );
}

// ─── Individual nav item ──────────────────────────────────────
interface NavItemProps {
  active: boolean;
  item: NavItemDef;
  locked: boolean;
  onClick: () => void;
  tooltip: string;
}

function NavItem({ item, active, locked, tooltip, onClick }: NavItemProps) {
  const [hovered, setHovered] = useState(false);
  const [tipVisible, setTipVisible] = useState(false);

  const bg = active ? ss.bgActive : hovered ? ss.bgHover : "transparent";

  const color = active
    ? ss.accentBlue
    : hovered
      ? ss.textPrimary
      : ss.textSecondary;

  const opacity = locked ? 0.45 : 1;
  const cursor = locked ? "not-allowed" : "pointer";

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => {
        setHovered(true);
        if (locked) {
          setTipVisible(true);
        }
      }}
      onMouseLeave={() => {
        setHovered(false);
        setTipVisible(false);
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 14px",
        background: locked ? "transparent" : bg,
        color: locked ? ss.textSecondary : color,
        cursor,
        borderLeft: `2px solid ${active && !locked ? ss.accentBlue : "transparent"}`,
        opacity,
        transition: "all .12s",
        userSelect: "none",
        position: "relative",
      }}
    >
      {item.icon}
      <span style={{ flex: 1, fontSize: 12 }}>{item.label}</span>
      {locked ? (
        <LockIcon />
      ) : (
        item.badge && (
          <NavBadge text={item.badge.text} variant={item.badge.variant} />
        )
      )}

      {/* Lock tooltip */}
      {locked && tipVisible && tooltip && (
        <div
          style={{
            position: "absolute",
            left: "calc(100% + 8px)",
            top: "50%",
            transform: "translateY(-50%)",
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,.3)",
            borderRadius: 5,
            padding: "6px 10px",
            fontSize: 11,
            color: ss.badgeErr,
            whiteSpace: "pre",
            zIndex: 9999,
            pointerEvents: "none",
            lineHeight: 1.5,
            maxWidth: 220,
          }}
        >
          <svg
            fill="none"
            height="11"
            stroke="currentColor"
            strokeWidth="2"
            style={{ marginRight: 4, verticalAlign: "middle" }}
            viewBox="0 0 24 24"
            width="11"
          >
            <rect height="11" rx="2" width="18" x="3" y="11" />
            <path d="M7 11V7a5 5 0 0110 0v4" />
          </svg>
          {tooltip}
        </div>
      )}
    </div>
  );
}