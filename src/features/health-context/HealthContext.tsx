// src/features/health-context/HealthContext.tsx
//
// Shared context for Desktop Health scan results.
// Allows the Dashboard's Active Issues card to merge Desktop Health
// non-passing findings without re-running the full scan.
//
// Architecture:
//   Desktop Health page writes findings here after each scan
//   Dashboard reads findings and merges non-passing items into Active Issues
//   Results are considered "fresh" for 5 minutes, then stale

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { HealthFinding } from "@/lib/tauri-commands";

// ─── Context shape ────────────────────────────────────────────

export interface HealthContextValue {
  /** Clear all findings (called on Start New Session). */
  clearFindings: () => void;
  /** The most recent scan results (empty if never scanned). */
  findings: HealthFinding[];
  /** Whether the context has ever been populated. */
  hasData: boolean;
  /** When the last scan completed (null if never scanned). */
  lastScannedAt: Date | null;
  /** Whether a scan is currently in progress. */
  scanning: boolean;
  /** Set scanning state. Called by Desktop Health page. */
  setScanning: (v: boolean) => void;
  /** Update findings after a scan completes. Called by Desktop Health page. */
  updateFindings: (findings: HealthFinding[]) => void;
}

const HealthContext = createContext<HealthContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────

export function HealthProvider({ children }: { children: ReactNode }) {
  const [findings, setFindings] = useState<HealthFinding[]>([]);
  const [lastScannedAt, setLastScannedAt] = useState<Date | null>(null);
  const [scanning, setScanning] = useState(false);
  const [hasData, setHasData] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function updateFindings(newFindings: HealthFinding[]) {
    setFindings(newFindings);
    setLastScannedAt(new Date());
    setHasData(true);
  }

  function clearFindings() {
    setFindings([]);
    setLastScannedAt(null);
    setHasData(false);
  }

  // Auto-clear stale findings after 5 minutes without an update
  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    intervalRef.current = setInterval(() => {
      if (
        lastScannedAt &&
        Date.now() - lastScannedAt.getTime() > 5 * 60 * 1000
      ) {
        setFindings([]);
        setHasData(false);
      }
    }, 30_000);
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [lastScannedAt]);

  return (
    <HealthContext.Provider
      value={{
        findings,
        lastScannedAt,
        scanning,
        updateFindings,
        setScanning,
        clearFindings,
        hasData,
      }}
    >
      {children}
    </HealthContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────

export function useHealthContext(): HealthContextValue {
  const ctx = useContext(HealthContext);
  if (!ctx) {
    throw new Error("useHealthContext must be used within a <HealthProvider>");
  }
  return ctx;
}
