import type { ReactNode } from "react";
import ShiroLayout from "@/app/layout";
import { EnvironmentProvider } from "@/features/environment/environment-provider";
import { TerminalProvider } from "@/features/terminal/terminal-context";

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
        <ShiroLayout>{children}</ShiroLayout>
      </TerminalProvider>
    </EnvironmentProvider>
  );
}
