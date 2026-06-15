import { type ReactNode, useState } from "react";
import { ActivityLogBar } from "./activity-log-bar";
import { ShiroNavbar } from "./navbar";
import { ShiroSidenav } from "./sidenav";
import { TerminalPanel } from "./terminal-panel";

interface ShiroLayoutProps {
  children: ReactNode;
}

export default function ShiroLayout({ children }: ShiroLayoutProps) {
  const [logExpanded, setLogExpanded] = useState(false);
  const [termExpanded, setTermExpanded] = useState(false);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background">
      {/* Top Navbar */}
      <ShiroNavbar />

      {/* Main Content Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidenav */}
        <ShiroSidenav />

        {/* Center Content */}
        <main id="shiroscout-main" className="flex-1 overflow-auto bg-background p-4">
          {children}
        </main>
      </div>

      {/* Bottom Terminal Panel — full PS command output */}
      <TerminalPanel
        expanded={termExpanded}
        onToggle={() => setTermExpanded(!termExpanded)}
      />

      {/* Bottom Activity Log — status messages */}
      <ActivityLogBar
        expanded={logExpanded}
        onToggle={() => setLogExpanded(!logExpanded)}
      />
    </div>
  );
}
