import {
  createBrowserRouter,
  Outlet,
  RouterProvider,
  useRouteError,
} from "react-router";
import React from "react";
import ShiroShell from "@/features/shell/layout";
import { AiDiagnosticsProvider } from "@/features/ai-diagnostics/ai-diagnostics-context";
import { ConfirmProvider } from "@/components/common/ConfirmDialog";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { usePageTitle } from "@/hooks/usePageTitle";

// ─── Eager route imports ─────────────────────────────────────────────────
// Eager loading avoids Vite HMR issues with React.lazy() in desktop apps.
// Bundle size is well within acceptable range for Tauri (~534 kB main chunk).
// Each route file exports a named Component — import them eagerly here.
import { Component as HomeRoute } from "@/app/routes/home";
import { Component as DesktopHealthRoute } from "@/app/routes/desktop-health";
import { Component as QuickFixesRoute } from "@/app/routes/quick-fixes";
import { Component as ServicesRoute } from "@/app/routes/services";
import { Component as NetworkRoute } from "@/app/routes/network";
import { Component as DiskRoute } from "@/app/routes/disk";
import { Component as UsersRoute } from "@/app/routes/users";
import { Component as AdvancedRoute } from "@/app/routes/advanced";
import { Component as EventLogsRoute } from "@/app/routes/event-logs";
import { Component as WindowsUpdateRoute } from "@/app/routes/windows-update";
import { Component as ApplicationLogsRoute } from "@/app/routes/application-logs";
import { Component as NetworkLogsRoute } from "@/app/routes/network-logs";
import { Component as SecurityRoute } from "@/app/routes/security";
import { Component as SystemFilesRoute } from "@/app/routes/system-files";
import { Component as ExportLogsRoute } from "@/app/routes/export-logs";
import { Component as ProcessesRoute } from "@/app/routes/processes";
import { Component as SoftwareRoute } from "@/app/routes/software";
import { Component as StartupRoute } from "@/app/routes/startup";
import { Component as PlaceholderRoute } from "@/app/routes/placeholder";
import { Component as RemoteRoute } from "@/app/routes/remote";
import { Component as RemoteServiceManagerRoute } from "@/app/routes/remote-service-manager";
import { Component as RemoteRegistryRoute } from "@/app/routes/remote-registry";
import { Component as RdmRoute } from "@/app/routes/rdm";
import { Component as ScheduledTasksRoute } from "@/app/routes/scheduled-tasks";
import { Component as DeviceManagerRoute } from "@/app/routes/device-manager";
import { Component as InstalledSoftwareRoute } from "@/app/routes/installed-software";
import { Component as NetworkConfigRoute } from "@/app/routes/network-config";
import { Component as PerfMonitorRoute } from "@/app/routes/perf-monitor";
import { Component as RegistryBrowserRoute } from "@/app/routes/registry-browser";
import { Component as FileExplorerRoute } from "@/app/routes/file-explorer";
import { Component as GpToolsRoute } from "@/app/routes/gp-tools";
import { Component as TerminalConsoleRoute } from "@/app/routes/terminal-console";
import { Component as AdUsersRoute } from "@/app/routes/ad-users";
import { Component as SccmUpdatesRoute } from "@/app/routes/sccm-updates";
import { Component as SccmActionsRoute } from "@/app/routes/sccm-actions";
import { Component as SccmSoftwareCenterRoute } from "@/app/routes/sccm-software-center";
import { Component as AiDiagnosticsRoute } from "@/app/routes/ai-diagnostics";
import { Component as FixHistoryRoute } from "@/app/routes/fix-history";
import { Component as IntegrationsRoute } from "@/app/routes/integrations";
import { Component as TicketsRoute } from "@/app/routes/tickets";
import { Component as CustomWebhooksRoute } from "@/app/routes/custom-webhooks";
import { Component as SettingsRoute } from "@/app/routes/settings";

function ShiroLoadingScreen() {
  return (
    <div
      style={{
        height: "100vh",
        width: "100vw",
        background: "#0d1117",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: 14,
      }}
    >
      <svg
        fill="none"
        height="32"
        stroke="#58a6ff"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        style={{ animation: "ss-spin .9s linear infinite" }}
        viewBox="0 0 24 24"
        width="32"
      >
        <rect height="14" rx="2" width="20" x="2" y="3" />
        <path d="M8 21h8M12 17v4" />
        <path d="M9 8l2 2-2 2M13 10h3" />
      </svg>
      <div
        style={{
          fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
          fontSize: 15,
          fontWeight: 600,
          color: "#e5e5e6",
        }}
      >
        ShiroScout
      </div>
      <div
        style={{
          fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
          fontSize: 11,
          color: "#888888",
        }}
      >
        Initializing…
      </div>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>
    </div>
  );
}

function RootLayout() {
  return (
    <ShiroShell>
      <ConfirmProvider>
        <AiDiagnosticsProvider>
          <Outlet />
        </AiDiagnosticsProvider>
      </ConfirmProvider>
    </ShiroShell>
  );
}

function RouteError() {
  const error = useRouteError() as
    | Error
    | { statusText?: string; message?: string };
  const msg =
    (error as Error)?.message ??
    (error as { statusText?: string })?.statusText ??
    String(error);

  function copyError() {
    const full = [
      `ShiroScout Route Error — ${new Date().toISOString()}`,
      msg,
      (error as Error)?.stack ?? "",
      `UA: ${navigator.userAgent}`,
    ].join("\n\n");
    navigator.clipboard.writeText(full).catch(() => {});
  }

  return (
    <div
      style={{
        height: "100vh",
        width: "100vw",
        background: "#0d1117",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: 16,
        fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
        padding: 32,
      }}
    >
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: "50%",
          background: "rgba(248,81,73,.12)",
          border: "1px solid rgba(248,81,73,.3)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg
          fill="none"
          height="22"
          stroke="#f85149"
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="22"
        >
          <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          <line x1="12" x2="12" y1="9" y2="13" />
          <line x1="12" x2="12.01" y1="17" y2="17" />
        </svg>
      </div>
      <div style={{ textAlign: "center" }}>
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: "#e5e5e6",
            marginBottom: 6,
          }}
        >
          Something went wrong
        </div>
        <div
          style={{
            fontSize: 12,
            color: "#888",
            maxWidth: 480,
            lineHeight: 1.6,
          }}
        >
          {msg}
        </div>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button
          onClick={() => window.location.reload()}
          style={{
            padding: "7px 16px",
            borderRadius: 6,
            background: "#1a3a5c",
            border: "1px solid #388bfd",
            color: "#58a6ff",
            fontSize: 12,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Reload app
        </button>
        <button
          onClick={copyError}
          style={{
            padding: "7px 16px",
            borderRadius: 6,
            background: "#1c2128",
            border: "1px solid #30363d",
            color: "#8b949e",
            fontSize: 12,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Copy error report
        </button>
      </div>
    </div>
  );
}

// ─── Route title map ─────────────────────────────────────────────────────
const routeTitles: Record<string, string> = {
  "/": "Dashboard",
  "/dashboard": "Dashboard",
  "/fix/desktop-health": "Desktop Health",
  "/fix/quick-fixes": "Quick Fixes",
  "/fix/services": "Services",
  "/fix/network": "Network",
  "/fix/disk": "Disk",
  "/fix/users": "Users",
  "/fix/advanced": "Advanced",
  "/logs/event-logs": "Event Logs",
  "/logs/windows-update": "Windows Update",
  "/logs/application": "Application Logs",
  "/logs/network": "Network Logs",
  "/logs/security": "Security Logs",
  "/logs/system-files": "System Files",
  "/logs/export": "Export Logs",
  "/tools/system-info": "System Info",
  "/tools/processes": "Processes",
  "/tools/software": "Software",
  "/tools/startup": "Startup",
  "/tools/shares": "Shares",
  "/tools/remote": "Remote",
  "/tools/remote-services": "Remote Services",
  "/tools/remote-registry": "Remote Registry",
  "/tools/rdm": "Remote Desktop",
  "/tools/scheduled-tasks": "Scheduled Tasks",
  "/tools/device-manager": "Device Manager",
  "/tools/installed-software": "Installed Software",
  "/tools/network-config": "Network Config",
  "/tools/perf-monitor": "Performance Monitor",
  "/tools/registry-browser": "Registry Browser",
  "/tools/file-explorer": "File Explorer",
  "/tools/gp": "Group Policy",
  "/tools/terminal-console": "Terminal",
  "/tools/ad-users": "AD Users",
  "/sccm/updates": "SCCM Updates",
  "/sccm/actions": "SCCM Actions",
  "/sccm/software-center": "Software Center",
  "/ai/diagnostics": "AI Diagnostics",
  "/ai/fix-history": "Fix History",
  "/integrations": "Integrations",
  "/integrations/tickets": "Tickets",
  "/integrations/custom-webhooks": "Custom Webhooks",
  "/settings": "Settings",
};

// ─── Wrapper that sets page title ─────────────────────────────────────────
function PageTitleWrapper({
  path,
  children,
}: {
  path: string;
  children: React.ReactNode;
}) {
  const title = routeTitles[path] || "ShiroScout";
  usePageTitle(title);
  return <>{children}</>;
}

// ─── Helper to create a route with error boundary + page title ───
function route(path: string, PageComponent: React.ComponentType) {
  return {
    path,
    element: (
      <ErrorBoundary>
        <PageTitleWrapper path={path}>
          <PageComponent />
        </PageTitleWrapper>
      </ErrorBoundary>
    ),
  };
}

const createAppRouter = () =>
  createBrowserRouter([
    {
      element: <RootLayout />,
      errorElement: <RouteError />,
      HydrateFallback: ShiroLoadingScreen,
      children: [
        // ── Overview ──────────────────────────────────────
        route("/", HomeRoute),
        route("/dashboard", HomeRoute),

        // ── Fix It ────────────────────────────────────────
        route("/fix/desktop-health", DesktopHealthRoute),
        route("/fix/quick-fixes", QuickFixesRoute),
        route("/fix/services", ServicesRoute),
        route("/fix/network", NetworkRoute),
        route("/fix/disk", DiskRoute),
        route("/fix/users", UsersRoute),
        route("/fix/advanced", AdvancedRoute),

        // ── Logs ──────────────────────────────────────────
        route("/logs/event-logs", EventLogsRoute),
        route("/logs/windows-update", WindowsUpdateRoute),
        route("/logs/application", ApplicationLogsRoute),
        route("/logs/network", NetworkLogsRoute),
        route("/logs/security", SecurityRoute),
        route("/logs/system-files", SystemFilesRoute),
        route("/logs/export", ExportLogsRoute),

        // ── Tools ─────────────────────────────────────────
        route("/tools/system-info", HomeRoute),
        route("/tools/processes", ProcessesRoute),
        route("/tools/software", SoftwareRoute),
        route("/tools/startup", StartupRoute),
        route("/tools/shares", PlaceholderRoute),
        route("/tools/remote", RemoteRoute),
        route("/tools/remote-services", RemoteServiceManagerRoute),
        route("/tools/remote-registry", RemoteRegistryRoute),
        route("/tools/rdm", RdmRoute),
        route("/tools/scheduled-tasks", ScheduledTasksRoute),
        route("/tools/device-manager", DeviceManagerRoute),
        route("/tools/installed-software", InstalledSoftwareRoute),
        route("/tools/network-config", NetworkConfigRoute),
        route("/tools/perf-monitor", PerfMonitorRoute),
        route("/tools/registry-browser", RegistryBrowserRoute),
        route("/tools/file-explorer", FileExplorerRoute),
        route("/tools/gp", GpToolsRoute),
        route("/tools/terminal-console", TerminalConsoleRoute),
        route("/tools/ad-users", AdUsersRoute),

        // ── SCCM ──────────────────────────────────────────
        route("/sccm/updates", SccmUpdatesRoute),
        route("/sccm/actions", SccmActionsRoute),
        route("/sccm/software-center", SccmSoftwareCenterRoute),

        // ── AI ────────────────────────────────────────────
        route("/ai/diagnostics", AiDiagnosticsRoute),
        route("/ai/fix-history", FixHistoryRoute),

        // ── Integrations & Tickets ─────────────────────────
        route("/integrations", IntegrationsRoute),
        route("/integrations/tickets", TicketsRoute),
        route("/integrations/custom-webhooks", CustomWebhooksRoute),

        // ── Settings ──────────────────────────────────────
        route("/settings", SettingsRoute),
      ],
    },
    { path: "*", lazy: () => import("@/app/routes/not-found") },
  ]);

// ═══════════════════════════════════════════════════════════════════════════
// FIX: Router must be created once (memoized) to prevent re-initialization
// on every render. Previously, createAppRouter() was called in the render
// body, which created a new BrowserRouter every time React re-rendered —
// causing navigate() calls to silently fail due to stale router instances.
// ═══════════════════════════════════════════════════════════════════════════
const appRouter = createAppRouter();

export default function AppRouter() {
  return <RouterProvider router={appRouter} />;
}