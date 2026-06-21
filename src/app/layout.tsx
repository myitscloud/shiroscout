import { type ReactNode, useCallback, useEffect, useState } from "react";
import { CommandPalette } from "@/features/command-palette/CommandPalette";
import { TargetBar } from "@/features/host-management/TargetBar";
import { TargetProvider } from "@/features/host-management/TargetContext";
import { useCommandPalette } from "@/hooks/useCommandPalette";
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
  const [paletteOpen, setPaletteOpen] = useState(false);

  const togglePalette = useCallback(() => setPaletteOpen((p) => !p), []);

  // Register Ctrl+K / Cmd+K global shortcut
  useCommandPalette(togglePalette);

  // Listen for custom event from Navbar palette button
  useEffect(() => {
    const handler = () => togglePalette();
    document.addEventListener("ss:toggle-palette", handler);
    return () => document.removeEventListener("ss:toggle-palette", handler);
  }, [togglePalette]);

  return (
    <TargetProvider>
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-background">
        {/* Command Palette overlay (⌘+K) */}
        <CommandPalette
          onClose={() => setPaletteOpen(false)}
          open={paletteOpen}
        />

        {/* Top Navbar */}
        <ShiroNavbar />

        {/* Target Bar — persistent hostname/discovery bar */}
        <TargetBar />

        {/* Main Content Area */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Sidenav */}
          <ShiroSidenav />

          {/* Center Content */}
          <main
            className="flex-1 overflow-auto bg-background p-4"
            id="shiroscout-main"
          >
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
    </TargetProvider>
  );
}
