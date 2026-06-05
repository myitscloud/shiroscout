import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getInstalledSoftware, type InstalledSoftware } from "@/lib/tauri-commands";
import { useEnvironment } from "@/features/environment/use-environment";

interface AppDataState {
  /** Cached installed software list — scanned once, persisted across route changes */
  softwareList: InstalledSoftware[];
  /** True while the initial scan is in progress */
  softwareLoading: boolean;
  /** True after at least one scan has completed (may still fail) */
  softwareScanned: boolean;
  /** Trigger a fresh scan (e.g., after uninstall). Resets cache. */
  refreshSoftware: () => Promise<void>;
}

const AppDataContext = createContext<AppDataState>({
  softwareList: [],
  softwareLoading: false,
  softwareScanned: false,
  refreshSoftware: async () => {},
});

export function AppDataProvider({ children }: { children: ReactNode }) {
  const { addLog } = useEnvironment();
  const [softwareList, setSoftwareList] = useState<InstalledSoftware[]>([]);
  const [softwareLoading, setSoftwareLoading] = useState(false);
  const [softwareScanned, setSoftwareScanned] = useState(false);
  const [firstRun, setFirstRun] = useState(true);

  const refreshSoftware = useCallback(async () => {
    setSoftwareLoading(true);
    try {
      const sw = await getInstalledSoftware();
      setSoftwareList(sw);
      setSoftwareScanned(true);
      addLog("log-ok", `[SW] Loaded ${sw.length} installed programs`);
    } catch (err) {
      console.error("[SW] load failed:", err);
      addLog(
        "log-err",
        `[SW] Failed to load: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setSoftwareLoading(false);
    }
  }, [addLog]);

  // Auto-scan once on mount — never re-runs on route changes because this
  // provider lives above <Outlet /> in the router tree.
  useEffect(() => {
    if (firstRun) {
      setFirstRun(false);
      refreshSoftware();
    }
  }, [firstRun, refreshSoftware]);

  const value = useMemo<AppDataState>(
    () => ({ softwareList, softwareLoading, softwareScanned, refreshSoftware }),
    [softwareList, softwareLoading, softwareScanned, refreshSoftware]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  return useContext(AppDataContext);
}