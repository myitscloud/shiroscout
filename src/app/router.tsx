import {
  createBrowserRouter,
  Outlet,
  RouterProvider,
  useRouteError,
} from "react-router";
import ShiroShell from "@/features/shell/layout";
import { AiDiagnosticsProvider } from "@/features/ai-diagnostics/ai-diagnostics-context";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { usePageTitle } from "@/hooks/usePageTitle";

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
      <AiDiagnosticsProvider>
        <Outlet />
      </AiDiagnosticsProvider>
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

// ─── Helper to create a route with error boundary + page title ────────────
function route(path: string, importFn: () => Promise<unknown>) {
  return {
    path,
    element: (
      <ErrorBoundary>
        <PageTitleWrapper path={path}>
          <RouteComponent importFn={importFn} />
        </PageTitleWrapper>
      </ErrorBoundary>
    ),
  };
}

// Lazy-loaded route component
function RouteComponent({
  importFn,
}: {
  importFn: () => Promise<unknown>;
}) {
  const Component = React.lazy(
    () => importFn() as Promise<{ default: React.ComponentType }>,
  );
  return (
    <React.Suspense fallback={<ShiroLoadingScreen />}>
      <Component />
    </React.Suspense>
  );
}

import React from "react";

const createAppRouter = () =>
  createBrowserRouter([
    {
      element: <RootLayout />,
      errorElement: <RouteError />,
      HydrateFallback: ShiroLoadingScreen,
      children: [
        // ── Overview ──────────────────────────────────────
        route("/", () => import("@/app/routes/home")),
        route("/dashboard", () => import("@/app/routes/home")),

        // ── Fix It ────────────────────────────────────────
        route("/fix/quick-fixes", () => import("@/app/routes/quick-fixes")),
        route("/fix/services", () => import("@/app/routes/services")),
        route("/fix/network", () => import("@/app/routes/network")),
        route("/fix/disk", () => import("@/app/routes/disk")),
        route("/fix/users", () => import("@/app/routes/users")),
        route("/fix/advanced", () => import("@/app/routes/advanced")),

        // ── Logs ──────────────────────────────────────────
        route("/logs/event-logs", () => import("@/app/routes/event-logs")),
        route("/logs/windows-update", () => import("@/app/routes/windows-update")),
        route("/logs/application", () => import("@/app/routes/application-logs")),
        route("/logs/network", () => import("@/app/routes/network-logs")),
        route("/logs/security", () => import("@/app/routes/security")),
        route("/logs/system-files", () => import("@/app/routes/system-files")),
        route("/logs/export", () => import("@/app/routes/export-logs")),

        // ── Tools ─────────────────────────────────────────
        route("/tools/system-info", () => import("@/app/routes/home")),
        route("/tools/processes", () => import("@/app/routes/processes")),
        route("/tools/software", () => import("@/app/routes/software")),
        route("/tools/startup", () => import("@/app/routes/startup")),
        route("/tools/shares", () => import("@/app/routes/placeholder")),
        route("/tools/remote", () => import("@/app/routes/remote")),
        route("/tools/remote-services", () => import("@/app/routes/remote-service-manager")),
        route("/tools/remote-registry", () => import("@/app/routes/remote-registry")),
        route("/tools/rdm", () => import("@/app/routes/rdm")),
        route("/tools/scheduled-tasks", () => import("@/app/routes/scheduled-tasks")),
        route("/tools/device-manager", () => import("@/app/routes/device-manager")),
        route("/tools/installed-software", () => import("@/app/routes/installed-software")),
        route("/tools/network-config", () => import("@/app/routes/network-config")),
        route("/tools/perf-monitor", () => import("@/app/routes/perf-monitor")),
        route("/tools/registry-browser", () => import("@/app/routes/registry-browser")),
        route("/tools/file-explorer", () => import("@/app/routes/file-explorer")),
        route("/tools/gp", () => import("@/app/routes/gp-tools")),
        route("/tools/terminal-console", () => import("@/app/routes/terminal-console")),
        route("/tools/ad-users", () => import("@/app/routes/ad-users")),

        // ── SCCM ──────────────────────────────────────────
        route("/sccm/updates", () => import("@/app/routes/sccm-updates")),
        route("/sccm/actions", () => import("@/app/routes/sccm-actions")),
        route("/sccm/software-center", () => import("@/app/routes/sccm-software-center")),

        // ── AI ────────────────────────────────────────────
        route("/ai/diagnostics", () => import("@/app/routes/ai-diagnostics")),
        route("/ai/fix-history", () => import("@/app/routes/fix-history")),

        // ── Integrations & Tickets ─────────────────────────
        route("/integrations", () => import("@/app/routes/integrations")),
        route("/integrations/tickets", () => import("@/app/routes/tickets")),
        route("/integrations/custom-webhooks", () => import("@/app/routes/custom-webhooks")),

        // ── Settings ──────────────────────────────────────
        route("/settings", () => import("@/app/routes/settings")),
      ],
    },
    { path: "*", lazy: () => import("@/app/routes/not-found") },
  ]);

export default function AppRouter() {
  return <RouterProvider router={createAppRouter()} />;
}
