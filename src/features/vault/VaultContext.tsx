// src/features/vault/VaultContext.tsx
// React context for the Credential Vault. Provides vault state and actions
// to all child components. Auto-checks vault status on mount.

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { safeInvoke } from "../../lib/tauri-commands";
import type {
  VaultContextValue,
  VaultStatus,
  VaultStatusResponse,
} from "./types";

const VaultContext = createContext<VaultContextValue | null>(null);

interface VaultProviderProps {
  children: ReactNode;
}

export function VaultProvider({ children }: VaultProviderProps) {
  const [vaultStatus, setVaultStatus] = useState<VaultStatus>("uninitialized");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secretKeys, setSecretKeys] = useState<string[]>([]);
  const [secretCount, setSecretCount] = useState(0);
  const mountedRef = useRef(true);

  // Check vault status on mount
  useEffect(() => {
    mountedRef.current = true;
    checkStatus();
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const checkStatus = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await safeInvoke<VaultStatusResponse>("vault_status", undefined, {
        maxRetries: 2,
      });
      if (mountedRef.current) {
        setVaultStatus(result.status);
        setSecretKeys(result.secretKeys);
        setSecretCount(result.secretCount);
      }
    } catch (err) {
      if (mountedRef.current) {
        setVaultStatus("uninitialized");
        setError(null); // First-launch is expected
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const setup = useCallback(
    async (masterPassword: string): Promise<string[]> => {
      setBusy(true);
      setError(null);
      try {
        const keys = await safeInvoke<string[]>(
          "vault_setup",
          { masterPassword },
          { maxRetries: 2 }
        );
        if (mountedRef.current) {
          setVaultStatus("unlocked");
          setSecretKeys(keys);
          setSecretCount(keys.length);
        }
        return keys;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (mountedRef.current) {
          setError(msg);
        }
        throw err;
      } finally {
        if (mountedRef.current) {
          setBusy(false);
        }
      }
    },
    []
  );

  const unlock = useCallback(
    async (masterPassword: string): Promise<string[]> => {
      setBusy(true);
      setError(null);
      try {
        const keys = await safeInvoke<string[]>(
          "vault_unlock",
          { masterPassword },
          { maxRetries: 2 }
        );
        if (mountedRef.current) {
          setVaultStatus("unlocked");
          setSecretKeys(keys);
          setSecretCount(keys.length);
        }
        return keys;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (mountedRef.current) {
          setError(msg);
        }
        throw err;
      } finally {
        if (mountedRef.current) {
          setBusy(false);
        }
      }
    },
    []
  );

  const lock = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await safeInvoke<void>("vault_lock", undefined, { maxRetries: 2 });
      if (mountedRef.current) {
        setVaultStatus("locked");
        setSecretKeys([]);
        setSecretCount(0);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (mountedRef.current) {
        setError(msg);
      }
      throw err;
    } finally {
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }, []);

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      setBusy(true);
      setError(null);
      try {
        await safeInvoke<void>(
          "vault_change_master_password",
          { oldPassword, newPassword },
          { maxRetries: 1 }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (mountedRef.current) {
          setError(msg);
        }
        throw err;
      } finally {
        if (mountedRef.current) {
          setBusy(false);
        }
      }
    },
    []
  );

  const reset = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await safeInvoke<void>("vault_reset", undefined, { maxRetries: 1 });
      if (mountedRef.current) {
        setVaultStatus("uninitialized");
        setSecretKeys([]);
        setSecretCount(0);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (mountedRef.current) {
        setError(msg);
      }
      throw err;
    } finally {
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }, []);

  const value: VaultContextValue = {
    vaultStatus,
    loading,
    busy,
    error,
    isUninitialized: vaultStatus === "uninitialized",
    isLocked: vaultStatus === "locked",
    isUnlocked: vaultStatus === "unlocked",
    secretKeys,
    secretCount,
    setup,
    unlock,
    lock,
    changePassword,
    reset,
  };

  return (
    <VaultContext.Provider value={value}>{children}</VaultContext.Provider>
  );
}

/** Hook to access the vault context. Throws if used outside VaultProvider. */
export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error("useVault must be used within a VaultProvider");
  }
  return ctx;
}

/** Hook to access vault status shorthand. Returns the status string. */
export function useVaultStatus(): VaultStatus {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    return "uninitialized";
  }
  return ctx.vaultStatus;
}

export default VaultContext;
