import { type ReactNode, useState } from "react";
import { ActivityLogBar } from "./activity-log-bar";
import { ShiroNavbar } from "./navbar";
import { ShiroSidenav } from "./sidenav";

interface ShiroLayoutProps {
  children: ReactNode;
}

export default function ShiroLayout({ children }: ShiroLayoutProps) {
  const [logExpanded, setLogExpanded] = useState(false);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background">
      {/* Top Navbar */}
      <ShiroNavbar />

      {/* Main Content Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidenav */}
        <ShiroSidenav />

        {/* Center Content */}
        <main className="flex-1 overflow-auto bg-background p-4">
          {children}
        </main>
      </div>

      {/* Bottom Activity Log */}
      <ActivityLogBar
        expanded={logExpanded}
        onToggle={() => setLogExpanded(!logExpanded)}
      />
    </div>
  );
}
