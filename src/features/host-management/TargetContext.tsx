// TargetContext — React context for the currently selected target machine.
// Provides hostname, discovery result, credentials, and scan result to all pages.

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from "react";
import type { DiscoveryResult, ScanResult } from "@/lib/tauri-commands";

interface TargetState {
  credsUsername: string;
  discovery: DiscoveryResult | null;
  error: string | null;
  hasCreds: boolean;
  hostname: string;
  loading: boolean;
  scanResult: ScanResult | null;
}

interface TargetContextValue {
  reset: () => void;
  setCredsUsername: (username: string) => void;
  setDiscovery: (discovery: DiscoveryResult | null) => void;
  setError: (error: string | null) => void;
  setHasCreds: (has: boolean) => void;
  setHostname: (hostname: string) => void;
  setLoading: (loading: boolean) => void;
  setScanResult: (result: ScanResult | null) => void;
  target: TargetState;
}

const defaultTarget: TargetState = {
  hostname: "",
  discovery: null,
  scanResult: null,
  credsUsername: "",
  hasCreds: false,
  loading: false,
  error: null,
};

const TargetContext = createContext<TargetContextValue | null>(null);

export function TargetProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<TargetState>(defaultTarget);

  const setHostname = useCallback((hostname: string) => {
    setTarget((prev) => ({ ...prev, hostname, error: null }));
  }, []);

  const setDiscovery = useCallback((discovery: DiscoveryResult | null) => {
    setTarget((prev) => ({ ...prev, discovery, error: null }));
  }, []);

  const setScanResult = useCallback((scanResult: ScanResult | null) => {
    setTarget((prev) => ({ ...prev, scanResult }));
  }, []);

  const setCredsUsername = useCallback((credsUsername: string) => {
    setTarget((prev) => ({ ...prev, credsUsername }));
  }, []);

  const setHasCreds = useCallback((hasCreds: boolean) => {
    setTarget((prev) => ({ ...prev, hasCreds }));
  }, []);

  const setLoading = useCallback((loading: boolean) => {
    setTarget((prev) => ({ ...prev, loading }));
  }, []);

  const setError = useCallback((error: string | null) => {
    setTarget((prev) => ({ ...prev, error }));
  }, []);

  const reset = useCallback(() => {
    setTarget(defaultTarget);
  }, []);

  return (
    <TargetContext.Provider
      value={{
        target,
        setHostname,
        setDiscovery,
        setScanResult,
        setCredsUsername,
        setHasCreds,
        setLoading,
        setError,
        reset,
      }}
    >
      {children}
    </TargetContext.Provider>
  );
}

export function useTarget(): TargetContextValue {
  const ctx = useContext(TargetContext);
  if (!ctx) {
    throw new Error("useTarget must be used within a TargetProvider");
  }
  return ctx;
}
