import { createBrowserRouter, RouterProvider } from "react-router";

const createAppRouter = () =>
  createBrowserRouter([
    // Shiro Scout main shell
    {
      path: "/",
      lazy: () => import("@/app/routes/home"),
    },
    // Dashboard
    {
      path: "/dashboard",
      lazy: () => import("@/app/routes/home"),
    },
    // Fix It
    {
      path: "/fix/quick-fixes",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/fix/services",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/fix/network",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/fix/disk",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/fix/users",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/fix/advanced",
      lazy: () => import("@/app/routes/placeholder"),
    },
    // Logs
    {
      path: "/logs/event-logs",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/logs/windows-update",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/logs/application",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/logs/network",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/logs/security",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/logs/system-files",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/logs/export",
      lazy: () => import("@/app/routes/placeholder"),
    },
    // Tools
    {
      path: "/tools/system-info",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/tools/processes",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/tools/software",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/tools/startup",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/tools/shares",
      lazy: () => import("@/app/routes/placeholder"),
    },
    {
      path: "/tools/remote",
      lazy: () => import("@/app/routes/placeholder"),
    },
    // Settings
    {
      path: "/settings",
      lazy: () => import("@/app/routes/placeholder"),
    },
    // 404
    {
      path: "*",
      lazy: () => import("@/app/routes/not-found"),
    },
  ]);

export default function AppRouter() {
  return <RouterProvider router={createAppRouter()} />;
}