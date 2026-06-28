import React from "react";
import {
  createBrowserRouter,
  Outlet,
  RouterProvider,
  useRouteError,
} from "react-router";
import { ConfirmProvider } from "@/components/common/ConfirmDialog";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { AiDiagnosticsProvider } from "@/features/ai-diagnostics/ai-diagnostics-context";
import ShiroShell from "@/features/shell/layout";
import { VaultProvider } from "@/features/vault/VaultContext";
import { usePageTitle } from "@/hooks/usePageTitle";

// ─── Lazy route imports ──────────────────────────────────────────────────
// Each route is dynamically imported as its own JS chunk for code splitting.
// react-router v7 handles Suspense boundaries via the lazy() route property.
// The ~1,141 kB main chunk is broken into vendor + per-route chunks.
const HomeRoute = React.lazy(() =>
  import("@/app/routes/home").then((m) => ({ default: m.Component }))
);
const DesktopHealthRoute = React.lazy(() =>
  import("@/app/routes/desktop-health").then((m) => ({ default: m.Component }))
);
const QuickFixesRoute = React.lazy(() =>
  import("@/app/routes/quick-fixes").then((m) => ({ default: m.Component }))
);
const ServicesRoute = React.lazy(() =>
  import("@/app/routes/services").then((m) => ({ default: m.Component }))
);
const NetworkRoute = React.lazy(() =>
  import("@/app/routes/network").then((m) => ({ default: m.Component }))
);
const DiskRoute = React.lazy(() =>
  import("@/app/routes/disk").then((m) => ({ default: m.Component }))
);
const UsersRoute = React.lazy(() =>
  import("@/app/routes/users").then((m) => ({ default: m.Component }))
);
const EventLogsRoute = React.lazy(() =>
  import("@/app/routes/event-logs").then((m) => ({ default: m.Component }))
);
const WindowsUpdateRoute = React.lazy(() =>
  import("@/app/routes/windows-update").then((m) => ({ default: m.Component }))
);
const ApplicationLogsRoute = React.lazy(() =>
  import("@/app/routes/application-logs").then((m) => ({
    default: m.Component,
  }))
);
const NetworkLogsRoute = React.lazy(() =>
  import("@/app/routes/network-logs").then((m) => ({ default: m.Component }))
);
const SecurityRoute = React.lazy(() =>
  import("@/app/routes/security").then((m) => ({ default: m.Component }))
);
const ProcessesRoute = React.lazy(() =>
  import("@/app/routes/processes").then((m) => ({ default: m.Component }))
);
const SoftwareRoute = React.lazy(() =>
  import("@/app/routes/software").then((m) => ({ default: m.Component }))
);
const StartupRoute = React.lazy(() =>
  import("@/app/routes/startup").then((m) => ({ default: m.Component }))
);
const RemoteRoute = React.lazy(() =>
  import("@/app/routes/remote").then((m) => ({ default: m.Component }))
);
const RemoteServiceManagerRoute = React.lazy(() =>
  import("@/app/routes/remote-service-manager").then((m) => ({
    default: m.Component,
  }))
);
const RemoteRegistryRoute = React.lazy(() =>
  import("@/app/routes/remote-registry").then((m) => ({ default: m.Component }))
);
const RdmRoute = React.lazy(() =>
  import("@/app/routes/rdm").then((m) => ({ default: m.Component }))
);
const ScheduledTasksRoute = React.lazy(() =>
  import("@/app/routes/scheduled-tasks").then((m) => ({ default: m.Component }))
);
const DeviceManagerRoute = React.lazy(() =>
  import("@/app/routes/device-manager").then((m) => ({ default: m.Component }))
);
const InstalledSoftwareRoute = React.lazy(() =>
  import("@/app/routes/installed-software").then((m) => ({
    default: m.Component,
  }))
);
const NetworkConfigRoute = React.lazy(() =>
  import("@/app/routes/network-config").then((m) => ({ default: m.Component }))
);
const PerfMonitorRoute = React.lazy(() =>
  import("@/app/routes/perf-monitor").then((m) => ({ default: m.Component }))
);
const RegistryBrowserRoute = React.lazy(() =>
  import("@/app/routes/registry-browser").then((m) => ({
    default: m.Component,
  }))
);
const FileExplorerRoute = React.lazy(() =>
  import("@/app/routes/file-explorer").then((m) => ({ default: m.Component }))
);
const GpToolsRoute = React.lazy(() =>
  import("@/app/routes/gp-tools").then((m) => ({ default: m.Component }))
);
const TerminalConsoleRoute = React.lazy(() =>
  import("@/app/routes/terminal-console").then((m) => ({
    default: m.Component,
  }))
);
const AdUsersRoute = React.lazy(() =>
  import("@/app/routes/ad-users").then((m) => ({ default: m.Component }))
);
const EntraIntuneRoute = React.lazy(() =>
  import("@/app/routes/entra-intune").then((m) => ({ default: m.Component }))
);
const FleetRoute = React.lazy(() =>
  import("@/app/routes/fleet").then((m) => ({ default: m.Component }))
);
const SccmUpdatesRoute = React.lazy(() =>
  import("@/app/routes/sccm-updates").then((m) => ({ default: m.Component }))
);
const SccmActionsRoute = React.lazy(() =>
  import("@/app/routes/sccm-actions").then((m) => ({ default: m.Component }))
);
const SccmSoftwareCenterRoute = React.lazy(() =>
  import("@/app/routes/sccm-software-center").then((m) => ({
    default: m.Component,
  }))
);
const AiDiagnosticsRoute = React.lazy(() =>
  import("@/app/routes/ai-diagnostics").then((m) => ({ default: m.Component }))
);
const FixHistoryRoute = React.lazy(() =>
  import("@/app/routes/fix-history").then((m) => ({ default: m.Component }))
);
const IntegrationsRoute = React.lazy(() =>
  import("@/app/routes/integrations").then((m) => ({ default: m.Component }))
);
const TicketsRoute = React.lazy(() =>
  import("@/app/routes/tickets").then((m) => ({ default: m.Component }))
);
const CustomWebhooksRoute = React.lazy(() =>
  import("@/app/routes/custom-webhooks").then((m) => ({ default: m.Component }))
);
const SettingsRoute = React.lazy(() =>
  import("@/app/routes/settings").then((m) => ({ default: m.Component }))
);
const PlaybookRoute = React.lazy(() =>
  import("@/app/routes/playbook").then((m) => ({ default: m.Component }))
);
const BatchOpsRoute = React.lazy(() =>
  import("@/app/routes/batchops").then((m) => ({ default: m.Component }))
);
const NetMonRoute = React.lazy(() =>
  import("@/app/routes/netmon").then((m) => ({ default: m.Component }))
);
const EscalationRoute = React.lazy(() =>
  import("@/app/routes/escalation").then((m) => ({ default: m.Component }))
);
const AgentsRoute = React.lazy(() =>
  import("@/app/routes/agents").then((m) => ({ default: m.Component }))
);
const KpiRoute = React.lazy(() =>
  import("@/app/routes/kpi").then((m) => ({ default: m.Component }))
);
const SessionPlaybackRoute = React.lazy(() =>
  import("@/app/routes/session-playback").then((m) => ({ default: m.Component }))
);
const EtwMonitorRoute = React.lazy(() =>
  import("@/app/routes/etw-monitor").then((m) => ({ default: m.Component }))
);
const TelemetryNoiseFilterRoute = React.lazy(() =>
  import("@/app/routes/telemetry-noise-filter").then((m) => ({ default: m.Component }))
);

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
      <VaultProvider>
        <ConfirmProvider>
          <AiDiagnosticsProvider>
            <Outlet />
          </AiDiagnosticsProvider>
        </ConfirmProvider>
      </VaultProvider>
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
  "/fix/quick-fixes": "Fix Library",
  "/fix/services": "Services",
  "/fix/network": "Network",
  "/fix/disk": "Disk",
  "/fix/users": "Users",
  "/logs/event-logs": "Event Logs",
  "/logs/windows-update": "Windows Update",
  "/logs/application": "Application Logs",
  "/logs/network": "Network Logs",
  "/logs/security": "Security Logs",
  "/tools/processes": "Processes",
  "/tools/software": "Software",
  "/tools/startup": "Startup",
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
  "/tools/entra-intune": "Entra & Intune",
  "/tools/fleet": "Fleet View",
  "/sccm/updates": "SCCM Updates",
  "/sccm/actions": "SCCM Actions",
  "/sccm/software-center": "Software Center",
  "/ai/diagnostics": "AI Diagnostics",
  "/ai/fix-history": "Fix History",
  "/integrations": "Integrations",
  "/integrations/tickets": "Tickets",
  "/integrations/custom-webhooks": "Custom Webhooks",
  "/settings": "Settings",
  "/tools/playbooks": "Playbook Engine",
  "/tools/session-playback": "Session Playback",
  "/tools/batchops": "Batch Ops",
  "/tools/network-monitor": "Network Monitor",
  "/tools/escalation": "Triage Board",
  "/tools/agents": "Agent Orchestrator",
  "/tools/kpi": "KPI Dashboard",
  "/tools/etw-monitor": "ETW Event Monitor",
  "/tools/telemetry-noise-filter": "Telemetry Noise Filter",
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
        // ── Logs ──────────────────────────────────────────
        route("/logs/event-logs", EventLogsRoute),
        route("/logs/windows-update", WindowsUpdateRoute),
        route("/logs/application", ApplicationLogsRoute),
        route("/logs/network", NetworkLogsRoute),
        route("/logs/security", SecurityRoute),

        // ── Tools ─────────────────────────────────────────
        route("/tools/processes", ProcessesRoute),
        route("/tools/software", SoftwareRoute),
        route("/tools/startup", StartupRoute),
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
        route("/tools/entra-intune", EntraIntuneRoute),
        route("/tools/fleet", FleetRoute),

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

        // ── Playbook Engine ───────────────────────────────
        route("/tools/playbooks", PlaybookRoute),
        route("/tools/session-playback", SessionPlaybackRoute),
        route("/tools/batchops", BatchOpsRoute),
        route("/tools/network-monitor", NetMonRoute),
        route("/tools/escalation", EscalationRoute),
        route("/tools/agents", AgentsRoute),
        route("/tools/kpi", KpiRoute),
        route("/tools/etw-monitor", EtwMonitorRoute),
        route("/tools/telemetry-noise-filter", TelemetryNoiseFilterRoute),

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
