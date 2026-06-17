import type { ReactNode } from "react";
import ShiroLayout from "@/app/layout";
import { EnvironmentProvider } from "@/features/environment/environment-provider";
import { TerminalProvider } from "@/features/terminal/terminal-context";
import { SessionProvider } from "@/components/session";
import { useEnvironment } from "@/features/environment/use-environment";
import { useMemo } from "react";

interface ShiroShellProps {
  children: ReactNode;
}

/**
 * ShiroShell wraps the app with EnvironmentProvider (LED detection,
 * re-check, activity log) then renders the full shell layout
 * (navbar + sidenav + activity log bar).
 *
 * Used by the router's RootLayout so every page gets the shell automatically.
 */
export default function ShiroShell({ children }: ShiroShellProps) {
  return (
    <EnvironmentProvider>
      <TerminalProvider>
        <SessionAwareShell>
          <ShiroLayout>{children}</ShiroLayout>
        </SessionAwareShell>
      </TerminalProvider>
    </EnvironmentProvider>
  );
}

/**
 * SessionAwareShell — wraps children with SessionProvider using
 * environment data from useEnvironment(). This component must be
 * rendered inside EnvironmentProvider.
 *
 * The session auto-starts once the hostname is available. OS details
 * (version, caption, manufacturer, model, serial, logged user) are
 * populated from the dashboard stats when available, but the session
 * starts immediately with whatever data is ready.
 */
function SessionAwareShell({ children }: { children: ReactNode }) {
  const { env, pcName } = useEnvironment();

  // Build session options from environment data once it's available

  const sessionOptions = useMemo(() => {
    // Only provide session data when we have a valid hostname
    if (!pcName || pcName === "" || pcName === "LOCALHOST") {
      return null;
    }
    return {
      computerName: pcName,
      osVersion: "",
      osCaption: "",
      loggedUser: "",
      domain: env.domainName || "",
      manufacturer: "",
      model: "",
      serial: "",
    };
  }, [pcName, env.domainName]);

  // Don't wrap with SessionProvider until we have data
  if (!sessionOptions) {
    return <>{children}</>;
  }

  return (
    <SessionProvider {...sessionOptions} autoStart={true}>
      {children}
    </SessionProvider>
  );
}
