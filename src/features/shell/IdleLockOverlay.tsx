// src/features/shell/IdleLockOverlay.tsx
// #
// Full-screen overlay that blocks access when the session has been idle
// for too long (issue #143 C-10). Requires the user to press any key or
// click to dismiss — the unlock action resets the idle timer.
//
// Also sanitizes the system clipboard on lock to prevent sensitive data
// from lingering after the user steps away (issue #144 C-11).

import { useCallback, useEffect, useState } from "react";

interface IdleLockOverlayProps {
  /** Whether the overlay is currently shown. */
  locked: boolean;
  /** Called when the user dismisses the overlay (key/click). */
  onUnlock: () => void;
}

/**
 * Full-screen lock overlay with:
 * - ShiroScout branding and lock icon
 * - Idle timeout warning message
 * - Keyboard/click dismissal
 * - Automatic clipboard clearing on lock
 */
export function IdleLockOverlay({ locked, onUnlock }: IdleLockOverlayProps) {
  const [visible, setVisible] = useState(false);

  // Animate in: slight delay to prevent flash on quick mouse movements
  useEffect(() => {
    if (locked) {
      const id = setTimeout(() => setVisible(true), 50);
      return () => clearTimeout(id);
    }
    setVisible(false);
  }, [locked]);

  const handleDismiss = useCallback(() => {
    if (locked) {
      onUnlock();
    }
  }, [locked, onUnlock]);

  // Sanitize clipboard on lock (issue #144)
  useEffect(() => {
    if (!locked) {
      return;
    }
    void (async () => {
      try {
        // Only clear if clipboard access is permitted
        const allowed = await navigator.permissions.query({
          name: "clipboard-write" as PermissionName,
        });
        if (allowed.state === "granted" || allowed.state === "prompt") {
          // Overwrite clipboard with an empty string to clear sensitive content
          await navigator.clipboard.writeText("");
        }
      } catch {
        // Clipboard API not available (e.g., insecure context) — silent
      }
    })();
  }, [locked]);

  if (!locked) {
    return null;
  }

  return (
    <div
      onClick={handleDismiss}
      onKeyDown={handleDismiss}
      role="button"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(0,0,0,.92)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        cursor: "pointer",
        transition: "opacity .25s",
        opacity: visible ? 1 : 0,
        fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
        outline: "none",
      }}
      tabIndex={0}
    >
      {/* Lock icon */}
      <svg
        fill="none"
        height="40"
        stroke="#58a6ff"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="40"
      >
        <rect height="11" rx="2" width="18" x="3" y="11" />
        <path d="M7 11V7a5 5 0 0110 0v4" />
        <circle cx="12" cy="16" r="1" />
      </svg>

      {/* Branding */}
      <div
        style={{
          fontSize: 22,
          fontWeight: 700,
          color: "#e5e5e6",
          letterSpacing: "-0.5px",
        }}
      >
        ShiroScout
      </div>

      {/* Message */}
      <div
        style={{
          fontSize: 13,
          color: "#8b949e",
          textAlign: "center",
          maxWidth: 320,
          lineHeight: 1.6,
        }}
      >
        Session locked due to inactivity.
      </div>

      {/* CTA */}
      <div
        style={{
          marginTop: 8,
          padding: "8px 20px",
          borderRadius: 8,
          background: "rgba(88,166,255,.12)",
          border: "1px solid rgba(88,166,255,.25)",
          color: "#58a6ff",
          fontSize: 13,
          fontWeight: 500,
        }}
      >
        Press any key or click to unlock
      </div>
    </div>
  );
}
