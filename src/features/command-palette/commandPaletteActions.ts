// Command Palette — available actions and navigation targets
//
// Each action has:
//   id     – unique stable identifier
//   label  – human-readable name (searched by palette)
//   path   – router path to navigate to
//   group  – section heading for the palette
//   icon   – emoji / symbol representation

export interface PaletteAction {
  group: string;
  icon: string;
  id: string;
  label: string;
  path: string;
}

export const PALETTE_ACTIONS: PaletteAction[] = [
  // ── Overview ─────────────────────────────────────────
  {
    id: "dashboard",
    label: "Dashboard",
    path: "/dashboard",
    group: "Overview",
    icon: "📊",
  },
  {
    id: "desktop-health",
    label: "Desktop Health",
    path: "/fix/desktop-health",
    group: "Overview",
    icon: "❤️",
  },

  // ── Fix It ───────────────────────────────────────────
  {
    id: "fixes",
    label: "Fix Library",
    path: "/fix/quick-fixes",
    group: "Fix It",
    icon: "🔧",
  },
  {
    id: "services",
    label: "Services",
    path: "/fix/services",
    group: "Fix It",
    icon: "⚙️",
  },
  {
    id: "network",
    label: "Network",
    path: "/fix/network",
    group: "Fix It",
    icon: "🌐",
  },
  { id: "disk", label: "Disk", path: "/fix/disk", group: "Fix It", icon: "💾" },
  {
    id: "users",
    label: "Users",
    path: "/fix/users",
    group: "Fix It",
    icon: "👤",
  },

  // ── Logs ─────────────────────────────────────────────
  {
    id: "event-logs",
    label: "Event Logs",
    path: "/logs/event-logs",
    group: "Logs",
    icon: "📋",
  },
  {
    id: "windows-update",
    label: "Windows Update",
    path: "/logs/windows-update",
    group: "Logs",
    icon: "🔄",
  },
  {
    id: "app-logs",
    label: "Application Logs",
    path: "/logs/application",
    group: "Logs",
    icon: "📄",
  },
  {
    id: "net-logs",
    label: "Network Logs",
    path: "/logs/network",
    group: "Logs",
    icon: "📡",
  },
  {
    id: "security-logs",
    label: "Security Logs",
    path: "/logs/security",
    group: "Logs",
    icon: "🔒",
  },

  // ── Tools ────────────────────────────────────────────
  {
    id: "playbooks",
    label: "Playbook Engine",
    path: "/tools/playbooks",
    group: "Tools",
    icon: "📋",
  },
  {
    id: "processes",
    label: "Processes",
    path: "/tools/processes",
    group: "Tools",
    icon: "🧠",
  },
  {
    id: "software",
    label: "Software",
    path: "/tools/software",
    group: "Tools",
    icon: "📦",
  },
  {
    id: "startup",
    label: "Startup Programs",
    path: "/tools/startup",
    group: "Tools",
    icon: "🚀",
  },
  {
    id: "remote",
    label: "Remote Tools",
    path: "/tools/remote",
    group: "Tools",
    icon: "🖥️",
  },
  {
    id: "remote-services",
    label: "Remote Services",
    path: "/tools/remote-services",
    group: "Tools",
    icon: "⚡",
  },
  {
    id: "remote-registry",
    label: "Remote Registry",
    path: "/tools/remote-registry",
    group: "Tools",
    icon: "📝",
  },
  {
    id: "rdm",
    label: "Remote Desktop Manager",
    path: "/tools/rdm",
    group: "Tools",
    icon: "🖧",
  },
  {
    id: "scheduled-tasks",
    label: "Scheduled Tasks",
    path: "/tools/scheduled-tasks",
    group: "Tools",
    icon: "⏰",
  },
  {
    id: "device-manager",
    label: "Device Manager",
    path: "/tools/device-manager",
    group: "Tools",
    icon: "🔌",
  },
  {
    id: "installed-software",
    label: "Installed Software",
    path: "/tools/installed-software",
    group: "Tools",
    icon: "📋",
  },
  {
    id: "network-config",
    label: "Network Config",
    path: "/tools/network-config",
    group: "Tools",
    icon: "🔗",
  },
  {
    id: "perf-monitor",
    label: "Performance Monitor",
    path: "/tools/perf-monitor",
    group: "Tools",
    icon: "📈",
  },
  {
    id: "registry-browser",
    label: "Registry Browser",
    path: "/tools/registry-browser",
    group: "Tools",
    icon: "🗂️",
  },
  {
    id: "file-explorer",
    label: "File Explorer",
    path: "/tools/file-explorer",
    group: "Tools",
    icon: "📁",
  },
  {
    id: "gp",
    label: "Group Policy",
    path: "/tools/gp",
    group: "Tools",
    icon: "🏛️",
  },
  {
    id: "terminal",
    label: "Terminal (PS Console)",
    path: "/tools/terminal-console",
    group: "Tools",
    icon: "💻",
  },
  {
    id: "ad-users",
    label: "AD Users",
    path: "/tools/ad-users",
    group: "Tools",
    icon: "👥",
  },

  // ── SCCM ─────────────────────────────────────────────
  {
    id: "sccm-updates",
    label: "SCCM Updates",
    path: "/sccm/updates",
    group: "SCCM",
    icon: "📦",
  },
  {
    id: "sccm-actions",
    label: "SCCM Actions",
    path: "/sccm/actions",
    group: "SCCM",
    icon: "⚡",
  },
  {
    id: "sccm-software-center",
    label: "SCCM Software Center",
    path: "/sccm/software-center",
    group: "SCCM",
    icon: "🛍️",
  },

  // ── AI ───────────────────────────────────────────────
  {
    id: "ai-diagnostics",
    label: "AI Diagnostics",
    path: "/ai/diagnostics",
    group: "AI",
    icon: "🤖",
  },
  {
    id: "fix-history",
    label: "Fix History",
    path: "/ai/fix-history",
    group: "AI",
    icon: "📜",
  },

  // ── Integrations ─────────────────────────────────────
  {
    id: "integrations",
    label: "Integrations",
    path: "/integrations",
    group: "Integrations",
    icon: "🔌",
  },
  {
    id: "tickets",
    label: "Tickets",
    path: "/integrations/tickets",
    group: "Integrations",
    icon: "🎫",
  },
  {
    id: "webhooks",
    label: "Custom Webhooks",
    path: "/integrations/custom-webhooks",
    group: "Integrations",
    icon: "🔗",
  },

  // ── Settings ─────────────────────────────────────────
  {
    id: "settings",
    label: "Settings",
    path: "/settings",
    group: "Settings",
    icon: "⚙️",
  },
];
