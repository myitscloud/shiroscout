import { createBrowserRouter, RouterProvider, Outlet } from "react-router";
import ShiroShell from "@/features/shell/layout";

function ShiroLoadingScreen() {
  return (
    <div style={{
      height: "100vh", width: "100vw", background: "#0d1117",
      display: "flex", alignItems: "center", justifyContent: "center",
      flexDirection: "column", gap: 14,
    }}>
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none"
        stroke="#58a6ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        style={{ animation: "ss-spin .9s linear infinite" }}>
        <rect x="2" y="3" width="20" height="14" rx="2"/>
        <path d="M8 21h8M12 17v4"/>
        <path d="M9 8l2 2-2 2M13 10h3"/>
      </svg>
      <div style={{ fontFamily: "'IBM Plex Sans', system-ui, sans-serif", fontSize: 15, fontWeight: 600, color: "#e5e5e6" }}>
        ShiroScout
      </div>
      <div style={{ fontFamily: "'IBM Plex Sans', system-ui, sans-serif", fontSize: 11, color: "#888888" }}>
        Initializing environment detection…
      </div>
      <style>{`@keyframes ss-spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}

function RootLayout() {
  return <ShiroShell><Outlet /></ShiroShell>;
}

const createAppRouter = () =>
  createBrowserRouter([
    {
      element: <RootLayout />,
      HydrateFallback: ShiroLoadingScreen,
      children: [

        // ── Overview ──────────────────────────────────────
        { path: "/",          lazy: () => import("@/app/routes/home")          },
        { path: "/dashboard", lazy: () => import("@/app/routes/home")          },

        // ── Fix It ────────────────────────────────────────
        { path: "/fix/quick-fixes", lazy: () => import("@/app/routes/quick-fixes") }, // ✅
        { path: "/fix/services",    lazy: () => import("@/app/routes/services")     }, // ✅
        { path: "/fix/network",     lazy: () => import("@/app/routes/network")      }, // ✅
        { path: "/fix/disk",        lazy: () => import("@/app/routes/disk")         }, // ✅
        { path: "/fix/users",       lazy: () => import("@/app/routes/users")        }, // ✅
        { path: "/fix/advanced",    lazy: () => import("@/app/routes/advanced")     }, // ✅

        // ── Logs ──────────────────────────────────────────
        { path: "/logs/event-logs",     lazy: () => import("@/app/routes/event-logs")      }, // ✅
        { path: "/logs/windows-update", lazy: () => import("@/app/routes/windows-update")  }, // ✅
        { path: "/logs/application",    lazy: () => import("@/app/routes/application-logs") }, // ✅
        { path: "/logs/network",        lazy: () => import("@/app/routes/network-logs")    }, // ✅
        { path: "/logs/security",       lazy: () => import("@/app/routes/security")        }, // ✅
        { path: "/logs/system-files",   lazy: () => import("@/app/routes/system-files")    }, // ✅
        { path: "/logs/export",         lazy: () => import("@/app/routes/export-logs")     }, // ✅

        // ── Tools ─────────────────────────────────────────
        { path: "/tools/system-info",  lazy: () => import("@/app/routes/system-info")   }, // ✅
        { path: "/tools/processes",    lazy: () => import("@/app/routes/processes")      }, // ✅
        { path: "/tools/software",     lazy: () => import("@/app/routes/software")       }, // ✅
        { path: "/tools/startup",      lazy: () => import("@/app/routes/startup")        }, // ✅
        { path: "/tools/shares",       lazy: () => import("@/app/routes/placeholder")    },
        { path: "/tools/remote",       lazy: () => import("@/app/routes/remote")         }, // ✅
        { path: "/tools/gp",           lazy: () => import("@/app/routes/gp-tools")       }, // ✅
        { path: "/tools/ad-users",     lazy: () => import("@/app/routes/ad-users")       }, // ✅

        // ── SCCM ──────────────────────────────────────────
        { path: "/sccm/updates",         lazy: () => import("@/app/routes/sccm-updates")         }, // ✅
        { path: "/sccm/actions",         lazy: () => import("@/app/routes/sccm-actions")         }, // ✅
        { path: "/sccm/software-center", lazy: () => import("@/app/routes/sccm-software-center") }, // ✅

        // ── AI ────────────────────────────────────────────
        { path: "/ai/diagnostics",  lazy: () => import("@/app/routes/placeholder") }, // ⏳ coming
        { path: "/ai/fix-history",  lazy: () => import("@/app/routes/fix-history") }, // ✅

        // ── Integrations ──────────────────────────────────
        { path: "/integrations",         lazy: () => import("@/app/routes/placeholder") }, // ⏳ coming
        { path: "/integrations/tickets", lazy: () => import("@/app/routes/placeholder") }, // ⏳ coming

        // ── Settings ──────────────────────────────────────
        { path: "/settings", lazy: () => import("@/app/routes/settings") }, // ✅
      ],
    },
    { path: "*", lazy: () => import("@/app/routes/not-found") },
  ]);

export default function AppRouter() {
  return <RouterProvider router={createAppRouter()} fallbackElement={<ShiroLoadingScreen />} />;
}
