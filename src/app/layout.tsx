import { type ReactNode, useState } from "react";
import { ShiroNavbar } from "./navbar";
import { ShiroSidenav } from "./sidenav";
import { ActivityLogBar } from "./activity-log-bar";

interface ShiroLayoutProps {
  children: ReactNode;
}

export default function ShiroLayout({ children }: ShiroLayoutProps) {
  const [logExpanded, setLogExpanded] = useState(false);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-background">
      {/* Top Navbar */}
      <ShiroNavbar />

      {/* Main Content Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidenav */}
        <ShiroSidenav />

        {/* Center Content */}
        <main className="flex-1 overflow-auto p-4 bg-background">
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