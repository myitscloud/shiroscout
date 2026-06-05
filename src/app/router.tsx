import {
  createBrowserRouter,
  Outlet,
  RouterProvider,
  useRouteError,
} from "react-router";
import ShiroShell from "@/features/shell/layout";
import { AiDiagnosticsProvider } from "@/features/ai-diagnostics/ai-diagnostics-context";
import { AppDataProvider } from "@/features/app-data/app-data-context";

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
      <AppDataProvider>
        <AiDiagnosticsProvider>
          <Outlet />
        </AiDiagnosticsProvider>
      </AppDataProvider>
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

const createAppRouter = () =>
  createBrowserRouter([
    {
      element: <RootLayout />,
      errorElement: <RouteError />,
      HydrateFallback: ShiroLoadingScreen,
      children: [
        // ── Overview ──────────────────────────────────────
        { path: "/", lazy: () => import("@/app/routes/home") },
        { path: "/dashboard", lazy: () => import("@/app/routes/home") },

        // ── Fix It ────────────────────────────────────────
        {
          path: "/fix/quick-fixes",
          lazy: () => import("@/app/routes/quick-fixes"),
        }, // ✅
        { path: "/fix/services", lazy: () => import("@/app/routes/services") }, // ✅
        { path: "/fix/network", lazy: () => import("@/app/routes/network") }, // ✅
        { path: "/fix/disk", lazy: () => import("@/app/routes/disk") }, // ✅
        { path: "/fix/users", lazy: () => import("@/app/routes/users") }, // ✅
        { path: "/fix/advanced", lazy: () => import("@/app/routes/advanced") }, // ✅

        // ── Logs ──────────────────────────────────────────
        {
          path: "/logs/event-logs",
          lazy: () => import("@/app/routes/event-logs"),
        }, // ✅
        {
          path: "/logs/windows-update",
          lazy: () => import("@/app/routes/windows-update"),
        }, // ✅
        {
          path: "/logs/application",
          lazy: () => import("@/app/routes/application-logs"),
        }, // ✅
        {
          path: "/logs/network",
          lazy: () => import("@/app/routes/network-logs"),
        }, // ✅
        { path: "/logs/security", lazy: () => import("@/app/routes/security") }, // ✅
        {
          path: "/logs/system-files",
          lazy: () => import("@/app/routes/system-files"),
        }, // ✅
        {
          path: "/logs/export",
          lazy: () => import("@/app/routes/export-logs"),
        }, // ✅

        // ── Tools ─────────────────────────────────────────
        {
          path: "/tools/system-info",
          lazy: () => import("@/app/routes/home"),
        }, // ✅ (HW details merged into Dashboard)
        {
          path: "/tools/processes",
          lazy: () => import("@/app/routes/processes"),
        }, // ✅
        {
          path: "/tools/software",
          lazy: () => import("@/app/routes/software"),
        }, // ✅
        { path: "/tools/startup", lazy: () => import("@/app/routes/startup") }, // ✅
        {
          path: "/tools/shares",
          lazy: () => import("@/app/routes/placeholder"),
        },
        { path: "/tools/remote", lazy: () => import("@/app/routes/remote") }, // ✅
        { path: "/tools/gp", lazy: () => import("@/app/routes/gp-tools") }, // ✅
        {
          path: "/tools/ad-users",
          lazy: () => import("@/app/routes/ad-users"),
        }, // ✅

        // ── SCCM ──────────────────────────────────────────
        {
          path: "/sccm/updates",
          lazy: () => import("@/app/routes/sccm-updates"),
        }, // ✅
        {
          path: "/sccm/actions",
          lazy: () => import("@/app/routes/sccm-actions"),
        }, // ✅
        {
          path: "/sccm/software-center",
          lazy: () => import("@/app/routes/sccm-software-center"),
        }, // ✅

        // ── AI ────────────────────────────────────────────
        {
          path: "/ai/diagnostics",
          lazy: () => import("@/app/routes/ai-diagnostics"),
        }, // ✅
        {
          path: "/ai/fix-history",
          lazy: () => import("@/app/routes/fix-history"),
        }, // ✅

        // ── Integrations & Tickets ─────────────────────────
        {
          path: "/integrations",
          lazy: () => import("@/app/routes/integrations"),
        }, // ✅
        {
          path: "/integrations/tickets",
          lazy: () => import("@/app/routes/tickets"),
        }, // ✅

        // ── Settings ──────────────────────────────────────
        { path: "/settings", lazy: () => import("@/app/routes/settings") }, // ✅
      ],
    },
    { path: "*", lazy: () => import("@/app/routes/not-found") },
  ]);

export default function AppRouter() {
  return <RouterProvider router={createAppRouter()} />;
}