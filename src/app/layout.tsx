import { listen } from "@tauri-apps/api/event";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ScreenCaptureOverlay } from "@/components/common/ScreenCaptureOverlay";
import { useToast } from "@/components/notifications/useToast";
import { CommandPalette } from "@/features/command-palette/CommandPalette";
import { TargetBar } from "@/features/host-management/TargetBar";
import { TargetProvider } from "@/features/host-management/TargetContext";
import { QuickActionsToolbar } from "@/features/quick-actions/QuickActionsToolbar";
import { useShortcuts } from "@/hooks/shortcutsRegistry";
import { useCommandPalette } from "@/hooks/useCommandPalette";
import { ActivityLogBar } from "./activity-log-bar";
import { ShiroNavbar } from "./navbar";
import { NetworkPopover } from "./navbar/NetworkPopover";
import { ShiroSidenav } from "./sidenav";
import { TerminalPanel } from "./terminal-panel";

interface ShiroLayoutProps {
  children: ReactNode;
}

export default function ShiroLayout({ children }: ShiroLayoutProps) {
  const navigate = useNavigate();
  const [logExpanded, setLogExpanded] = useState(false);
  const [termExpanded, setTermExpanded] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [trayNetPopover, setTrayNetPopover] = useState(false);

  const togglePalette = useCallback(() => setPaletteOpen((p) => !p), []);

  const toggleTerm = useCallback(() => {
    setTermExpanded((prev) => {
      const next = !prev;
      if (next) {
        setLogExpanded(false); // Collapses Activity Log when Terminal is expanded
      }
      return next;
    });
  }, []);

  const toggleLog = useCallback(() => {
    setLogExpanded((prev) => {
      const next = !prev;
      if (next) {
        setTermExpanded(false); // Collapses Terminal when Activity Log is expanded
      }
      return next;
    });
  }, []);

  // Register Ctrl+K / Cmd+K global shortcut
  useCommandPalette(togglePalette);

  // Initialize centralized keyboard shortcuts
  useShortcuts();

  // Toast notifications for tray events
  const toast = useToast();

  // Listen for Tauri events (tray → frontend bridge)
  useEffect(() => {
    let unlistenNotification: (() => void) | undefined;
    let unlistenNavigate: (() => void) | undefined;
    let unlistenNetPopover: (() => void) | undefined;

    const setupListeners = async () => {
      unlistenNotification = await listen<string>("notification", (event) => {
        toast.info(event.payload);
      });
      unlistenNavigate = await listen<string>("ss:navigate", (event) => {
        const path = event.payload;
        if (typeof path === "string") {
          navigate(path);
        }
      });
      unlistenNetPopover = await listen<string>("ss:show-network-popover", () => {
        setTrayNetPopover(true);
      });
    };
    setupListeners();

    return () => {
      unlistenNotification?.();
      unlistenNavigate?.();
      unlistenNetPopover?.();
    };
  }, [toast, navigate]);

  // Listen for custom events
  useEffect(() => {
    const togglePaletteHandler = () => togglePalette();
    const navigateHandler = (e: Event) => {
      const path = (e as CustomEvent).detail;
      if (typeof path === "string") {
        navigate(path);
      }
    };
    const screenshotHandler = () => {
      document.dispatchEvent(new CustomEvent("ss:take-screenshot"));
    };
    const recheckHandler = () => {
      document.dispatchEvent(new CustomEvent("ss:trigger-recheck"));
    };
    const scrollTopHandler = () => {
      const main = document.getElementById("shiroscout-main");
      if (main) {
        main.scrollTo({ top: 0, behavior: "smooth" });
      }
    };
    const clearLogHandler = () => {
      document.dispatchEvent(new CustomEvent("ss:trigger-clear-log"));
    };
    const closeOverlayHandler = () => {
      setPaletteOpen(false);
    };

    document.addEventListener("ss:toggle-palette", togglePaletteHandler);
    document.addEventListener("ss:navigate", navigateHandler);
    document.addEventListener("ss:screenshot", screenshotHandler);
    document.addEventListener("ss:recheck", recheckHandler);
    document.addEventListener("ss:scroll-top", scrollTopHandler);
    document.addEventListener("ss:clear-log", clearLogHandler);
    document.addEventListener("ss:close-overlay", closeOverlayHandler);

    return () => {
      document.removeEventListener("ss:toggle-palette", togglePaletteHandler);
      document.removeEventListener("ss:navigate", navigateHandler);
      document.removeEventListener("ss:screenshot", screenshotHandler);
      document.removeEventListener("ss:recheck", recheckHandler);
      document.removeEventListener("ss:scroll-top", scrollTopHandler);
      document.removeEventListener("ss:clear-log", clearLogHandler);
      document.removeEventListener("ss:close-overlay", closeOverlayHandler);
    };
  }, [togglePalette, navigate]);

  return (
    <TargetProvider>
      {/* Screen Capture & Annotation Overlay */}
      <ScreenCaptureOverlay />

      {/* Tray → Network Info popover (centered overlay) */}
      {trayNetPopover && (
        <div
          onClick={() => setTrayNetPopover(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 99999,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ position: "relative" }} onClick={(e) => e.stopPropagation()}>
            <NetworkPopover onClose={() => setTrayNetPopover(false)} />
          </div>
        </div>
      )}

      <div className="flex h-screen w-screen flex-col overflow-hidden bg-background pt-2">
        {/* Command Palette overlay (⌘+K) */}
        <CommandPalette
          onClose={() => setPaletteOpen(false)}
          open={paletteOpen}
        />

        {/* Top Navbar */}
        <ShiroNavbar />

        {/* Target Bar — persistent hostname/discovery bar */}
        <TargetBar />

        {/* Main Content Area — with explicit minHeight: 0 to allow proper shrinking when bottom panels expand */}
        <div
          className="flex flex-1 overflow-hidden"
          style={{ minHeight: 0 }}
        >
          {/* Left Sidenav */}
          <ShiroSidenav />

          {/* Center Content Wrapper (keeps floating actions visible and non-scrolling) */}
          <div className="relative flex-1 overflow-hidden">
            <main
              className="h-full w-full overflow-auto bg-background p-4"
              id="shiroscout-main"
            >
              {children}
            </main>

            {/* Quick Actions Toolbar (Shift+Q) — absolute positioned inside center viewport */}
            <QuickActionsToolbar />
          </div>
        </div>

        {/* Bottom Terminal Panel — full PS command output, full-width at the bottom with proper flex shrink */}
        <TerminalPanel expanded={termExpanded} onToggle={toggleTerm} />

        {/* Bottom Activity Log — status messages, full-width at the bottom with proper flex shrink */}
        <ActivityLogBar expanded={logExpanded} onToggle={toggleLog} />
      </div>
    </TargetProvider>
  );
}
