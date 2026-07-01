// TargetContext.tsx — OBSOLETE (v2)
//
// This file is kept as a compatibility bridge during the migration.
// All state has been moved into EnvironmentContext (environment-provider.tsx).
// useTarget() now reads from the unified environment context.
//
// TODO: After all consumers are migrated to useEnvironment(), delete this file.

import { useCallback } from "react";
import { useEnvironment } from "@/features/environment/use-environment";

// Re-export the old interface shape for backward compatibility
export interface TargetState {
  credsUsername: string;
  discovery: import("@/lib/tauri-commands").DiscoveryResult | null;
  error: string | null;
  hasCreds: boolean;
  hostname: string;
  loading: boolean;
  scanResult: import("@/lib/tauri-commands").ScanResult | null;
}

export interface TargetContextValue {
  reset: () => void;
  setCredsUsername: (username: string) => void;
  setDiscovery: (discovery: import("@/lib/tauri-commands").DiscoveryResult | null) => void;
  setError: (error: string | null) => void;
  setHasCreds: (has: boolean) => void;
  setHostname: (hostname: string) => void;
  setLoading: (loading: boolean) => void;
  setScanResult: (result: import("@/lib/tauri-commands").ScanResult | null) => void;
  target: TargetState;
}

/**
 * Compatibility hook — reads from the unified EnvironmentContext
 * and surfaces the legacy { target, setHostname, ... } shape.
 * 
 * @deprecated Use useEnvironment() directly instead.
 */
export function useTarget(): TargetContextValue {
  const env = useEnvironment();

  const target: TargetState = {
    hostname: env.pcName,
    discovery: env.targetDiscovery,
    scanResult: env.targetScanResult,
    credsUsername: env.targetCredsUsername,
    hasCreds: env.targetHasCreds,
    loading: env.targetLoading,
    error: env.targetError,
  };

  const setHostname = useCallback(
    (hostname: string) => env.setPcName(hostname),
    [env.setPcName]
  );
  const setDiscovery = useCallback(
    (d: import("@/lib/tauri-commands").DiscoveryResult | null) => env.setTargetDiscovery(d),
    [env.setTargetDiscovery]
  );
  const setScanResult = useCallback(
    (r: import("@/lib/tauri-commands").ScanResult | null) => env.setTargetScanResult(r),
    [env.setTargetScanResult]
  );
  const setCredsUsername = useCallback(
    (u: string) => env.setTargetCredsUsername(u),
    [env.setTargetCredsUsername]
  );
  const setHasCreds = useCallback(
    (h: boolean) => env.setTargetHasCreds(h),
    [env.setTargetHasCreds]
  );
  const setLoading = useCallback(
    (l: boolean) => env.setTargetLoading(l),
    [env.setTargetLoading]
  );
  const setError = useCallback(
    (e: string | null) => env.setTargetError(e),
    [env.setTargetError]
  );
  const reset = useCallback(() => env.resetTarget(), [env.resetTarget]);

  return {
    target,
    setHostname,
    setDiscovery,
    setScanResult,
    setCredsUsername,
    setHasCreds,
    setLoading,
    setError,
    reset,
  };
}

/**
 * @deprecated No longer needed — EnvironmentProvider is used directly.
 * This export exists only to prevent import errors during migration.
 */
export function TargetProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}