// Quick Actions Toolbar — floating bottom-right action buttons
//
// Provides 8 quick actions (Clear Dashboard, Re-check, RDP, Screenshot,
// Command Palette, Settings, Scroll to Top, Kill Switch) with animated
// expand/collapse, auto-hide after 8s inactivity, and Shift+Q toggle.
//
// z-index: 9998 to stay above most overlays but below Command Palette (9999).

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { useSs } from "@/features/shell/theme";
import { launchRdp } from "@/lib/tauri-commands";

// ─── Types ──────────────────────────────────────────────────────
interface ActionDef {
  /** aria-label and title tooltip text */
  label: string;
  /** Unique key for iteration */
  key: string;
  /** Callback when clicked */
  onClick: () => void;
  /** SVG icon path or element */
  icon: string;
  /** Visual variant — "danger" gets red accent, "default" uses accentBlue */
  variant?: "default" | "danger";
}

// ─── Inline SVG icons (small, 16×16 viewBox) ────────────────────
const ICONS = {
  clear: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24" width="16"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>`,
  recheck: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24" width="16"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>`,
  rdp: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24" width="16"><rect height="14" rx="2" width="20" x="2" y="3"/><path d="M8 21h8M12 17v4"/><path d="M15 8l-3 3 3 3M9 11h6"/></svg>`,
  screenshot: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24" width="16"><rect height="14" rx="2" width="20" x="2" y="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`,
  palette: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24" width="16"><circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/></svg>`,
  settings: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24" width="16"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>`,
  scrollTop: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24" width="16"><polyline points="18 15 12 9 6 15"/></svg>`,
  kill: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24" width="16"><line x1="18" x2="6" y1="6" y2="18"/><line x1="6" x2="18" y1="6" y2="18"/></svg>`,
  close: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24" width="16"><line x1="18" x2="6" y1="6" y2="18"/><line x1="6" x2="18" y1="6" y2="18"/></svg>`,
  plus: `<svg fill="none" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" width="16"><line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/></svg>`,
};

// ─── Auto-hide timeout (ms) ─────────────────────────────────────
const AUTO_HIDE_MS = 8000;

// ─── Component ──────────────────────────────────────────────────
export function QuickActionsToolbar() {
  const ss = useSs();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const autoHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [transitioning, setTransitioning] = useState(false);

  // ── Toggle ──────────────────────────────────────────────────
  const toggle = useCallback(() => {
    setOpen((p) => !p);
    setTransitioning(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  // ── Auto-hide timer ─────────────────────────────────────────
  const resetAutoHide = useCallback(() => {
    if (autoHideTimer.current) {
      clearTimeout(autoHideTimer.current);
    }
    if (open) {
      autoHideTimer.current = setTimeout(() => {
        setOpen(false);
      }, AUTO_HIDE_MS);
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      resetAutoHide();
    }
    return () => {
      if (autoHideTimer.current) {
        clearTimeout(autoHideTimer.current);
      }
    };
  }, [open, resetAutoHide]);

  // ── Keyboard shortcut: Shift+Q ──────────────────────────────
  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Q" && e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        toggle();
      }
      if (open && e.key === "Escape") {
        close();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [toggle, close, open]);

  // ── Action definitions ──────────────────────────────────────
  const actions: ActionDef[] = [
    {
      key: "clear",
      label: "Clear Dashboard",
      icon: ICONS.clear,
      onClick: () => {
        document.dispatchEvent(new CustomEvent("ss:clear-dashboard"));
        close();
      },
    },
    {
      key: "recheck",
      label: "Re-check Environment",
      icon: ICONS.recheck,
      onClick: () => {
        document.dispatchEvent(new CustomEvent("ss:recheck"));
        close();
      },
    },
    {
      key: "rdp",
      label: "Launch RDP",
      icon: ICONS.rdp,
      onClick: () => {
        launchRdp().catch(() => {});
        close();
      },
    },
    {
      key: "screenshot",
      label: "Take Screenshot",
      icon: ICONS.screenshot,
      onClick: () => {
        document.dispatchEvent(new CustomEvent("ss:screenshot"));
        close();
      },
    },
    {
      key: "palette",
      label: "Command Palette",
      icon: ICONS.palette,
      onClick: () => {
        document.dispatchEvent(new CustomEvent("ss:toggle-palette"));
        close();
      },
    },
    {
      key: "settings",
      label: "Open Settings",
      icon: ICONS.settings,
      onClick: () => {
        navigate("/settings");
        close();
      },
    },
    {
      key: "scrollTop",
      label: "Scroll to Top",
      icon: ICONS.scrollTop,
      onClick: () => {
        const main = document.getElementById("shiroscout-main");
        if (main) {
          main.scrollTo({ top: 0, behavior: "smooth" });
        }
        close();
      },
    },
    {
      key: "kill",
      label: "Kill Switch (Emergency Stop)",
      icon: ICONS.kill,
      variant: "danger",
      onClick: () => {
        document.dispatchEvent(new CustomEvent("ss:kill-switch"));
        close();
      },
    },
  ];

  // ── Prevent input events from triggering auto-hide ─────────
  const handleInteraction = useCallback(() => {
    resetAutoHide();
    setTransitioning(true);
  }, [resetAutoHide]);

  return (
    <div
      aria-label="Quick actions toolbar"
      onMouseEnter={handleInteraction}
      onMouseMove={handleInteraction}
      role="toolbar"
      style={{
        position: "fixed",
        bottom: 80,
        right: 20,
        zIndex: 9998,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 8,
      }}
    >
      <style>{`
        @keyframes qa-fade-in {
          from { opacity: 0; transform: translateY(10px) scale(0.85); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes qa-fade-out {
          from { opacity: 1; transform: translateY(0) scale(1); }
          to   { opacity: 0; transform: translateY(10px) scale(0.85); }
        }
        @keyframes qa-open-btn {
          0%   { transform: rotate(0deg); }
          100% { transform: rotate(135deg); }
        }
        @keyframes qa-close-btn {
          0%   { transform: rotate(135deg); }
          100% { transform: rotate(0deg); }
        }
      `}</style>

      {/* ── Action buttons (shown when open) ──────────────── */}
      {open &&
        actions.map((action, idx) => {
          const isDanger = action.variant === "danger";
          const delay = idx * 30;
          return (
            <button
              aria-label={action.label}
              key={action.key}
              onClick={action.onClick}
              title={action.label}
              type="button"
              style={{
                width: 38,
                height: 38,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: isDanger
                  ? ss.badgeErrBg
                  : ss.bgRaised,
                border: `1px solid ${
                  isDanger ? "rgba(248,81,73,0.35)" : ss.border
                }`,
                color: isDanger ? ss.badgeErr : ss.accentBlue,
                cursor: "pointer",
                transition: "all 0.15s",
                boxShadow: `0 2px 8px rgba(0,0,0,0.35)`,
                animation: `qa-fade-in 0.2s ease-out ${delay}ms both`,
                outlineOffset: 2,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = isDanger
                  ? "rgba(248,81,73,0.25)"
                  : ss.bgHover;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = isDanger
                  ? ss.badgeErrBg
                  : ss.bgRaised;
              }}
              onFocus={(e) => {
                e.currentTarget.style.outline = `2px solid ${ss.accentBlue}`;
              }}
              onBlur={(e) => {
                e.currentTarget.style.outline = "";
              }}
              // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted SVG
              dangerouslySetInnerHTML={{ __html: action.icon }}
            />
          );
        })}

      {/* ── Trigger button (always visible) ────────────────── */}
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={open ? "Close quick actions" : "Open quick actions"}
        onClick={toggle}
        type="button"
        title={open ? "Close quick actions (Shift+Q)" : "Quick actions (Shift+Q)"}
        style={{
          width: 42,
          height: 42,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: ss.accentBlueBg,
          border: `1px solid ${ss.accentBlueBorder}`,
          color: ss.accentBlue,
          cursor: "pointer",
          transition: "all 0.2s",
          boxShadow: `0 3px 12px rgba(88,166,255,0.25)`,
          outlineOffset: 2,
          animation: transitioning
            ? open
              ? "qa-open-btn 0.2s ease-in-out forwards"
              : "qa-close-btn 0.2s ease-in-out forwards"
            : "none",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "#0d2748";
          e.currentTarget.style.boxShadow = `0 3px 16px rgba(88,166,255,0.4)`;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = ss.accentBlueBg;
          e.currentTarget.style.boxShadow = `0 3px 12px rgba(88,166,255,0.25)`;
        }}
        onFocus={(e) => {
          e.currentTarget.style.outline = `2px solid ${ss.accentBlue}`;
        }}
        onBlur={(e) => {
          e.currentTarget.style.outline = "";
        }}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted SVG
        dangerouslySetInnerHTML={{
          __html: open ? ICONS.close : ICONS.plus,
        }}
      />
    </div>
  );
}