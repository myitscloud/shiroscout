import "./global.css";

import { useCallback, useState } from "react";
import AppProvider from "@/app/provider";
import AppRouter from "@/app/router";
import { IdleLockOverlay } from "@/features/shell/IdleLockOverlay";
import { useIdleTimeout } from "@/hooks/useIdleTimeout";
import { HealthProvider } from "@/features/health-context/HealthContext";

function AppShell() {
  const [locked, setLocked] = useState(false);

  const handleIdle = useCallback(() => setLocked(true), []);
  const handleUnlock = useCallback(() => setLocked(false), []);

  // #143 C-10: Lock screen after 15 minutes of inactivity
  useIdleTimeout({
    timeoutMs: 15 * 60 * 1000,
    onIdle: handleIdle,
    locked,
  });

  return (
    <>
      <AppProvider>
        <HealthProvider>
          <AppRouter />
        </HealthProvider>
      </AppProvider>
      <IdleLockOverlay locked={locked} onUnlock={handleUnlock} />
    </>
  );
}

export default function App() {
  return <AppShell />;
}
