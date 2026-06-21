// src/hooks/useIdleTimeout.ts
// #
// Session idle lock — monitors user activity and triggers a lock callback
// after a configurable timeout of inactivity (issue #143 C-10).
//
// Listens for mousemove, keydown, mousedown, touchstart, and scroll events
// to detect user activity. Uses a ref-counted timeout to avoid excessive
// re-renders and ensure the timer resets correctly on React re-renders.

import { useCallback, useEffect, useRef } from "react";

/** Default idle timeout in milliseconds (15 minutes). */
const DEFAULT_IDLE_TIMEOUT_MS = 15 * 60 * 1000;

/** Events that indicate user activity. */
const ACTIVITY_EVENTS = [
  "mousemove",
  "keydown",
  "mousedown",
  "touchstart",
  "scroll",
  "wheel",
] as const;

export interface UseIdleTimeoutOptions {
  /** Whether the lock is currently active (pauses timer when true). */
  locked?: boolean;
  /** Called when the idle timeout fires. */
  onIdle: () => void;
  /** How long (ms) before the user is considered idle. Default 900000 (15 min). */
  timeoutMs?: number;
}

/**
 * Monitors user activity and calls `onIdle` after `timeoutMs` of inactivity.
 *
 * Usage:
 * ```tsx
 * const [locked, setLocked] = useState(false);
 * useIdleTimeout({
 *   timeoutMs: 15 * 60 * 1000,
 *   onIdle: () => setLocked(true),
 *   locked,
 * });
 * ```
 *
 * Security: Prevents unattended access to diagnostic tools and sensitive
 * system data. Resets on any user input (mouse, keyboard, touch, scroll).
 */
export function useIdleTimeout(options: UseIdleTimeoutOptions) {
  const {
    timeoutMs = DEFAULT_IDLE_TIMEOUT_MS,
    onIdle,
    locked = false,
  } = options;

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onIdleRef = useRef(onIdle);
  onIdleRef.current = onIdle;

  const clearTimer = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const resetTimer = useCallback(() => {
    clearTimer();
    if (!locked && timeoutMs > 0) {
      timeoutRef.current = setTimeout(() => {
        onIdleRef.current();
      }, timeoutMs);
    }
  }, [clearTimer, locked, timeoutMs]);

  useEffect(() => {
    // Start the timer initially
    resetTimer();

    // Create stable event handler references
    const handleActivity = () => resetTimer();

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, handleActivity, { passive: true });
    }

    return () => {
      clearTimer();
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, handleActivity);
      }
    };
  }, [resetTimer, clearTimer]);

  // When `locked` changes from true → false (user unlocks), restart the timer
  useEffect(() => {
    if (!locked) {
      resetTimer();
    }
    // Do NOT reset when `locked` goes true — timer is already cleared
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);
}
