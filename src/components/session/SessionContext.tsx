// src/components/session/SessionContext.tsx
//
// React context for session recording. Provides the useSessionRecorder hook
// result to all child components. Wrap at the app root level.

import type React from "react";
import { createContext, useContext, useMemo } from "react";
import {
  type UseSessionRecorderOptions,
  type UseSessionRecorderResult,
  useSessionRecorder,
} from "@/hooks/use-session-recorder";

// ─── Context ───────────────────────────────────────────────────

const SessionContext = createContext<UseSessionRecorderResult | null>(null);

// ─── Provider ──────────────────────────────────────────────────

export interface SessionProviderProps
  extends Omit<UseSessionRecorderOptions, "autoStart"> {
  /** Whether to auto-start the session on mount. Default: true. */
  autoStart?: boolean;
  children: React.ReactNode;
}

/**
 * SessionProvider wraps the app and provides session recording to all
 * child components via useSessionContext().
 *
 * Usage:
 * ```tsx
 * <SessionProvider
 *   computerName="PC-001"
 *   osVersion="10.0.19045"
 *   osCaption="Windows 11 Pro"
 *   loggedUser="DOMAIN\user"
 *   domain="DOMAIN"
 *   manufacturer="Dell"
 *   model="Latitude 5420"
 *   serial="ABC123"
 * >
 *   <App />
 * </SessionProvider>
 * ```
 */
export const SessionProvider: React.FC<SessionProviderProps> = ({
  children,
  autoStart = true,
  ...options
}) => {
  const recorder = useSessionRecorder({ ...options, autoStart });

  const value = useMemo(() => recorder, [recorder]);

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
};

// ─── Hook ──────────────────────────────────────────────────────

/**
 * Access the session recorder context. Must be used within a SessionProvider.
 * Returns the full UseSessionRecorderResult with recording functions,
 * session summary, events, and export capabilities.
 */
export function useSessionContext(): UseSessionRecorderResult {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error(
      "useSessionContext must be used within a SessionProvider. " +
        "Wrap your app with <SessionProvider> at the root level."
    );
  }
  return ctx;
}
