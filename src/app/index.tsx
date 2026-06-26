import "./global.css";

import AppProvider from "@/app/provider";
import AppRouter from "@/app/router";
import { HealthProvider } from "@/features/health-context/HealthContext";
import { useIdleTimer } from "@/hooks/useIdleTimer";
import { LockScreen } from "@/components/LockScreen";

function AppShell() {
  // Drives the Rust idle session lock by touching the API on interaction
  useIdleTimer();

  return (
    <>
      <AppProvider>
        <HealthProvider>
          <AppRouter />
        </HealthProvider>
      </AppProvider>
      <LockScreen />
    </>
  );
}

export default function App() {
  return <AppShell />;
}
